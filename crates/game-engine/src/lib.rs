//! Wizard Island v1. Coordinates are row-major. All money is in lamports.
use borsh::{BorshDeserialize as Read, BorshSerialize as Write};
use solana_sha256_hasher::hashv;
pub type Hash = [u8; 32];
pub const RULES: u8 = 1;
pub const STAKE: u64 = 10_000_000;
pub const ALL: u8 = 63;
pub const NONE: u8 = 255;
pub const MAX_TURNS: u8 = 18;
pub const LAND: u8 = 1;
pub const COLLAPSE: u8 = 2;
pub const DONE: u8 = 3;
const GRID: u32 = (1 << 20) - 1;
pub type Result<T> = core::result::Result<T, Error>;
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Error {
    Seat,
    Locked,
    Phase,
    Invalid,
    Credits,
    Used,
    Invariant,
    Incomplete,
}
fn check(b: bool, e: Error) -> Result<()> {
    if b {
        Ok(())
    } else {
        Err(e)
    }
}
pub fn hash(parts: &[&[u8]]) -> Hash {
    hashv(parts).to_bytes()
}
pub fn commitment(id: &Hash, player: &Hash, secret: &Hash) -> Hash {
    hash(&[b"wizard/join", &[RULES], id, player, secret])
}
pub fn derive(id: &Hash, vrf: &Hash, s: &[Hash; 6]) -> Hash {
    hash(&[
        b"wizard/seed",
        &[RULES],
        id,
        vrf,
        &s[0],
        &s[1],
        &s[2],
        &s[3],
        &s[4],
        &s[5],
    ])
}
#[derive(Write, Read, Clone, Debug, PartialEq, Eq)]
pub struct Board {
    pub seed: Hash,
    pub red: u32,
    pub green: u32,
}
impl Board {
    pub fn new(seed: Hash) -> Self {
        let mut colors = [0u8; 20];
        colors[..5].fill(1);
        colors[5..9].fill(2);
        let mut counter = 0u32;
        for i in (1..20).rev() {
            let n = i as u32 + 1;
            let j = loop {
                let h = hash(&[b"wizard/shuffle", &seed, &counter.to_le_bytes()]);
                counter += 1;
                let x = u32::from_le_bytes([h[0], h[1], h[2], h[3]]);
                if x >= n.wrapping_neg() % n {
                    break (x % n) as usize;
                }
            };
            colors.swap(i, j);
        }
        let mask = |color| {
            colors
                .iter()
                .enumerate()
                .fold(0, |m, (i, &v)| m | ((v == color) as u32) << i)
        };
        Self {
            seed,
            red: mask(1),
            green: mask(2),
        }
    }
    pub fn commitment(&self) -> Hash {
        let salt = hash(&[b"wizard/salt", &self.seed]);
        hash(&[
            b"wizard/board",
            &salt,
            &self.red.to_le_bytes(),
            &self.green.to_le_bytes(),
        ])
    }
    fn priority(&self, turn: u8, tile: u8, seat: usize) -> Hash {
        hash(&[b"wizard/bid", &self.seed, &[turn, tile, seat as u8]])
    }
}

#[derive(Write, Read, Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Action {
    pub tiles: [u8; 20],
    pub bid: u8,
}
impl Action {
    pub fn smash(dest: u8, target: u8) -> Self {
        let mut a = Self::default();
        a.tiles[0] = dest;
        a.tiles[1] = target;
        a
    }
    pub fn landing(intact: u32, bid: u8, preferred: &[u8]) -> Result<Self> {
        let mut a = Self {
            tiles: [NONE; 20],
            bid,
        };
        let mut n = 0;
        let mut left = intact;
        for &t in preferred {
            check(t < 20 && left & (1 << t) != 0, Error::Invalid)?;
            a.tiles[n] = t;
            n += 1;
            left ^= 1 << t;
        }
        for t in 0..20 {
            if left & (1 << t) != 0 {
                a.tiles[n] = t;
                n += 1
            }
        }
        Ok(a)
    }
}
#[derive(Write, Read, Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Scan {
    pub turn: u8,
    pub origin: u8,
    pub intact: u32,
    pub found: bool,
}
#[derive(Write, Read, Debug, Clone, PartialEq, Eq)]
pub struct State {
    pub phase: u8,
    pub turn: u8,
    pub alive: u8,
    pub intact: u32,
    pub credits: [u8; 6],
    pub pos: [u8; 6],
    pub stayed: u8,
    pub pot: u64,
    pub earned: [u64; 6],
}
impl Default for State {
    fn default() -> Self {
        Self {
            phase: LAND,
            turn: 1,
            alive: ALL,
            intact: GRID,
            credits: [3; 6],
            pos: [NONE; 6],
            stayed: 0,
            pot: 0,
            earned: [0; 6],
        }
    }
}
#[derive(Write, Read, Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Outcome {
    pub assigned: [u8; 6],
    pub red: u32,
    pub green: u32,
    pub spent: u32,
    pub eliminated: u8,
    pub paid: u8,
    pub share: u64,
    pub tied: u32,
    pub victims: [u8; 6],
}
#[derive(Write, Read, Debug, Clone, PartialEq, Eq)]
pub struct Turn {
    pub actions: [Action; 6],
    pub automatic: u8,
    pub outcome: Outcome,
}
#[derive(Write, Read, Debug, Clone, PartialEq, Eq, Default)]
pub struct Pending {
    pub actions: [Action; 6],
    pub locked: u8,
    pub scans: [Scan; 6],
}

