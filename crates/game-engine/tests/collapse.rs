use game_engine::{arcana::Match, collapse::*, *};

fn setup(pos: &[u8], red: &[u8], safe: &[u8], escape: bool) -> (Board, Match, Storm) {
    assert_eq!(red.len() + 1, pos.len());
    let mask = |list: &[u8]| list.iter().fold(0u32, |mask, &t| mask | 1 << t);
    let intact = mask(red) | mask(safe);
    let mut gone = (0..20).filter(|t| intact & (1 << t) == 0);
    let reds = mask(red) | mask(&gone.by_ref().take(5 - red.len()).collect::<Vec<_>>());
    let green = mask(safe) | mask(&gone.take(4 - safe.len()).collect::<Vec<_>>());
    let b = Board {
        red: reds,
        green,
        seed: [0; 32],
    };
    let mut m = Match::new(&b);
    let s = &mut m.state;
    s.pos[..pos.len()].copy_from_slice(pos);
    s.phase = COLLAPSE;
    s.intact = intact;
    s.alive = (1 << pos.len()) - 1;
    s.pot = (6 - pos.len() as u64) * STAKE;
    m.log = Default::default();
    let mut c = Storm::default();
    c.public.escape = escape;
    c.start(&mut m).unwrap();
    (b, m, c)
}
fn play(g: &mut (Board, Match, Storm), values: &[u8]) -> Option<Resolved> {
    let (b, m, c) = g;
    for (i, &v) in values.iter().enumerate() {
        if v != NONE {
            c.respond(m, i, v).unwrap()
        }
    }
    c.advance(m, b, true).unwrap()
}
#[test]
fn solid_geometry_never_strands() {
    for i in 0..20 {
        for t in 0..20 {
            for u in 0..t {
                for stayed in [true, false] {
                    let mask = 1 << t | 1 << u;
                    let moves = destinations(i, stayed, mask);
                    assert_ne!(moves, 0);
                    if stayed {
                        assert_eq!(moves & (1 << i), 0)
                    }
                    for dest in 0..20 {
                        if moves & (1 << dest) != 0 {
                            assert_ne!(targets(dest, mask), 0)
                        }
                    }
                }
            }
        }
    }
    assert_eq!(destinations(0, false, 1 << 4 | 1 << 9), 1 << 2 | 1 << 7);
    assert_eq!(distance(0, 19), 25);
}
#[test]
fn secret_until_both_lock_and_no_hold_loop() {
    let mut g = setup(&[6, 8], &[7], &[2], false);
    let (b, m, c) = &mut g;
    let before = c.view(m);
    c.respond(m, 0, 6).unwrap();
    assert_eq!(c.intel(m, 0)[55], 6);
    assert_eq!(c.intel(m, 1)[55], NONE);
    assert_eq!(before[79..], c.view(m)[79..]);
    assert!(c.respond(m, 0, 6).is_err());
    assert!(c.advance(m, b, false).is_err());
    play(&mut g, &[NONE, 8]);
    assert_eq!(g.1.step, SMASH);
    play(&mut g, &[HOLD, HOLD]).unwrap();
    assert_eq!(g.1.state.credits[..2], [1, 1]);
    assert_eq!(g.2.public.order[..2], [1, 0]);
    assert!(g.2.respond(&mut g.1, 0, 6).is_err());
    play(&mut g, &[5, 9]);
    assert!(g.2.respond(&mut g.1, 1, HOLD).is_err());
    play(&mut g, &[7, 7]);
    assert_eq!(g.1.step, SIGNAL);
}
#[test]
fn advantage_order_and_two_impacts() {
    for (start, end, hits, victim, reason) in [
        ([6, 8], [6, 8], [7, HOLD], 1, STRIKE),
        ([6, 9], [5, 9], [7, 7], 1, DODGE),
        ([6, 8], [7, 8], [7, HOLD], 0, DISTANCE),
    ] {
        let mut g = setup(&start, &[7], &[2], false);
        play(&mut g, &end);
        let (_, o, r) = play(&mut g, &hits).unwrap();
        assert_eq!(r.waves[0], [7, victim, reason]);
        assert_eq!(o.eliminated, 1 << victim)
    }
    let mut g = setup(&[9, 6, 14], &[7, 12], &[], false);
    play(&mut g, &[9, 6, 14]);
    let (_, o, r) = play(&mut g, &[7, HOLD, 12]).unwrap();
    assert_eq!(o.eliminated, 6);
    assert_eq!(r.waves[..2], [[7, 1, 0], [12, 2, 0]]);
    assert_eq!(g.1.state.earned[0], 6 * STAKE);
    let mut g = setup(&[6, 8, 17], &[7, 12], &[], false);
    play(&mut g, &[6, 8, 17]);
    let (_, o, r) = play(&mut g, &[7, 7, 7]).unwrap();
    assert_eq!(o.eliminated, 1);
    assert_eq!(r.waves[0], [7, 0, ORDER]);
    assert_eq!(g.1.step, SIGNAL)
}
#[test]
fn lone_red_and_two_modes() {
    let mut g = setup(&[0, 7], &[19], &[], true);
    play(&mut g, &[0, 7]).unwrap();
    assert_eq!(g.1.state.alive, 1);
    let mut g = setup(&[6, 8], &[7], &[], true);
    play(&mut g, &[6, 8]);
    assert_eq!(g.1.step, SIGNAL);
    let mut g = setup(&[6, 8], &[7], &[], false);
    play(&mut g, &[1, 1]);
    assert_eq!(g.1.step, 11);
    play(&mut g, &[1, 0]);
    assert_eq!(g.2.public.score, [0, 1]);
    play(&mut g, &[1, 0]);
    let (_, o, r) = play(&mut g, &[0, 1]).unwrap();
    assert_eq!(o.eliminated, 1);
    assert_eq!(r.waves[0], [7, 0, DUEL]);
    assert_eq!(g.1.state.earned[1], 6 * STAKE);
    assert_eq!(g.1.state.credits, [2; 6]);
}
#[test]
fn paused_wave_settles_only_once() {
    let mut g = setup(&[6, 8, 12], &[7, 12], &[17], false);
    play(&mut g, &[6, 8, 12]);
    let (_, o, r) = play(&mut g, &[7, 12, 17]).unwrap();
    // Green still pays the caster eliminated by the first red.
    assert_eq!(r.waves[..2], [[12, 2, DISTANCE], [7, 1, STRIKE]]);
    assert_eq!(o.paid, 4);
    assert_eq!(g.1.state.earned[..3], [STAKE, 0, 5 * STAKE]);
    // Suspend the third hit while two wizards duel.
    let mut g = setup(&[6, 8, 12, 18], &[7, 12, 18], &[17], false);
    play(&mut g, &[6, 8, 12, 18]);
    assert!(play(&mut g, &[7, 7, 12, 18]).is_none());
    assert_eq!(g.2.public.pending.eliminated, 12);
    assert_eq!(g.1.state.alive, 15);
    play(&mut g, &[NONE, 0]);
    let (_, o, _) = play(&mut g, &[NONE, 0]).unwrap();
    assert_eq!(o.eliminated, 13);
    assert_eq!(g.1.state.earned[1], 6 * STAKE);
    assert!(g.2.advance(&mut g.1, &g.0, true).is_err());
}
#[test]
fn feints_exhaust_before_last_exchange() {
    let mut g = setup(&[6, 8], &[7], &[], false);
    for _ in 0..2 {
        play(&mut g, &[0, 0]);
        play(&mut g, &[1, 1]);
    }
    assert_eq!(g.2.public.score, [1, 1]);
    assert_eq!(g.2.public.feints, [0, 0]);
    let (_, o, _) = play(&mut g, &[1, 0]).unwrap();
    assert_eq!(o.eliminated, 1);
    assert_eq!(g.1.state.phase, DONE);
}
#[test]
fn all_timeouts_and_space_bounds() {
    let mut finals = 0;
    for seed in 0..=255 {
        let b = Board::new([seed; 32]);
        let mut m = Match::new(&b);
        let mut c = Storm::default();
        let mut steps = 0;
        while m.state.phase != DONE {
            if m.step == SIGNAL {
                finals += 1
            }
            assert!(steps < 128);
            steps += 1;
            assert_eq!(c.view(&m).len(), 220);
            assert!(8 + 4 + 7 + 1 + 4 + c.intel(&m, 0).len() + 40 <= 192);
            assert!(
                8 + 192
                    + 12
                    + 40
                    + 1
                    + 220 * (m.state.turn as usize - 1)
                    + borsh::to_vec(&(&m, &c)).unwrap().len()
                    <= 5632
            );
            c.advance(&mut m, &b, true).unwrap();
        }
        assert!(m.state.turn <= 17);
        assert_eq!(m.state.earned.iter().sum::<u64>(), 6 * STAKE);
    }
    assert!(finals > 0)
}

