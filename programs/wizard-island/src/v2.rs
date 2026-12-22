use super::*;
use engine::arcana::{self, Match};

use engine::collapse::{self, Storm};

// V2 pending bytes are preserved verbatim. Version 3 and later add a second state.
fn load(g: &Arena, board: &SecretBoard) -> Result<(Match, Option<Storm>)> {
    if g.version >= 3 {
        let (m, c): (Match, Storm) = decode(&board.pending)?;
        Ok((m, Some(c)))
    } else {
        Ok((decode(&board.pending)?, None))
    }
}
fn save(g: &mut Arena, board: &mut SecretBoard, m: &Match, c: Option<&Storm>) -> Result<()> {
    if let Some(c) = c {
        g.state = c.view(m);
        board.pending = encode(&(m, c))?
    } else {
        g.state = m.view();
        board.pending = encode(m)?
    }
    Ok(())
}
pub fn start(a: &mut Play, b: &Board) -> Result<()> {
    let m = Match::new(b);
    let storm = (a.arena.version >= 3).then(Storm::default);
    save(&mut a.arena, &mut a.board, &m, storm.as_ref())?;
    // Only newly initialized boards record the opening balance. Matches
    // already in progress keep their original unprefixed history.
    a.board.history.push(arcana::STARTING_CREDITS);
    a.arena.deadline = after(34)?;
    Ok(())
}
fn store(p: &mut Pocket, m: &Match, i: usize, storm: Option<&Storm>) -> Result<()> {
    p.turn = m.state.turn;
    p.action = if let Some(c) = storm {
        c.intel(m, i)
    } else {
        m.intel(i)
    };
    let c = m.log.spells[i];
    if c.kind == arcana::RADAR {
        p.radar = encode(&engine::Scan {
            turn: m.state.turn,
            origin: c.args[0],
            intact: m.state.intact,
            found: c.result[0] == 1,
        })?;
    }
    Ok(())
}
fn validate(g: &Arena, turn: u8, step: u8) -> Result<()> {
    require!(
        matches!(g.version, 2..=4)
            && matches!(g.phase, LAND | COLLAPSE)
            && g.turn == turn
            && g.state.get(76) == Some(&step),
        Fault::Phase
    );
    Ok(())
}
#[inline(never)]
pub fn act(
    a: &mut PrivateAction,
    seat: u8,
    turn: u8,
    step: u8,
    op: u8,
    args: [u8; 20],
) -> Result<()> {
    let g = &mut a.arena;
    validate(g, turn, step)?;
    let i = seat as usize;
    let signer = a.payer.key();
    require!(
        i < 6
            && (g.players[i] == signer
                || (a.pocket.session != Pubkey::default()
                    && a.pocket.session == signer
                    && now()? < a.pocket.expires)),
        Fault::Seat
    );
    let (mut m, mut storm) = load(g, &a.board)?;
    require!(
        now()? >= g.deadline - collapse::seconds(&m) && now()? < g.deadline,
        Fault::Time
    );
    if step == collapse::MOVE && g.version == 4 {
        require!(
            op == 10 && args[2..].iter().all(|&x| x == engine::NONE),
            Fault::Action
        );
        rules(
            storm
                .as_mut()
                .ok_or(error!(Fault::Phase))?
                .predict(&mut m, i, args[0], args[1]),
        )?;
    } else if step >= collapse::MOVE {
        require!(
            op == 10 && args[1..].iter().all(|&x| x == engine::NONE),
            Fault::Action
        );
        rules(
            storm
                .as_mut()
                .ok_or(error!(Fault::Phase))?
                .respond(&mut m, i, args[0]),
        )?;
    } else {
        match op {
            0..=7 => {
                rules(m.cast(
                    &decode(&a.board.layout)?,
                    i,
                    op,
                    [args[0], args[1], args[2]],
                ))?;
            }
            8 => rules(m.declare(i, args[0]))?,
            9 => rules(m.submit(
                i,
                Action {
                    tiles: args,
                    bid: 0,
                },
            ))?,
            10 => rules(m.respond(i, args[0]))?,
            _ => return err!(Fault::Action),
        }
    }
    store(&mut a.pocket, &m, i, storm.as_ref())?;
    if g.version == 4 && m.state.phase == engine::COLLAPSE {
        a.pocket.action[34] = m.log.decisions[i];
    }
    g.locked = m.ready;
    save(g, &mut a.board, &m, storm.as_ref())?;
    Ok(())
}
#[inline(never)]
pub fn advance(a: &mut AdvanceV2, turn: u8, step: u8) -> Result<()> {
    let g = &mut a.arena;
    validate(g, turn, step)?;
    let (mut m, mut storm) = load(g, &a.board)?;
    let b: Board = decode(&a.board.layout)?;
    let expired = now()? >= g.deadline;
    let result = if let Some(c) = storm.as_mut() {
        rules(c.advance_rules(&mut m, &b, expired, g.version == 4))?
    } else {
        rules(m.advance(&b, expired))?.map(|(l, o)| (l, o, Default::default()))
    };
    let mut pause = match (step, m.step) {
        (collapse::MOVE, collapse::SMASH) => 2,
        (collapse::SMASH | collapse::MOVE, collapse::SIGNAL) => 5,
        (_, s) if s >= collapse::SIGNAL => 1,
        _ => 0,
    };
    if let Some((log, outcome, report)) = result {
        outcome.serialize(&mut g.outcomes)?;
        log.clash.serialize(&mut g.outcomes)?;
        if storm.is_some() {
            report.serialize(&mut g.outcomes)?;
        }
        log.serialize(&mut a.board.history)?;
        // Immersive reveal, recap and landing flight run before the next input clock.
        pause = if g.version == 4 {
            collapse::transition(
                &outcome,
                step < collapse::MOVE && m.state.phase == engine::COLLAPSE,
                step >= collapse::MOVE,
                step == arcana::DRAW,
            )
        } else if step == arcana::DRAW {
            20
        } else {
            16
        };
        emit!(Resolved {
            vault: g.vault,
            turn,
            next: m.state.phase,
            credits: m.state.credits,
            outcome: encode(&outcome)?
        });
    }
    let pockets = [
        &mut a.p0, &mut a.p1, &mut a.p2, &mut a.p3, &mut a.p4, &mut a.p5,
    ];
    for (i, p) in pockets.into_iter().enumerate() {
        require_keys_eq!(
            p.key(),
            Pubkey::find_program_address(&[b"private", g.key().as_ref(), &[i as u8]], &crate::ID).0,
            Fault::Identity
        );
        store(p, &m, i, storm.as_ref())?;
        if g.version == 4 && m.state.phase == engine::COLLAPSE {
            p.action[34] = m.log.decisions[i];
        }
    }
    g.phase = m.state.phase;
    g.turn = m.state.turn;
    g.locked = m.ready;
    g.deadline = after(collapse::seconds(&m) + pause)?;
    save(g, &mut a.board, &m, storm.as_ref())?;
    Ok(())
}
