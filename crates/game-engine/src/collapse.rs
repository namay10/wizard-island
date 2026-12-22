//! Rules 3 and 4. Movement and attack are independent simultaneous decisions.
//! State and balances advance exactly once, even when a wave needs a duel.
use super::*;
use arcana::{Cast, Match, Record};
pub const MOVE: u8 = 8;
pub const SMASH: u8 = 9;
pub const SIGNAL: u8 = 10; // Subsequent exchanges use steps 12/13 and 14/15.
pub const HOLD: u8 = 20;
pub const DISTANCE: u8 = 0;
pub const STRIKE: u8 = 1;
pub const DODGE: u8 = 2;
pub const ORDER: u8 = 3;
pub const DUEL: u8 = 4;
pub const PREDICTION: u8 = 5;
pub const SHARED: u8 = 6;
pub const LANDING: u8 = 7;
// Seconds reserved for the reveal and recap before the next input window.
pub fn transition(o: &Outcome, entering: bool, collapse: bool, swords: bool) -> i64 {
    let n = o.eliminated.count_ones() as i64;
    let base = if collapse {
        (4 + n * 2).min(14)
    } else if entering || n > 1 {
        9
    } else if n == 0 && o.green == 0 {
        4
    } else {
        7
    };
    base + if swords { 4 } else { 0 }
}