#[test]
fn five_waves_ignore_seat_order_and_dead_casters() {
    for mut positions in [[0, 4, 10, 14, 17, 7], [17, 10, 0, 4, 14, 7]] {
        for flip in [false, true] {
            if flip {
                for t in &mut positions {
                    *t = 19 - *t;
                }
            }
            let mut g = setup(&positions, &positions[..5], &positions[5..], false);
            play(&mut g, &positions);
            let (_, o, r) = play(&mut g, &positions).unwrap();
            let mut order = positions[..5].to_vec();
            order.sort_unstable();
            for (j, &t) in order.iter().enumerate() {
                let victim = positions.iter().position(|&v| v == t).unwrap() as u8;
                assert_eq!(r.waves[j], [t, victim, DISTANCE]);
            }
            assert_eq!(o.eliminated, 31);
            assert_eq!(g.1.state.earned[5], 6 * STAKE);
        }
    }
}

#[test]
fn first_to_two_is_symmetric_with_either_casting_order() {
    for start in [[6, 8], [8, 6]] {
        let mut wins = [0, 0];
        // All possible pairs of directions for three exchanges, including
        // unused third pairs in games that finish in two.
        for bits in 0..64u8 {
            let mut g = setup(&start, &[7], &[], false);
            for exchange in 0..3 {
                let signals = bits >> (2 * exchange);
                play(&mut g, &[signals & 1, (signals >> 1) & 1]);
                if play(&mut g, &[0, 0]).is_some() {
                    break;
                }
            }
            assert_eq!(g.1.state.phase, DONE);
            wins[g.1.state.alive.trailing_zeros() as usize] += 1;
        }
        assert_eq!(wins, [32, 32]);
    }
}