pub fn dist2(a: u8, b: u8) -> u8 {
    let x = (a % 5).abs_diff(b % 5);
    let y = (a / 5).abs_diff(b / 5);
    x.min(5 - x).pow(2) + y.min(4 - y).pow(2)
}
pub fn legal_move(from: u8, to: u8, stayed: bool) -> bool {
    from < 20 && to < 20 && (!stayed || from != to) && dist2(from, to) <= 2
}
pub fn can_smash(dest: u8, t: u8, intact: u32) -> bool {
    dest < 20 && t < 20 && intact & (1 << t) != 0 && dist2(dest, t) <= 4
}
pub fn automatic_collapse(pos: u8, stayed: bool, intact: u32) -> Result<Action> {
    for dest in 0..20 {
        if !legal_move(pos, dest, stayed) {
            continue;
        }
        for t in 0..20 {
            if can_smash(dest, t, intact) {
                return Ok(Action::smash(dest, t));
            }
        }
    }
    Err(Error::Invariant)
}
impl State {
    pub fn automatic(&self, i: usize) -> Result<Action> {
        self.eligible(i)?;
        if self.phase == LAND {
            Action::landing(self.intact, 0, &[])
        } else {
            automatic_collapse(self.pos[i], self.stayed & (1 << i) != 0, self.intact)
        }
    }
    pub fn eligible(&self, i: usize) -> Result<()> {
        check(matches!(self.phase, LAND | COLLAPSE), Error::Phase)?;
        check(i < 6 && self.alive & (1 << i) != 0, Error::Seat)
    }
    pub fn validate(&self, i: usize, a: &Action) -> Result<()> {
        self.eligible(i)?;
        check(a.bid <= self.credits[i], Error::Credits)?;
        if self.phase == LAND {
            let n = self.intact.count_ones() as usize;
            check(
                Action::landing(self.intact, a.bid, &a.tiles[..n])? == *a,
                Error::Invalid,
            )
        } else {
            let [d, t, ..] = a.tiles;
            check(
                legal_move(self.pos[i], d, self.stayed & (1 << i) != 0)
                    && *a == Action::smash(d, t),
                Error::Invalid,
            )?;
            if t == NONE {
                check(self.credits[i] > 0, Error::Credits)
            } else {
                check(can_smash(d, t, self.intact), Error::Invalid)
            }
        }
    }
    pub fn audit(&self, b: &Board) -> Result<()> {
        self.audit_result(b, false)
    }
    fn audit_result(&self, b: &Board, shared: bool) -> Result<()> {
        let n = self.alive.count_ones();
        check(
            n > 0
                && self.alive & !ALL == 0
                && self.intact & !GRID == 0
                && (!shared || (n == 2 && self.phase == DONE && self.pot == 0))
                && (self.intact & b.red).count_ones() + 1 + u32::from(shared) == n
                && b.red.count_ones() == 5
                && b.green.count_ones() == 4
                && b.red & b.green == 0
                && self.credits.iter().all(|&c| c <= 3)
                && (n == 1 || shared) == (self.phase == DONE)
                && self.turn <= MAX_TURNS + u8::from(self.phase == DONE),
            Error::Invariant,
        )?;
        let active = if self.phase == DONE {
            0
        } else {
            n as u64 * STAKE
        };
        check(
            self.earned.iter().try_fold(
                active.checked_add(self.pot).ok_or(Error::Invariant)?,
                |a, x| a.checked_add(*x),
            ) == Some(6 * STAKE),
            Error::Invariant,
        )
    }
}
impl Pending {
    fn unlocked(&self, s: &State, i: usize) -> Result<()> {
        s.eligible(i)?;
        check(self.locked & (1 << i) == 0, Error::Locked)
    }
    pub fn submit(&mut self, s: &State, i: usize, a: Action) -> Result<()> {
        self.unlocked(s, i)?;
        s.validate(i, &a)?;
        self.actions[i] = a;
        self.locked |= 1 << i;
        Ok(())
    }
    pub fn scan(&mut self, s: &State, b: &Board, i: usize, t: u8) -> Result<Scan> {
        self.unlocked(s, i)?;
        check(self.scans[i].turn == 0, Error::Used)?;
        check(t < 15 && t % 5 < 4, Error::Invalid)?;
        let scan = Scan {
            turn: s.turn,
            origin: t,
            intact: s.intact,
            found: s.intact & b.red & (0b1100011 << t) != 0,
        };
        self.scans[i] = scan;
        Ok(scan)
    }
}
pub trait DistanceTie {
    fn select(&self, seed: &Hash, turn: u8, wave: u8, eligible: u8) -> Result<usize>;
}
/// Development only. All equal-nearest choices are marked on the transcript.
pub struct DemoTie;
impl DistanceTie for DemoTie {
    fn select(&self, seed: &Hash, turn: u8, wave: u8, eligible: u8) -> Result<usize> {
        (0..6)
            .filter(|i| eligible & (1 << i) != 0)
            .min_by_key(|&i| hash(&[b"wizard/demo-tie", seed, &[turn, wave, i as u8]]))
            .ok_or(Error::Invariant)
    }
}

