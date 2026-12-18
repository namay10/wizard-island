use game_engine::*;
fn layout(red: u32) -> Board {
    let green = (0..20)
        .filter(|i| red & (1 << i) == 0)
        .take(4)
        .fold(0, |m, t| m | (1 << t));
    Board {
        seed: [42; 32],
        red,
        green,
    }
}
#[test]
fn enumerate_red_placements() {
    let (mut total, mut quiet, mut collapse, mut survivors) = (0, 0, 0, 0);
    for red in 0..(1u32 << 20) {
        if red.count_ones() != 5 {
            continue;
        }
        total += 1;
        let b = layout(red);
        let mut s = State::default();
        while s.phase == LAND {
            // Sampling a random permutation of colors is equivalent to fixed, distinct row-major choices.
            let mut p = Pending::default();
            let mut free = s.intact;
            for i in 0..6 {
                if s.alive & (1 << i) != 0 {
                    let tile = free.trailing_zeros() as u8;
                    p.submit(&s, i, Action::landing(s.intact, 0, &[tile]).unwrap())
                        .unwrap();
                    free ^= 1 << tile;
                }
            }
            let (next, r) = resolve(&s, &b, &p, false, &DemoTie).unwrap();
            if s.turn == 1 && r.outcome.eliminated == 0 {
                quiet += 1
            }
            s = next;
        }
        if s.phase == COLLAPSE {
            collapse += 1;
            survivors += s.alive.count_ones()
        }
    }
    assert_eq!(total, 15504);
    let pct = |n: u32| 100. * n as f64 / total as f64;
    println!(
        "quiet {:.4}%, collapse {:.4}%, landing win {:.4}%, mean entrants {:.4}",
        pct(quiet),
        pct(collapse),
        pct(total - collapse),
        survivors as f64 / collapse as f64
    );
    assert_eq!(quiet, 2002);
    assert!((pct(quiet) - 12.91).abs() < 0.01);
    assert!((pct(collapse) - 57.35).abs() < 0.01);
    assert!((survivors as f64 / collapse as f64 - 2.87).abs() < 0.005);
}
#[test]
fn no_stranded_wizard() {
    for i in 0..20 {
        for j in 0..20 {
            let a = automatic_collapse(i, true, 1 << j).unwrap();
            assert!(legal_move(i, a.tiles[0], true));
            assert!(can_smash(a.tiles[0], j, 1 << j));
        }
    }
    assert_eq!(dist2(0, 19), 2);
}
#[test]
fn contested_and_radar() {
    let s = State::default();
    let b = layout(31);
    let mut p = Pending::default();
    assert_eq!(p.scan(&s, &b, 0, 4), Err(Error::Invalid));
    assert!(p.scan(&s, &b, 0, 0).unwrap().found);
    assert_eq!(p.scan(&s, &b, 0, 5), Err(Error::Used));
    for i in 0..6 {
        let a = Action::landing(s.intact, if i == 4 { 3 } else { 2 }, &[10, 11, 12]).unwrap();
        p.submit(&s, i, a).unwrap();
        assert_eq!(p.submit(&s, i, a), Err(Error::Locked));
    }
    let (n, t) = resolve(&s, &b, &p, false, &DemoTie).unwrap();
    assert_eq!(n.credits, [3, 3, 3, 3, 0, 3]);
    assert_eq!(t.outcome.assigned[4], 10);
    assert_eq!(t.outcome.spent.count_ones(), 6);
    assert_eq!(
        n.validate(4, &Action::landing(n.intact, 1, &[]).unwrap()),
        Err(Error::Credits)
    );
}
#[test]
fn simultaneous_smashes_and_pot() {
    let b = layout(31);
    let s = State {
        phase: COLLAPSE,
        alive: 7,
        intact: 0b100011,
        pos: [0, 1, 5, 0, 0, 0],
        pot: 3 * STAKE,
        ..Default::default()
    };
    let mut p = Pending::default();
    for (i, t) in [0, 1, 5].into_iter().enumerate() {
        p.submit(&s, i, Action::smash(0, t)).unwrap()
    }
    let (n, r) = resolve(&s, &b, &p, false, &DemoTie).unwrap();
    assert_eq!(r.outcome.tied, 3);
    assert_eq!(n.phase, DONE);
    assert_eq!(r.outcome.eliminated.count_ones(), 2);
    assert!(n.earned[2] >= 5 * STAKE);
    let mut p = Pending::default();
    for i in 0..3 {
        p.submit(&s, i, Action::smash(0, 0)).unwrap()
    }
    let (n, r) = resolve(&s, &b, &p, false, &DemoTie).unwrap();
    assert_eq!(r.outcome.eliminated.count_ones(), 1);
    assert_eq!(n.pot, 4 * STAKE);
    assert_eq!(
        n.eligible(r.outcome.eliminated.trailing_zeros() as usize),
        Err(Error::Seat)
    );
}
#[test]
fn eliminated_green_smasher_is_paid_and_dust_carries() {
    let b = layout(31);
    let s = State {
        phase: COLLAPSE,
        alive: 15,
        intact: 39,
        pos: [0, 5, 5, 5, 0, 0],
        pot: 2 * STAKE - 1,
        earned: [1, 0, 0, 0, 0, 0],
        ..Default::default()
    };
    let mut p = Pending::default();
    for (i, t) in [5, 5, 5, 0].into_iter().enumerate() {
        p.submit(&s, i, Action::smash(s.pos[i], t)).unwrap()
    }
    let (n, r) = resolve(&s, &b, &p, false, &DemoTie).unwrap();
    assert_eq!(r.outcome.eliminated, 1);
    assert_eq!(r.outcome.paid, 7);
    assert_eq!(n.pot, 2);
    assert_eq!(n.earned[0], STAKE);
}
#[test]
fn varied_games_and_timeouts() {
    let mut rng = 17u64;
    let mut random = || {
        rng = rng.wrapping_mul(6364136223846793005).wrapping_add(1);
        (rng >> 32) as usize
    };
    for _ in 0..1500 {
        let b = Board::new(hash(&[&random().to_le_bytes()]));
        let mut s = State::default();
        while s.phase != DONE {
            let mut p = Pending::default();
            for i in 0..6 {
                if s.alive & (1 << i) == 0 || random() % 5 == 0 {
                    continue;
                }
                let a = if s.phase == LAND {
                    let tiles: Vec<_> = (0..20).filter(|t| s.intact & (1 << t) != 0).collect();
                    Action::landing(
                        s.intact,
                        (random() % (s.credits[i] + 1) as usize) as u8,
                        &[tiles[random() % tiles.len()]],
                    )
                    .unwrap()
                } else {
                    let mut choices = vec![];
                    for d in 0..20 {
                        if legal_move(s.pos[i], d, s.stayed & (1 << i) != 0) {
                            if s.credits[i] > 0 {
                                choices.push(Action::smash(d, NONE))
                            }
                            for t in 0..20 {
                                if can_smash(d, t, s.intact) {
                                    choices.push(Action::smash(d, t))
                                }
                            }
                        }
                    }
                    choices[random() % choices.len()]
                };
                p.submit(&s, i, a).unwrap();
            }
            let (next, t) = resolve(&s, &b, &p, true, &DemoTie).unwrap();
            assert_eq!(next.intact & !s.intact, 0);
            assert_eq!(t.automatic, s.alive & !p.locked);
            if s.phase == COLLAPSE {
                assert_ne!(next.phase, LAND)
            }
            s = next;
        }
        assert!(s.turn - 1 <= MAX_TURNS);
        assert_eq!(s.earned.iter().sum::<u64>(), 6 * STAKE);
    }
}