#[test]
fn longest_legal_history_fits_all_three_accounts() {
    // Enumerate survivor counts for every Landing length. The champion
    // must pay for every unanimous Hold, so there can be at most CAP of them.
    fn bounds(tiles: usize, players: usize, turn: usize) -> (usize, usize) {
        let left = tiles - players;
        let mut highest = (turn, turn);
        for survivors in 2..=players {
            let (landings, total) = if left <= 2 * survivors - 1 {
                (turn, turn + left + arcana::CAP as usize)
            } else {
                bounds(left, survivors, turn + 1)
            };
            highest.0 = highest.0.max(landings);
            highest.1 = highest.1.max(total);
        }
        highest
    }
    let (landings, turns) = bounds(20, 6, 1);
    assert_eq!((landings, turns), (7, 16));
    let b = Board::new([1; 32]);
    let m = Match::new(&b);
    let c = Storm::default();
    let size = |bytes: Vec<u8>| bytes.len();
    let layout = size(borsh::to_vec(&b).unwrap());
    let log = size(borsh::to_vec(&m.log).unwrap());
    let history = 1 + turns * log;
    let cast = size(borsh::to_vec(&m.log.spells[0]).unwrap());
    let pending = size(borsh::to_vec(&(&m, &c)).unwrap()) + landings * 6 * cast;
    let outcome = size(borsh::to_vec(&Outcome::default()).unwrap());
    let clash = size(borsh::to_vec(&m.log.clash).unwrap());
    let report = Report::default().bytes().len();
    let public_turn = outcome + clash + report;
    let secret = 8 + 192 + 12 + layout + pending + history;
    let pocket = 8 + 4 + 7 + 1 + 4 + c.intel(&m, 0).len() + landings * cast + 32 + 8;
    let arena = 8
        + 32
        + 1
        + 384
        + 32
        + 8
        + 5
        + 32
        + 12
        + c.view(&m).len()
        + turns * public_turn
        + 192
        + layout
        + history;
    assert_eq!((log, public_turn), (220, 105));
    assert_eq!((arena, secret, pocket), (6167, 4622, 169));
    assert!(arena <= 8704 && secret <= 5632 && pocket <= 192);
}