pub fn distance(a: u8, b: u8) -> u8 {
    (a % 5).abs_diff(b % 5).pow(2) + (a / 5).abs_diff(b / 5).pow(2)
}
fn steps(a: u8, b: u8) -> u8 {
    (a % 5).abs_diff(b % 5).max((a / 5).abs_diff(b / 5))
}
pub fn targets(pos: u8, intact: u32) -> u32 {
    let mut mask = 0;
    for t in 0..20 {
        if intact & (1 << t) != 0 && distance(pos, t) <= 4 {
            mask |= 1 << t;
        }
    }
    mask
}
pub fn destinations(pos: u8, stayed: bool, intact: u32) -> u32 {
    let lone = intact.count_ones() == 1;
    for radius in 1..=2 {
        let mut mask = 0;
        for t in 0..20 {
            if steps(pos, t) <= radius && (!stayed || pos != t) && (lone || targets(t, intact) != 0)
            {
                mask |= 1 << t;
            }
        }
        if mask != 0 {
            return mask;
        }
    }
    0
}
fn seats(mask: u8) -> impl Iterator<Item = usize> {
    (0..6).filter(move |&i| mask & (1 << i) != 0)
}
fn first(mask: u32) -> u8 {
    mask.trailing_zeros() as u8
}
fn ordered(order: &[u8; 6], mask: u8) -> [u8; 6] {
    let mut out = [NONE; 6];
    let mut n = 0;
    for &i in order {
        if i < 6 && mask & (1 << i) != 0 {
            out[n] = i;
            n += 1;
        }
    }
    out
}
#[derive(Clone, Debug, Write, Read, PartialEq, Eq)]
pub struct Report {
    pub to: [u8; 6],
    // Tile, victim, reason in chronological order.
    pub waves: [[u8; 3]; 5],
    pub finalists: [u8; 2],
    // Right signals, flips, missed signals, missed reactions. All are seat masks.
    pub beats: [[u8; 4]; 3],
    pub automatic: [u8; 2],
    // Landing declarations (20..39 are curses), or v4 predictions after Smash.
    pub claims: [u8; 6],
}
impl Default for Report {
    fn default() -> Self {
        Self {
            to: [NONE; 6],
            waves: [[NONE; 3]; 5],
            finalists: [NONE; 2],
            beats: [[0; 4]; 3],
            automatic: [0; 2],
            claims: [NONE; 6],
        }
    }
}
impl Report {
    pub fn bytes(&self) -> Vec<u8> {
        borsh::to_vec(self).unwrap()
    }
    fn hit(&mut self, o: &mut Outcome, t: u8, i: usize, reason: u8) {
        self.waves[o.eliminated.count_ones() as usize] = [t, i as u8, reason];
        o.victims[i] = t;
        o.eliminated |= 1 << i;
    }
}
#[derive(Clone, Debug, Write, Read)]
pub struct Public {
    pub order: [u8; 6],
    pub held: u8,
    pub escape: bool,
    pub report: Report,
    pub pending: Outcome,
    pub red: u8,
    pub score: [u8; 2],
    pub feints: [u8; 2],
    pub last: u8,
}
impl Default for Public {
    fn default() -> Self {
        Self {
            order: [NONE; 6],
            held: 0,
            escape: false,
            report: Report::default(),
            pending: Outcome {
                assigned: [NONE; 6],
                victims: [NONE; 6],
                ..Default::default()
            },
            red: NONE,
            score: [0; 2],
            feints: [2; 2],
            last: NONE,
        }
    }
}
#[derive(Clone, Debug, Write, Read)]
pub struct Storm {
    pub public: Public,
    choices: [u8; 6],
    memory: Vec<[Cast; 6]>,
}
impl Default for Storm {
    fn default() -> Self {
        Self {
            public: Public::default(),
            choices: [NONE; 6],
            memory: Vec::new(),
        }
    }
}
pub type Resolved = (Record, Outcome, Report);
pub fn seconds(m: &Match) -> i64 {
    match m.step {
        MOVE => 12,
        SMASH => 18,
        SIGNAL..=15 => {
            if m.step % 2 == 0 {
                5
            } else {
                3
            }
        }
        _ => m.seconds(),
    }
}
impl Storm {
    pub fn view(&self, m: &Match) -> Vec<u8> {
        let mut v = m.view();
        self.public.serialize(&mut v).unwrap();
        v
    }
    pub fn intel(&self, m: &Match, i: usize) -> Vec<u8> {
        let mut v = m.intel(i);
        v.extend([m.step, self.choices[i]]);
        for row in &self.memory {
            row[i].serialize(&mut v).unwrap();
        }
        v
    }
    fn stage(&mut self, m: &mut Match, step: u8, required: u8) {
        m.step = step;
        m.ready = 0;
        m.required = required;
        self.choices = [NONE; 6];
    }
    pub fn start(&mut self, m: &mut Match) -> Result<()> {
        self.start_rules(m, false)
    }
    pub fn start_rules(&mut self, m: &mut Match, guardians: bool) -> Result<()> {
        let s = &m.state;
        let p = &mut self.public;
        let mut order = p.order;
        if guardians {
            // The six public entries are original landing coordinates in v4.
            if order == [NONE; 6] {
                order = s.pos;
            }
            m.log.decisions = [NONE; 6];
        } else if order[0] == NONE {
            let mut i = 0;
            for seat in seats(s.alive) {
                order[i] = seat as u8;
                i += 1;
            }
            order[..i].sort_unstable_by_key(|&j| s.pos[j as usize]);
        } else {
            order.rotate_left(1);
            order = ordered(&order, s.alive);
        }
        *p = Public {
            order,
            held: p.held & s.alive,
            escape: p.escape,
            ..Public::default()
        };
        if s.intact.count_ones() == 1 && !p.escape && !guardians {
            p.report.to = s.pos;
            p.pending.spent = s.intact;
            p.pending.red = s.intact;
            return self.duel(m, first(m.state.intact));
        }
        self.stage(m, MOVE, m.state.alive);
        Ok(())
    }
    pub fn legal(&self, m: &Match, i: usize) -> u32 {
        let s = &m.state;
        if i >= 6 || m.required & (1 << i) == 0 {
            return 0;
        }
        match m.step {
            MOVE => destinations(s.pos[i], s.stayed & (1 << i) != 0, s.intact),
            SMASH => {
                targets(self.public.report.to[i], s.intact)
                    | if s.credits[i] > 0 && self.public.held & (1 << i) == 0 {
                        1 << HOLD
                    } else {
                        0
                    }
            }
            SIGNAL..=15 => 3,
            _ => 0,
        }
    }
    pub fn respond(&mut self, m: &mut Match, i: usize, value: u8) -> Result<()> {
        check(i < 6 && m.required & (1 << i) != 0, Error::Seat)?;
        check(m.ready & (1 << i) == 0, Error::Locked)?;
        check(
            value <= HOLD && self.legal(m, i) & (1 << value) != 0,
            Error::Invalid,
        )?;
        self.choices[i] = value;
        m.ready |= 1 << i;
        Ok(())
    }
    pub fn predict(&mut self, m: &mut Match, i: usize, destination: u8, mark: u8) -> Result<()> {
        check(
            m.step == MOVE && (mark == NONE || (mark < 20 && m.state.intact & (1 << mark) != 0)),
            Error::Invalid,
        )?;
        self.respond(m, i, destination)?;
        m.log.decisions[i] = mark;
        Ok(())
    }
    fn fallback(&self, m: &Match, i: usize) -> Result<u8> {
        if m.step >= SIGNAL {
            return Ok(0);
        }
        let mask = self.legal(m, i) & GRID;
        if m.step == MOVE && mask & (1 << m.state.pos[i]) != 0 {
            return Ok(m.state.pos[i]);
        }
        check(mask != 0, Error::Invariant)?;
        let n = (i + m.state.turn as usize) % mask.count_ones() as usize;
        (0..20)
            .filter(|&t| mask & (1 << t) != 0)
            .nth(n)
            .ok_or(Error::Invariant)
    }
    fn duel(&mut self, m: &mut Match, t: u8) -> Result<()> {
        let p = &mut self.public;
        let live = m.state.alive & !p.pending.eliminated;
        check(live.count_ones() == 2, Error::Invariant)?;
        p.red = t;
        p.report
            .finalists
            .copy_from_slice(&ordered(&p.order, live)[..2]);
        self.stage(m, SIGNAL, live);
        Ok(())
    }
    #[inline(never)]
    pub fn advance(&mut self, m: &mut Match, b: &Board, timeout: bool) -> Result<Option<Resolved>> {
        self.advance_rules(m, b, timeout, false)
    }
    #[inline(never)]
    pub fn advance_rules(
        &mut self,
        m: &mut Match,
        b: &Board,
        timeout: bool,
        guardians: bool,
    ) -> Result<Option<Resolved>> {
        if m.state.phase != COLLAPSE {
            if let Some((log, o)) = m.advance(b, timeout)? {
                let mut report = Report::default();
                self.memory.push(log.spells);
                for (i, c) in log.spells.iter().enumerate() {
                    if c.kind == arcana::PROPHECY {
                        report.claims[i] = c.args[0] + if c.args[1] == 1 { 0 } else { 20 }
                    }
                }
                if m.state.phase == COLLAPSE {
                    self.start_rules(m, guardians)?
                }
                return Ok(Some((log, o, report)));
            }
            return Ok(None);
        }
        check(m.ready == m.required || timeout, Error::Incomplete)?;
        let missed = m.required & !m.ready;
        for i in seats(missed) {
            self.choices[i] = self.fallback(m, i)?
        }
        let p = &mut self.public;
        if m.step == MOVE {
            p.report.automatic[0] = missed;
            p.report.to = m.state.pos;
            for i in seats(m.state.alive) {
                p.report.to[i] = self.choices[i]
            }
            if m.state.intact.count_ones() != 1 {
                self.stage(m, SMASH, m.state.alive);
                return Ok(None);
            }
            p.pending.spent = m.state.intact;
        } else if m.step == SMASH {
            p.report.automatic[1] = missed;
            for i in seats(m.state.alive) {
                let t = self.choices[i];
                if t != HOLD {
                    p.pending.assigned[i] = t;
                    p.pending.spent |= 1 << t;
                    if b.green & (1 << t) != 0 {
                        p.pending.paid |= 1 << i;
                    }
                }
            }
        } else {
            return self.exchange(m, b, missed);
        }
        p.pending.red = p.pending.spent & b.red;
        p.pending.green = p.pending.spent & b.green;
        if guardians {
            // The guesses are sealed until all strikes are locked.
            p.report.claims = m.log.decisions;
        }
        if let Some(t) = waves(&m.state, p, guardians)? {
            self.duel(m, t)?;
            return Ok(None);
        }
        // If the last safe stone just broke, ignite the remaining red ONLY
        // after the ordinary waves. Its origin stays at its actual tile.
        if guardians {
            let remaining = m.state.intact & !p.pending.spent;
            if remaining.count_ones() == 1 && remaining & b.red != 0 {
                let prior = p.pending.red;
                p.pending.red = remaining;
                p.pending.spent |= remaining;
                waves(&m.state, p, true)?;
                p.pending.red |= prior;
            }
        }
        self.finish(m, b, guardians)
    }
    #[inline(never)]
    fn exchange(&mut self, m: &mut Match, b: &Board, missed: u8) -> Result<Option<Resolved>> {
        check((SIGNAL..=15).contains(&m.step), Error::Phase)?;
        let beat = ((m.step - SIGNAL) / 2) as usize;
        let p = &mut self.public;
        let seats = p.report.finalists;
        let choice = (0..6).fold(0u8, |v, i| v | ((self.choices[i] == 1) as u8) << i);
        let row = &mut p.report.beats[beat];
        if m.step % 2 == 0 {
            row[0] = choice;
            row[2] = missed;
            if missed == 0 {
                let mut required = 0;
                for (j, &seat) in seats.iter().enumerate() {
                    if p.feints[j] > 0 {
                        required |= 1 << seat;
                    }
                }
                if required != 0 {
                    self.stage(m, m.step + 1, required);
                    return Ok(None);
                }
            }
        } else {
            row[1] = choice;
            row[3] = missed;
            for (j, &seat) in seats.iter().enumerate() {
                p.feints[j] -= (choice >> seat) & 1;
            }
        }
        let winner = if row[2].count_ones() == 1 {
            ((row[2] >> seats[0]) & 1) as usize
        } else {
            (beat % 2) ^ (((row[0] ^ row[1]).count_ones() % 2) as usize)
        };
        p.score[winner] += 1;
        p.last = seats[winner];
        if p.score[winner] == 2 {
            p.report
                .hit(&mut p.pending, p.red, seats[1 - winner] as usize, DUEL);
            return self.finish(m, b, false);
        }
        self.stage(
            m,
            SIGNAL + 2 * (beat as u8 + 1),
            (1 << seats[0]) | (1 << seats[1]),
        );
        Ok(None)
    }
    #[inline(never)]
    fn finish(&mut self, m: &mut Match, b: &Board, guardians: bool) -> Result<Option<Resolved>> {
        let p = &mut self.public;
        let mut s = m.state.clone();
        let mut o = p.pending.clone();
        let mut log = Record::default();
        p.held = 0;
        s.stayed = 0;
        for i in seats(s.alive) {
            let t = p.report.to[i];
            if t == s.pos[i] {
                s.stayed |= 1 << i;
            }
            s.pos[i] = t;
            if s.intact.count_ones() > 1 && o.assigned[i] == NONE {
                s.credits[i] = s.credits[i].checked_sub(1).ok_or(Error::Credits)?;
                p.held |= 1 << i;
            }
            log.ranks[i] = Action::smash(t, o.assigned[i]);
        }
        log.automatic = p.report.automatic[0];
        log.extra[0] = p.report.automatic[1];
        // The two unused Landing decision arrays carry three four-byte exchanges.
        let beats = p.report.beats.as_flattened();
        log.decisions.copy_from_slice(&beats[..6]);
        log.replacements.copy_from_slice(&beats[6..]);
        let shared = guardians && p.report.waves.iter().any(|w| w[2] == SHARED);
        if guardians {
            log.decisions = m.log.decisions;
        }
        settle_result(&mut s, b, &mut o, shared)?;
        let mut audit = s.clone();
        for n in &mut audit.credits {
            check(*n <= arcana::CAP, Error::Invariant)?;
            *n = (*n).min(3)
        }
        audit.audit_result(b, shared)?;
        let report = p.report.clone();
        m.state = s;
        if m.state.phase == COLLAPSE {
            self.start_rules(m, guardians)?
        } else {
            self.public = Public {
                escape: p.escape,
                ..Public::default()
            };
            self.stage(m, DONE, m.state.alive);
        }
        Ok(Some((log, o, report)))
    }
}