fn landing(s: &mut State, b: &Board, actions: &[Action; 6], o: &mut Outcome) -> Result<()> {
    let mut free = s.intact;
    let mut losers = s.alive;
    for t in 0..20 {
        let mut count = 0;
        let mut best = None;
        for i in 0..6 {
            if s.alive & (1 << i) != 0 && actions[i].tiles[0] == t {
                count += 1;
                let rank = (actions[i].bid, b.priority(s.turn, t, i), i);
                if best.is_none_or(|current| rank > current) {
                    best = Some(rank)
                }
            }
        }
        if let Some((bid, _, i)) = best {
            if count > 1 {
                s.credits[i] = s.credits[i].checked_sub(bid).ok_or(Error::Credits)?
            }
            losers &= !(1 << i);
            free &= !(1 << t);
            o.assigned[i] = t;
        }
    }
    while losers != 0 {
        let i = (0..6)
            .filter(|i| losers & (1 << i) != 0)
            .min_by_key(|&i| b.priority(s.turn, NONE, i))
            .ok_or(Error::Invariant)?;
        let t = actions[i]
            .tiles
            .iter()
            .copied()
            .find(|&t| t < 20 && free & (1 << t) != 0)
            .ok_or(Error::Invariant)?;
        free &= !(1 << t);
        losers &= !(1 << i);
        o.assigned[i] = t;
    }
    o.spent = s.intact ^ free;
    for (i, &t) in o.assigned.iter().enumerate() {
        if t != NONE {
            s.pos[i] = t;
            if b.red & (1 << t) != 0 {
                o.eliminated |= 1 << i;
                o.victims[i] = t
            }
            if b.green & (1 << t) != 0 {
                o.paid |= 1 << i
            }
        }
    }
    Ok(())
}

fn collapse(
    s: &mut State,
    b: &Board,
    actions: &[Action; 6],
    o: &mut Outcome,
    ties: &impl DistanceTie,
) -> Result<()> {
    s.stayed = 0;
    for (i, a) in actions.iter().enumerate() {
        if s.alive & (1 << i) == 0 {
            continue;
        }
        let [d, t, ..] = a.tiles;
        if d == s.pos[i] {
            s.stayed |= 1 << i
        }
        s.pos[i] = d;
        o.assigned[i] = t;
        if t == NONE {
            s.credits[i] = s.credits[i].checked_sub(1).ok_or(Error::Credits)?
        } else {
            o.spent |= 1 << t;
            if b.green & (1 << t) != 0 {
                o.paid |= 1 << i
            }
        }
    }
    let mut waves = o.spent & b.red;
    // Recompute the global nearest pair after each impact. Equal-distance
    // waves have a stable tile order independent of transaction arrival.
    while waves != 0 {
        let mut best = (u8::MAX, NONE);
        for t in 0..20 {
            if waves & (1 << t) != 0 {
                for i in 0..6 {
                    if (s.alive & !o.eliminated) & (1 << i) != 0 {
                        best = best.min((dist2(t, s.pos[i]), t))
                    }
                }
            }
        }
        let (dist, t) = best;
        check(t != NONE, Error::Invariant)?;
        let mut candidates = 0u8;
        for i in 0..6 {
            if (s.alive & !o.eliminated) & (1 << i) != 0 && dist2(t, s.pos[i]) == dist {
                candidates |= 1 << i
            }
        }
        let victim = if candidates.count_ones() > 1 {
            o.tied |= 1 << t;
            ties.select(&b.seed, s.turn, t, candidates)?
        } else {
            candidates.trailing_zeros() as usize
        };
        check(
            victim < 6 && candidates & (1 << victim) != 0,
            Error::Invariant,
        )?;
        o.victims[victim] = t;
        o.eliminated |= 1 << victim;
        waves ^= 1 << t;
    }
    Ok(())
}