fn guardians(pos: &[u8], reds: &[u8], safe: &[u8]) -> (Board, Match, Storm) {
    let (b, mut m, _) = setup(pos, reds, safe, false);
    let mut c = Storm::default();
    c.start_rules(&mut m, true).unwrap();
    (b, m, c)
}

#[test]
fn prediction_stays_private_until_smash_and_does_not_overrule_a_strike() {
    for (dest, marks, attacks, victim, reason) in [
        ([6, 8], [7, NONE], [12, 12], 1, PREDICTION),
        ([6, 8], [NONE, 7], [7, 12], 1, STRIKE),
        ([7, 8], [7, NONE], [7, 12], 0, DISTANCE),
        ([6, 8], [NONE, NONE], [12, 12], NONE, SHARED),
        ([6, 8], [7, 7], [7, 7], NONE, SHARED),
    ] {
        let (mut b, mut m, mut c) = guardians(&[6, 8], &[7], &[12]);
        b.green = (b.green & !(1 << 12)) | (1 << 19);
        assert!(c.predict(&mut m, 0, dest[0], 9).is_err());
        for i in 0..2 {
            c.predict(&mut m, i, dest[i], marks[i]).unwrap();
        }
        assert!(c.advance_rules(&mut m, &b, false, true).unwrap().is_none());
        assert_eq!(m.step, SMASH);
        assert_eq!(c.public.report.claims, [NONE; 6]);
        for (i, t) in attacks.into_iter().enumerate() {
            c.respond(&mut m, i, t).unwrap()
        }
        let (log, o, report) = c.advance_rules(&mut m, &b, false, true).unwrap().unwrap();
        assert_eq!(log.decisions[..2], marks);
        assert_eq!(report.claims[..2], marks);
        assert_eq!(report.waves[0], [7, victim, reason]);
        assert_eq!(o.red, 1 << 7);
        assert_eq!(m.state.phase, DONE);
        assert_eq!(m.state.credits[..2], [2, 2]);
        assert_eq!(m.state.pot, 0);
        if victim == NONE {
            assert_eq!(m.state.earned[..2], [3 * STAKE; 2]);
            assert_eq!(o.eliminated, 0);
        } else {
            assert_eq!(m.state.earned[1 - victim as usize], 6 * STAKE);
        }
    }
}
#[test]
fn last_green_keeps_its_own_reward_before_the_final_wave_split() {
    let (b, mut m, mut c) = guardians(&[6, 8], &[7], &[12]);
    for (i, t) in [6, 8].into_iter().enumerate() {
        c.respond(&mut m, i, t).unwrap()
    }
    c.advance_rules(&mut m, &b, false, true).unwrap();
    c.respond(&mut m, 0, HOLD).unwrap();
    c.respond(&mut m, 1, 12).unwrap();
    let (_, o, r) = c.advance_rules(&mut m, &b, false, true).unwrap().unwrap();
    assert_eq!(o.paid, 2);
    assert_eq!(r.waves[0], [7, NONE, SHARED]);
    assert_eq!(m.state.earned[..2], [STAKE, 5 * STAKE]);
    assert_eq!(m.state.credits[..2], [1, 2]);
}