// Compare distances anew after every hit. The last red can suspend this
// calculation only when exactly two players are left, so no waves are lost.
#[inline(never)]
fn waves(s: &State, p: &mut Public, guardians: bool) -> Result<Option<u8>> {
    let o = &mut p.pending;
    let r = &mut p.report;
    let mut red = o.red;
    let to = r.to;
    while red != 0 {
        let live = s.alive & !o.eliminated;
        let (dist, t) = (0..20)
            .filter(|t| red & (1 << t) != 0)
            .flat_map(|t| seats(live).map(move |i| (distance(to[i], t), t)))
            .min()
            .ok_or(Error::Invariant)?;
        let mut near = 0u8;
        let mut struck = 0u8;
        for i in seats(live) {
            if distance(r.to[i], t) == dist {
                near |= 1 << i;
                if o.assigned[i] == t {
                    struck |= 1 << i
                }
            }
        }
        let mut reason = DISTANCE;
        if near.count_ones() > 1 {
            o.tied |= 1 << t;
            if !guardians && s.intact.count_ones() == 1 {
                return Ok(Some(t));
            }
            if near != struck && struck != 0 {
                near &= !struck;
                reason = STRIKE;
            }
            if guardians && near.count_ones() > 1 {
                let mut wrong = 0u8;
                for i in seats(near) {
                    if r.claims[i] != t {
                        wrong |= 1 << i;
                    }
                }
                if wrong != 0 && wrong != near {
                    near = wrong;
                    reason = PREDICTION;
                }
            }
            if near.count_ones() > 1 {
                let far = seats(near)
                    .map(|i| distance(s.pos[i], t))
                    .max()
                    .ok_or(Error::Invariant)?;
                for i in seats(near) {
                    if distance(s.pos[i], t) != far {
                        near &= !(1 << i);
                    }
                }
                reason = DODGE;
            }
            if near.count_ones() > 1 {
                if guardians {
                    if live.count_ones() == 2 {
                        check(red.count_ones() == 1, Error::Invariant)?;
                        r.waves[o.eliminated.count_ones() as usize] = [t, NONE, SHARED];
                        return Ok(None);
                    }
                    let loser = seats(near)
                        .min_by_key(|&i| (distance(p.order[i], t), p.order[i]))
                        .ok_or(Error::Invariant)?;
                    near = 1 << loser;
                    reason = LANDING;
                } else if live.count_ones() == 2 {
                    return Ok(Some(t));
                }
                if !guardians {
                    reason = ORDER;
                }
            }
        }
        let victim = if guardians {
            near.trailing_zeros() as u8
        } else {
            ordered(&p.order, near)[0]
        };
        check(victim < 6, Error::Invariant)?;
        r.hit(o, t, victim as usize, reason);
        red &= !(1 << t);
    }
    Ok(None)
}