/// Pure atomic transition. The old state and pending choices remain valid on error.
pub fn resolve(
    state: &State,
    b: &Board,
    p: &Pending,
    timeout: bool,
    ties: &impl DistanceTie,
) -> Result<(State, Turn)> {
    state.audit(b)?;
    check(state.phase != DONE, Error::Phase)?;
    let mut s = state.clone();
    let automatic = s.alive & !p.locked;
    check(automatic == 0 || timeout, Error::Incomplete)?;
    check(p.locked & !s.alive == 0, Error::Invalid)?;
    let mut actions = p.actions;
    for (i, a) in actions.iter_mut().enumerate() {
        if automatic & (1 << i) != 0 {
            *a = s.automatic(i)?
        }
        if s.alive & (1 << i) != 0 {
            s.validate(i, a)?
        } else {
            check(*a == Action::default(), Error::Invalid)?
        }
    }
    let mut o = Outcome {
        assigned: [NONE; 6],
        victims: [NONE; 6],
        ..Outcome::default()
    };
    if s.phase == LAND {
        landing(&mut s, b, &actions, &mut o)?
    } else {
        collapse(&mut s, b, &actions, &mut o, ties)?
    }
    settle(&mut s, b, &mut o)?;
    s.audit(b)?;
    Ok((
        s,
        Turn {
            actions,
            automatic,
            outcome: o,
        },
    ))
}

fn settle(s: &mut State, b: &Board, o: &mut Outcome) -> Result<()> {
    settle_result(s, b, o, false)
}
fn settle_result(s: &mut State, b: &Board, o: &mut Outcome, shared: bool) -> Result<()> {
    o.red = o.spent & b.red;
    o.green = o.spent & b.green;
    check(
        o.spent & !s.intact == 0
            && o.eliminated.count_ones() + u32::from(shared) == o.red.count_ones(),
        Error::Invariant,
    )?;
    s.alive &= !o.eliminated;
    s.intact &= !o.spent;
    s.pot = s
        .pot
        .checked_add(o.eliminated.count_ones() as u64 * STAKE)
        .ok_or(Error::Invariant)?;
    if o.paid != 0 {
        let n = o.paid.count_ones() as u64;
        o.share = s.pot / n;
        s.pot %= n;
        for i in 0..6 {
            if o.paid & (1 << i) != 0 {
                s.earned[i] = s.earned[i].checked_add(o.share).ok_or(Error::Invariant)?
            }
        }
    }
    let n = s.alive.count_ones();
    if shared {
        check(
            n == 2 && (s.intact & b.red) == 0 && o.tied & o.red != 0,
            Error::Invariant,
        )?;
        s.phase = DONE;
        // Both stakes return intact. Allocate any indivisible lamport by
        // board position, then seat only if the two wizards overlap.
        let first = (0..6)
            .filter(|&i| s.alive & (1 << i) != 0)
            .min_by_key(|&i| s.pos[i])
            .ok_or(Error::Invariant)?;
        for i in 0..6 {
            if s.alive & (1 << i) != 0 {
                let award = STAKE + s.pot / 2 + if i == first { s.pot % 2 } else { 0 };
                s.earned[i] = s.earned[i].checked_add(award).ok_or(Error::Invariant)?;
            }
        }
        s.pot = 0;
    } else if n == 1 {
        s.phase = DONE;
        let i = s.alive.trailing_zeros() as usize;
        s.earned[i] = s.earned[i]
            .checked_add(STAKE)
            .and_then(|e| e.checked_add(s.pot))
            .ok_or(Error::Invariant)?;
        s.pot = 0;
    } else if s.intact.count_ones() <= 2 * n - 1 {
        s.phase = COLLAPSE
    }
    s.turn += 1;
    Ok(())
}

pub mod arcana;
pub mod collapse;
