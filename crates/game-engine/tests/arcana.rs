use game_engine::{arcana::*, *};

fn tile(mask: u32) -> u8 {
    assert_ne!(mask, 0);
    mask.trailing_zeros() as u8
}

#[test]
fn deals_are_stable_and_single_offers_never_repeat() {
    let mut opening = std::collections::BTreeSet::new();
    for seed in 0..=255 {
        let b = Board::new([seed; 32]);
        let mut m = Match::new(&b);
        assert_eq!(m, Match::new(&b));
        let first = m.log.offer;
        opening.insert(first);
        assert!(!first.contains(&MEMORY));
        assert_eq!(
            first
                .map(|x| x / 2)
                .into_iter()
                .collect::<std::collections::BTreeSet<_>>()
                .len(),
            3
        );
        let mut seen = 0;
        while m.state.phase != DONE {
            assert_eq!(m.view().len(), VIEW);
            assert_eq!(m.intel(0).len(), 54);
            assert_eq!(borsh::to_vec(&m.log).unwrap().len(), RECORD);
            let old = m.log.offer;
            if m.step == LAND {
                assert!(old[0] < old[1] && old[1] < old[2] && old[2] < 8);
                for k in old {
                    if [RADAR, SACRIFICE, TIME].contains(&k) {
                        assert_eq!(seen & (1 << k), 0);
                        seen |= 1 << k
                    }
                }
                if m.state.alive.count_ones() < 4 {
                    assert!(!old.contains(&TIME))
                }
            }
            if m.step == COLLAPSE {
                assert_eq!(old, [NONE; 3]);
            }
            let done = m.advance(&b, true).unwrap();
            if done.is_none() {
                assert_eq!(m.log.offer, old)
            }
        }
        assert_eq!(m.state.earned.iter().sum::<u64>(), 6 * STAKE);
    }
    assert_eq!(opening.len(), 20);
}

#[test]
fn opening_cast_spends_the_balance_and_survival_restores_one() {
    let b = Board::new([48; 32]);
    let mut m = Match::new(&b);
    assert_eq!(m.state.credits, [2; 6]);
    m.log.offer = [RADAR, WHISPER, SACRIFICE];
    m.cast(&b, 0, RADAR, [0, NONE, NONE]).unwrap();
    let mut safe = m.state.intact & !b.red;
    for i in 0..6 {
        let t = tile(safe);
        safe &= !bit(t);
        m.submit(i, Action::landing(m.state.intact, 0, &[t]).unwrap())
            .unwrap();
    }
    m.advance(&b, false).unwrap().unwrap();
    assert_eq!(m.step, LAND);
    assert_eq!(m.state.credits, [1, 3, 3, 3, 3, 3]);
    m.log.offer = [RADAR, WHISPER, SACRIFICE];
    let t = tile(safe);
    assert_eq!(m.cast(&b, 0, WHISPER, [t, NONE, NONE]), Err(Error::Credits));
    m.cast(&b, 1, WHISPER, [t, NONE, NONE]).unwrap();
}

#[test]
fn public_claims_do_not_disclose_the_answer() {
    let b = Board::new([87; 32]);
    let mut m = Match::new(&b);
    m.log.offer = [PROPHECY, WHISPER, SACRIFICE];
    let red = tile(b.red);
    let green = tile(b.green);
    let grey = tile(0xfffff & !(b.green | b.red));
    let initial = m.view();
    assert_eq!(
        m.cast(&b, 0, PROPHECY, [red, NONE, NONE]).unwrap().result[0],
        0
    );
    assert_eq!(m.view(), initial);
    assert_eq!(m.intel(1)[0], NONE);
    assert!(m
        .submit(0, Action::landing(m.state.intact, 0, &[red]).unwrap())
        .is_err());
    m.declare(0, 1).unwrap();
    assert_eq!(&m.view()[88..92], &[PROPHECY, red, 1, NONE]);
    let visible = m.view();
    m.cast(&b, 1, WHISPER, [grey, NONE, NONE]).unwrap();
    assert_eq!(m.view(), visible);
    let options = [green, red, grey];
    let owl = m.cast(&b, 2, SACRIFICE, options).unwrap();
    assert_eq!(owl.result[0], red);
    assert_eq!(&m.view()[96..100], &[SACRIFICE, green, red, grey]);
    assert_eq!(m.intel(2)[4], red);
}

#[test]
fn restrictive_spells_and_duel_fallbacks_share_the_same_legal_mask() {
    let b = Board::new([28; 32]);
    let mut m = Match::new(&b);
    m.log.offer = [FORBID, PROPHECY, RADAR];
    m.cast(&b, 0, FORBID, [1, 2, NONE]).unwrap();
    assert!(m
        .submit(0, Action::landing(m.state.intact, 0, &[1]).unwrap())
        .is_err());
    for i in 0..6 {
        m.submit(
            i,
            Action::landing(m.state.intact, 0, &[0, 1, 2, 3]).unwrap(),
        )
        .unwrap();
    }
    m.advance(&b, false).unwrap();
    for i in 0..6 {
        m.respond(i, 1).unwrap();
    }
    m.advance(&b, false).unwrap();
    assert_eq!(m.step, DRAW);
    for i in 0..6 {
        m.respond(i, if i == 1 { 5 } else { 1 }).unwrap();
    }
    let (_, r) = m.advance(&b, false).unwrap().unwrap();
    assert_eq!(r.assigned[1], 0);
    assert!(r.assigned[0] > 2);
    assert_eq!(m.hands[1], 15);
    assert_eq!(m.state.credits[0], u8::from(m.state.alive & 1 != 0));
    assert_eq!(m.state.credits[1], 2 + u8::from(m.state.alive & 2 != 0));
}

#[test]
fn moonflower_only_blooms_for_a_surviving_green() {
    for seed in 0..64 {
        let b = Board::new([seed; 32]);
        let mut m = Match::new(&b);
        m.log.offer = [FLOWER, WHISPER, RADAR];
        let t = tile(b.green);
        let corner = (t / 5).min(2) * 5 + (t % 5).min(3);
        m.cast(&b, 0, FLOWER, [corner, NONE, NONE]).unwrap();
        assert_eq!(m.intel(0)[7], NONE);
        let mut available = 0xfffff & !b.red;
        if seed % 2 == 0 {
            available &= !(99 << corner);
        }
        for i in 0..6 {
            let dest = tile(available);
            m.submit(i, Action::landing(m.state.intact, 0, &[dest]).unwrap())
                .unwrap();
            available &= !bit(dest);
        }
        m.advance(&b, false).unwrap().unwrap();
        let green = m.state.intact & b.green & (99 << corner);
        let result = m.intel(0)[7];
        if green == 0 {
            assert_eq!(result, 20)
        } else {
            assert_ne!(green & bit(result), 0)
        }
        assert_eq!(m.intel(1)[7], NONE)
    }
}
