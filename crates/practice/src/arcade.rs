//! Browser adapter for the same simultaneous, private rules as the program.
//! Bots decide from their own hands and receipt, never another player's pending input.
use super::{Practice, GAME};
use game_engine::{
    arcana::{self as v2, Match},
    *,
};
use std::cell::RefCell;
thread_local! {static MATCH:RefCell<Match>=RefCell::new(Match::new(&Board::new([1;32])));}
fn bot_policy(m: &mut Match, b: &Board, i: usize, rank: &mut Action) {
    if m.state.phase != LAND || m.state.credits[i] < 2 {
        return;
    }
    let roll = hash(&[b"practice/cast", &b.seed, &[m.state.turn, i as u8]]);
    if roll[0] >= 115 {
        return;
    }
    let kind = m.log.offer[roll[1] as usize % 3];
    let [t, x, y, ..] = rank.tiles;
    let q = (t / 5).min(2) * 5 + (t % 5).min(3);
    let args = match kind {
        0 | 5 => [q, NONE, NONE],
        1 => [
            (0..20)
                .find(|&j| {
                    m.state.intact & v2::bit(j) == 0
                        && (v2::neighbors(j) & m.state.intact).count_ones() >= 2
                })
                .unwrap_or(NONE),
            NONE,
            NONE,
        ],
        2 | 6 => [t, NONE, NONE],
        3 => [t, x, y],
        4 => [y, rank.tiles[3], NONE],
        _ => [NONE; 3],
    };
    let Ok(c) = m.cast(b, i, kind, args) else {
        return;
    };
    if kind == 6 {
        let _ = m.declare(i, roll[2] % 2);
    }
    if (kind == 3 && c.result[0] == t)
        || (kind == 6 && c.result[0] == 0)
        || (kind == 2 && c.result[0] == 0)
        || (kind == 0 && c.result[0] == 1)
    {
        rank.tiles.swap(0, 1)
    }
}
fn process(g: &mut Practice, m: &mut Match, op: u8) -> Result<()> {
    let input = g.bytes;
    if op == 0 {
        g.run(0)?;
        *m = Match::new(&g.board);
        g.bytes[175..193].fill(NONE);
    } else if op == 8 {
        let c = m.cast(&g.board, 0, input[0], [input[1], input[2], input[3]])?;
        if c.kind == v2::RADAR {
            let scan = Scan {
                turn: m.state.turn,
                origin: c.args[0],
                intact: m.state.intact,
                found: c.result[0] == 1,
            };
            g.bytes[108..115].copy_from_slice(&borsh::to_vec(&scan).unwrap())
        }
    } else if op == 9 {
        m.declare(0, input[0])?
    } else {
        if op == 2 || op == 3 {
            if m.step > 2 {
                return Err(Error::Phase);
            }
            if op == 2 && m.state.alive & 1 != 0 {
                let a = borsh::from_slice::<Action>(&input[..21]).map_err(|_| Error::Invalid)?;
                m.submit(0, a)?
            }
        } else if op == m.step && (4..=7).contains(&op) {
            if input[0] != NONE {
                m.respond(0, input[0])?
            }
        } else {
            return Err(Error::Phase);
        }
        loop {
            if let Some((log, outcome)) = m.advance(&g.board, true)? {
                g.bytes[115..153].copy_from_slice(&borsh::to_vec(&outcome).unwrap());
                g.bytes[175..199].copy_from_slice(&borsh::to_vec(&log.clash).unwrap());
                break;
            }
            for i in 1..6 {
                if m.required & (1 << i) == 0 {
                    continue;
                }
                let value = match m.step {
                    v2::DECIDE => u8::from(g.bytes[380] & (1 << i) == 0),
                    v2::DRAW => {
                        let hand = m.hands[i];
                        if hand == 0 {
                            0
                        } else {
                            (1..=5)
                                .filter(|p| hand & (1 << (p - 1)) != 0)
                                .min_by_key(|&p| {
                                    hash(&[
                                        b"practice/blade",
                                        &g.board.seed,
                                        &[m.state.turn, (6 * i) as u8 + p],
                                    ])
                                })
                                .unwrap()
                        }
                    }
                    _ => m.default_choice(i)?,
                };
                m.respond(i, value)?
            }
            // Expiring the landing timer supplies a provisional pin only.
            // Borrowed Time starts its own deadline even for an automatic pin.
            if m.required & 1 != 0 && (op != 3 || m.step == v2::EXTRA) {
                break;
            }
        }
    }
    // Commit the bots before the human selects a stone so public offerings
    // and declarations are visible in time to act on them.
    if m.state.phase != DONE && m.step <= 2 && (op == 0 || (2..=7).contains(&op)) {
        let mut retreat = 0;
        g.state = m.state.clone();
        for i in 1..6 {
            if m.state.alive & (1 << i) == 0 {
                continue;
            }
            if g.state.phase == LAND && g.sample(4) == 0 {
                retreat |= 1 << i
            }
            let mut a = g.bot(i)?;
            bot_policy(m, &g.board, i, &mut a);
            m.submit(i, a)?
        }
        g.bytes[380] = retreat;
    }
    g.state = m.state.clone();
    g.bytes[201..326].copy_from_slice(&m.view());
    g.bytes[326..380].copy_from_slice(&m.intel(0));
    let mut public = m.state.clone();
    public.credits[0] -= m.cost(0);
    g.bytes[32..108].copy_from_slice(&borsh::to_vec(&public).unwrap());
    if m.state.phase == DONE {
        g.bytes[153..157].copy_from_slice(&g.board.red.to_le_bytes());
        g.bytes[157..161].copy_from_slice(&g.board.green.to_le_bytes())
    }
    g.bytes[161..169].fill(0);
    if (4..=6).contains(&m.step) {
        let pins = if m.step == v2::DRAW {
            m.log.clash.claim
        } else {
            m.log.clash.primary
        };
        let seats = v2::group(&pins, pins[0])
            & if m.step == v2::REPLACE {
                !m.retreat
            } else {
                ALL
            };
        g.bytes[161..164].copy_from_slice(&[m.step, pins[0], seats]);
        g.bytes[164..168].copy_from_slice(&m.legal(0).to_le_bytes());
        g.bytes[168] = m.default_choice(0)?;
    }
    g.bytes[169..175].copy_from_slice(&m.hands);
    g.bytes[199] = v2::COST;
    g.bytes[200] = v2::CAP;
    Ok(())
}
#[no_mangle]
pub extern "C" fn play_v2(op: u8) -> u8 {
    GAME.with(|g| {
        MATCH.with(|m| {
            let mut game = g.borrow().clone();
            let mut state = m.borrow().clone();
            if process(&mut game, &mut state, op).is_err() {
                return 1;
            }
            *m.borrow_mut() = state;
            *g.borrow_mut() = game;
            0
        })
    })
}

#[test]
fn landing_timeout_preserves_the_borrowed_time_decision() {
    let mut g = Practice::new();
    let mut m = Match::new(&g.board);
    process(&mut g, &mut m, 0).unwrap();
    g.bytes[..4].copy_from_slice(&[v2::TIME, NONE, NONE, NONE]);
    process(&mut g, &mut m, 8).unwrap();
    process(&mut g, &mut m, 3).unwrap();
    assert_eq!(m.state.turn, 1);
    assert_eq!(m.step, v2::EXTRA);
    assert_eq!(m.required & !m.ready, 1);
    assert_eq!(m.cost(0), v2::COST);
    let initial = m.log.ranks[0].tiles[0];
    for pin in [NONE, 12] {
        let mut game = g.clone();
        let mut state = m.clone();
        game.bytes[0] = pin;
        process(&mut game, &mut state, v2::EXTRA).unwrap();
        assert_eq!(state.state.turn, 2);
        assert_eq!(game.bytes[175], if pin == NONE { initial } else { pin });
    }
}