#[test]
fn automatic_last_wave_excludes_an_earlier_victim_and_uses_last_landing() {
    let (b, mut m, mut c) = guardians(&[6, 8, 17], &[7, 12], &[]);
    for (i, t) in [6, 8, 17].into_iter().enumerate() {
        c.respond(&mut m, i, t).unwrap()
    }
    c.advance_rules(&mut m, &b, false, true).unwrap();
    for i in 0..3 {
        c.respond(&mut m, i, 7).unwrap()
    }
    let (_, o, r) = c.advance_rules(&mut m, &b, false, true).unwrap().unwrap();
    assert_eq!(r.waves[..2], [[7, 0, LANDING], [12, 2, DISTANCE]]);
    assert_eq!(o.eliminated, 5);
    assert_eq!(m.state.earned[1], 6 * STAKE);
    assert_eq!(m.state.phase, DONE);
}

#[test]
fn an_equal_final_distance_rewards_the_larger_dodge() {
    let (b, mut m, mut c) = guardians(&[6, 9], &[7], &[12]);
    c.predict(&mut m, 0, 5, 7).unwrap();
    c.predict(&mut m, 1, 9, 7).unwrap();
    c.advance_rules(&mut m, &b, false, true).unwrap();
    for i in 0..2 {
        c.respond(&mut m, i, 7).unwrap()
    }
    let (_, _, r) = c.advance_rules(&mut m, &b, false, true).unwrap().unwrap();
    assert_eq!(r.waves[0], [7, 1, DODGE]);
}

#[test]
fn guardians_timeouts_never_reenter_the_old_finale() {
    for seed in 0..=255 {
        let b = Board::new([seed; 32]);
        let mut m = Match::new(&b);
        let mut c = Storm::default();
        let mut steps = 0;
        while m.state.phase != DONE {
            assert!(steps < 128);
            steps += 1;
            if m.state.phase == COLLAPSE {
                assert!(matches!(m.step, MOVE | SMASH));
                assert!(m.state.intact.count_ones() > 1);
            }
            if let Some((_, o, r)) = c.advance_rules(&mut m, &b, true, true).unwrap() {
                let shared = r.waves.iter().any(|w| w[2] == SHARED);
                assert_eq!(
                    o.red.count_ones(),
                    o.eliminated.count_ones() + u32::from(shared)
                );
                assert!(!shared || m.state.phase == DONE);
            }
        }
        assert!(matches!(m.state.alive.count_ones(), 1 | 2));
        assert_eq!(m.state.intact & b.red, 0);
        assert_eq!(m.state.earned.iter().sum::<u64>(), 6 * STAKE);
    }
}

#[test]
fn a_shared_result_keeps_earlier_earnings_and_assigns_the_odd_lamport() {
    let (b, mut m, mut c) = guardians(&[8, 6], &[7], &[12]);
    m.state.earned[0] = 1;
    m.state.pot -= 1;
    for (i, t) in [8, 6].into_iter().enumerate() {
        c.respond(&mut m, i, t).unwrap()
    }
    c.advance_rules(&mut m, &b, false, true).unwrap();
    for i in 0..2 {
        c.respond(&mut m, i, 7).unwrap()
    }
    let (_, _, r) = c.advance_rules(&mut m, &b, false, true).unwrap().unwrap();
    assert_eq!(r.waves[0], [7, NONE, SHARED]);
    assert_eq!(m.state.earned[..2], [3 * STAKE, 3 * STAKE]);
}
