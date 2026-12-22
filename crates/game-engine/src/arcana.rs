//! Ruleset 2. Only View and the requesting seat's intel may leave the private
//! arena before finish_match. The turn log contains all inputs for independent replay.
use super::*;
pub const DECIDE: u8 = 4;
pub const REPLACE: u8 = 5;
pub const DRAW: u8 = 6;
pub const EXTRA: u8 = 7;
pub const RADAR: u8 = 0;
pub const MEMORY: u8 = 1;
pub const WHISPER: u8 = 2;
pub const SACRIFICE: u8 = 3;
pub const FORBID: u8 = 4;
pub const FLOWER: u8 = 5;
pub const PROPHECY: u8 = 6;
pub const TIME: u8 = 7;
pub const STARTING_CREDITS: u8 = 2;
pub const COST: u8 = 2;
pub const CAP: u8 = 5;
pub const FULL: u8 = 31;
pub const RECORD: usize = 220;
pub const VIEW: usize = 125;

#[derive(Write, Read, Debug, Clone, Copy, PartialEq, Eq)]
pub struct Cast {
    pub kind: u8,
    pub args: [u8; 3],
    pub result: [u8; 3],
}
impl Default for Cast {
    fn default() -> Self {
        Self {
            kind: NONE,
            args: [NONE; 3],
            result: [NONE; 3],
        }
    }
}
#[derive(Write, Read, Debug, Clone, Copy, PartialEq, Eq)]
pub struct Clash {
    pub primary: [u8; 6],
    pub claim: [u8; 6],
    pub swords: [u8; 6],
    pub sudden: [u8; 6],
}
impl Default for Clash {
    fn default() -> Self {
        Self {
            primary: [NONE; 6],
            claim: [NONE; 6],
            swords: [NONE; 6],
            sudden: [0; 6],
        }
    }
}
#[derive(Write, Read, Debug, Clone, PartialEq, Eq)]
pub struct Record {
    pub ranks: [Action; 6],
    pub spells: [Cast; 6],
    pub extra: [u8; 6],
    pub decisions: [u8; 6],
    pub replacements: [u8; 6],
    pub blades: [u8; 6],
    pub automatic: u8,
    pub offer: [u8; 3],
    pub clash: Clash,
}
impl Default for Record {
    fn default() -> Self {
        Self {
            ranks: [Action::default(); 6],
            spells: [Cast::default(); 6],
            extra: [NONE; 6],
            decisions: [NONE; 6],
            replacements: [NONE; 6],
            blades: [NONE; 6],
            automatic: 0,
            offer: [NONE; 3],
            clash: Clash::default(),
        }
    }
}
#[derive(Write, Read, Debug, Clone, PartialEq, Eq)]
pub struct Match {
    pub state: State,
    pub hands: [u8; 6],
    pub step: u8,
    pub required: u8,
    pub ready: u8,
    pub log: Record,
    pub retreat: u8,
    previous: [u8; MAX_TURNS as usize],
    pub bloom: [u8; 6],
    known: [[u8; 20]; 6],
}
pub fn bit(t: u8) -> u32 {
    if t < 20 {
        1u32 << t
    } else {
        0
    }
}
pub fn neighbors(t: u8) -> u32 {
    if t >= 20 {
        return 0;
    }
    let b = bit(t);
    ((b << 5) | (b >> 5) | if t % 5 > 0 { b >> 1 } else { 0 } | if t % 5 < 4 { b << 1 } else { 0 })
        & GRID
}
fn zone(t: u8) -> u32 {
    if t < 15 && t % 5 < 4 {
        99 << t
    } else {
        0
    }
}
fn colour(b: &Board, t: u8) -> u8 {
    if b.red & bit(t) != 0 {
        1
    } else if b.green & bit(t) != 0 {
        2
    } else {
        0
    }
}
fn choose(b: &Board, turn: u8, domain: &[u8], i: u8, n: u32) -> u32 {
    // Rejection sample from the committed seed. Spell decisions have separate domains.
    let mut counter = 0u32;
    loop {
        let h = hash(&[domain, &b.seed, &[turn, i], &counter.to_le_bytes()]);
        let x = u32::from_le_bytes(h[..4].try_into().unwrap());
        if x >= n.wrapping_neg() % n {
            return x % n;
        }
        counter += 1;
    }
}
fn nth(set: u32, n: u32) -> u8 {
    (0..20)
        .filter(|&t| bit(t) & set != 0)
        .nth(n as usize)
        .unwrap_or(NONE)
}
fn offer(m: &Match, b: &Board) -> [u8; 3] {
    let st = &m.state;
    if st.phase != LAND {
        return [NONE; 3];
    }
    let remaining = st.intact;
    let used = m.previous.iter().fold(0u8, |a, x| a | x);
    let mut eligible = 255u8 & !(used & 0b10001001);
    if !(0..20).any(|t| remaining & bit(t) == 0 && (neighbors(t) & remaining).count_ones() >= 2) {
        eligible &= !(1 << MEMORY)
    }
    // Only count spent (public) colours. No intact tile influences eligibility.
    let spent = GRID & !remaining;
    if (spent & b.green).count_ones() == 4 {
        eligible &= !(1 << FLOWER)
    }
    if (spent & !(b.green | b.red)).count_ones() == 11 {
        eligible &= !(1 << WHISPER)
    }
    if remaining.count_ones() < 3 {
        eligible &= !(1 << SACRIFICE)
    }
    if remaining.count_ones() < st.alive.count_ones() + 2 {
        eligible &= !(1 << FORBID)
    }
    if st.alive.count_ones() < 4 {
        eligible &= !(1 << TIME)
    }
    let last = if st.turn > 1 {
        m.previous[st.turn as usize - 2]
    } else {
        0
    };
    let mut best = 0u8;
    let mut sets = [0u8; 56];
    let mut len = 0;
    for x in 0..6 {
        for y in x + 1..7 {
            for z in y + 1..8 {
                let mask = (1u8 << x) | (1 << y) | (1 << z);
                if mask & eligible != mask {
                    continue;
                }
                let families = ((mask | (mask >> 1)) & 0x55).count_ones() as u8;
                let overlap = (last & mask).count_ones().max(1) as u8;
                let score = if mask & 0x30 == 0x30 { 0 } else { 64 }
                    + families * 12
                    + (3 - overlap) * 2
                    + u8::from(!m.previous.contains(&mask));
                if score > best {
                    best = score;
                    len = 0;
                }
                if score == best {
                    sets[len] = mask;
                    len += 1
                }
            }
        }
    }
    if len == 0 {
        return [NONE; 3];
    }
    let pick = sets[choose(b, st.turn, b"v2/deal", 0, len as u32) as usize] as u32;
    [nth(pick, 0), nth(pick, 1), nth(pick, 2)]
}
pub fn weakest(hand: u8) -> u8 {
    if hand == 0 {
        0
    } else {
        1 + hand.trailing_zeros() as u8
    }
}
fn in_hand(hand: u8, value: u8) -> bool {
    (value == 0 && hand == 0) || ((1..=5).contains(&value) && hand & (1 << (value - 1)) != 0)
}
pub fn group(tiles: &[u8; 6], t: u8) -> u8 {
    if t == NONE {
        return 0;
    }
    (0..6).fold(0, |a, i| if tiles[i] == t { a | 1 << i } else { a })
}
fn collisions(tiles: &[u8; 6]) -> u8 {
    tiles
        .iter()
        .map(|&t| group(tiles, t))
        .filter(|g| g.count_ones() > 1)
        .fold(0, |a, g| a | g)
}
impl Match {
    pub fn new(b: &Board) -> Self {
        let mut m = Self {
            state: State {
                credits: [STARTING_CREDITS; 6],
                ..State::default()
            },
            hands: [FULL; 6],
            step: LAND,
            required: ALL,
            ready: 0,
            log: Record::default(),
            retreat: 0,
            previous: [0; MAX_TURNS as usize],
            bloom: [NONE; 6],
            known: [[NONE; 20]; 6],
        };
        m.log.offer = offer(&m, b);
        m
    }
    pub fn seconds(&self) -> i64 {
        match self.step {
            DECIDE => 3,
            REPLACE | DRAW => 5,
            EXTRA => 10,
            _ => 30,
        }
    }
    fn wants(&self, i: usize) -> Result<()> {
        self.state.eligible(i)?;
        check(
            self.required & (1 << i) != 0 && self.ready & (1 << i) == 0,
            Error::Locked,
        )
    }
    pub fn cost(&self, i: usize) -> u8 {
        if self.log.spells[i].kind == NONE
            || (self.log.spells[i].kind == TIME && self.log.spells[i].result[0] == 0)
        {
            0
        } else {
            COST
        }
    }
    pub fn banned(&self, i: usize) -> u32 {
        let c = self.log.spells[i];
        if c.kind == FORBID {
            bit(c.args[0]) | bit(c.args[1])
        } else {
            0
        }
    }
    pub fn cast(&mut self, b: &Board, i: usize, kind: u8, args: [u8; 3]) -> Result<Cast> {
        self.wants(i)?;
        check(
            self.step == LAND && kind < 8 && self.log.offer.contains(&kind),
            Error::Phase,
        )?;
        check(self.cost(i) == 0, Error::Used)?;
        check(self.state.credits[i] >= COST, Error::Credits)?;
        let intact = self.state.intact;
        let [a, d, f] = args;
        let live = |t| bit(t) & intact != 0;
        let mut result = [NONE; 3];
        match kind {
            RADAR | FLOWER => {
                check(
                    zone(a) & intact != 0 && d == NONE && f == NONE,
                    Error::Invalid,
                )?;
                if kind == RADAR {
                    result[0] = u8::from(zone(a) & intact & b.red != 0)
                }
            }
            MEMORY => {
                let adj = neighbors(a) & intact;
                check(
                    a < 20 && !live(a) && adj.count_ones() >= 2 && d == NONE && f == NONE,
                    Error::Invalid,
                )?;
                let col = colour(b, a);
                let set = match col {
                    1 => b.red,
                    2 => b.green,
                    _ => !(b.red | b.green),
                };
                result = [col, (adj & set).count_ones() as u8, adj.count_ones() as u8]
            }
            WHISPER => {
                check(live(a) && d == NONE && f == NONE, Error::Invalid)?;
                result[0] = u8::from(colour(b, a) == 0);
                let old = &mut self.known[i][a as usize];
                if *old > 2 {
                    *old = if result[0] == 1 {
                        0
                    } else if *old == 3 {
                        2
                    } else {
                        4
                    }
                }
            }
            SACRIFICE => {
                let options = bit(a) | bit(d) | bit(f);
                check((options & intact).count_ones() == 3, Error::Invalid)?;
                let red = options & b.red;
                let set = if red == 0 { options } else { red };
                result[0] = nth(
                    set,
                    choose(b, self.state.turn, b"v2/owl", i as u8, set.count_ones()),
                )
            }
            FORBID => {
                check(live(a) && live(d) && a != d && f == NONE, Error::Invalid)?;
                for (j, t) in [a, d].into_iter().enumerate() {
                    result[j] = colour(b, t);
                    self.known[i][t as usize] = result[j]
                }
            }
            PROPHECY => {
                // The declaration is committed separately, after learning the private answer.
                check(live(a) && d == NONE && f == NONE, Error::Invalid)?;
                result[0] = u8::from(colour(b, a) != 1);
                let old = &mut self.known[i][a as usize];
                if *old > 2 {
                    *old = if result[0] == 0 {
                        1
                    } else if *old == 4 {
                        2
                    } else {
                        3
                    }
                }
            }
            TIME => check(args == [NONE; 3], Error::Invalid)?,
            _ => return Err(Error::Invalid),
        }
        let spell = Cast { kind, args, result };
        self.log.spells[i] = spell;
        Ok(spell)
    }
    pub fn declare(&mut self, i: usize, value: u8) -> Result<()> {
        self.wants(i)?;
        let c = &mut self.log.spells[i];
        check(
            self.step == LAND && c.kind == PROPHECY && c.args[1] == NONE && value <= 1,
            Error::Invalid,
        )?;
        c.args[1] = value;
        Ok(())
    }
    pub fn submit(&mut self, i: usize, a: Action) -> Result<()> {
        self.wants(i)?;
        check(
            matches!(self.step, LAND | COLLAPSE) && a.bid == 0,
            Error::Phase,
        )?;
        self.state.validate(i, &a)?;
        let c = self.log.spells[i];
        check(c.kind != PROPHECY || c.args[1] <= 1, Error::Incomplete)?;
        check(self.banned(i) & bit(a.tiles[0]) == 0, Error::Invalid)?;
        self.log.ranks[i] = a;
        self.ready |= 1 << i;
        Ok(())
    }
    pub fn legal(&self, i: usize) -> u32 {
        let mut mask = self.state.intact & !self.banned(i);
        if self.step == REPLACE {
            for j in 0..6 {
                if self.retreat & (1 << j) == 0 {
                    mask &= !bit(self.log.clash.primary[j])
                }
            }
            mask &= !bit(self.log.clash.primary[i])
        }
        mask
    }
    fn best(&self, i: usize, mask: u32) -> Result<u8> {
        self.log.ranks[i]
            .tiles
            .iter()
            .copied()
            .find(|&t| bit(t) & mask & !self.banned(i) != 0)
            .ok_or(Error::Invariant)
    }
    pub fn default_choice(&self, i: usize) -> Result<u8> {
        check(i < 6, Error::Seat)?;
        match self.step {
            EXTRA => Ok(self.log.ranks[i].tiles[0]),
            DECIDE => Ok(0),
            REPLACE => self.best(i, self.legal(i)),
            DRAW => Ok(weakest(self.hands[i])),
            _ => Err(Error::Phase),
        }
    }
    pub fn respond(&mut self, i: usize, choice: u8) -> Result<()> {
        self.wants(i)?;
        match self.step {
            EXTRA | REPLACE => {
                check(bit(choice) & self.legal(i) != 0, Error::Invalid)?;
                if self.step == EXTRA {
                    self.log.extra[i] = choice
                } else {
                    self.log.replacements[i] = choice
                }
            }
            DECIDE => {
                check(choice <= 1, Error::Invalid)?;
                self.log.decisions[i] = choice
            }
            DRAW => {
                check(in_hand(self.hands[i], choice), Error::Used)?;
                self.log.blades[i] = choice
            }
            _ => return Err(Error::Phase),
        }
        self.ready |= 1 << i;
        Ok(())
    }
    // Do not publish the private power, its target, or its result in a view.
    pub fn view(&self) -> Vec<u8> {
        let mut v = Vec::with_capacity(220);
        self.state.serialize(&mut v).unwrap();
        v.extend([self.step, self.required, self.ready]);
        v.extend(self.log.offer);
        v.extend(self.hands);
        for spell in self.log.spells {
            if spell.kind == SACRIFICE || (spell.kind == PROPHECY && spell.args[1] <= 1) {
                v.push(spell.kind);
                v.extend(spell.args)
            } else {
                v.extend([NONE; 4])
            }
        }
        v.extend(self.log.clash.primary);
        v.extend(self.log.clash.claim);
        v.push(self.retreat);
        v
    }
    pub fn intel(&self, i: usize) -> Vec<u8> {
        let mut a = Vec::with_capacity(112);
        self.log.spells[i].serialize(&mut a).unwrap();
        a.push(self.bloom[i]);
        for j in 0..6 {
            a.push(
                if self.step == EXTRA
                    && self.required & (1 << i) != 0
                    && self.required & (1 << j) == 0
                    && self.state.alive & (1 << j) != 0
                {
                    self.log.ranks[j].tiles[0]
                } else {
                    NONE
                },
            )
        }
        a.extend(self.known[i]);
        a.extend(self.log.ranks[i].tiles);
        a
    }
    fn stage(&mut self, step: u8, required: u8) -> bool {
        self.step = step;
        self.required = required;
        self.ready = 0;
        required != 0
    }
    // Returns None when another simultaneous choice is required.
    pub fn advance(&mut self, b: &Board, timeout: bool) -> Result<Option<(Record, Outcome)>> {
        check(self.state.phase != DONE, Error::Phase)?;
        check(self.required == self.ready || timeout, Error::Incomplete)?;
        let alive = self.state.alive;
        if self.step <= 2 {
            self.log.automatic = self.required & !self.ready;
            for i in 0..6 {
                if self.log.automatic & (1 << i) != 0 {
                    let c = &mut self.log.spells[i];
                    if c.kind == PROPHECY && c.args[1] == NONE {
                        c.args[1] = 0
                    }
                    let a = if self.step == LAND {
                        Action::landing(self.state.intact, 0, &[nth(self.legal(i), 0)])?
                    } else {
                        self.state.automatic(i)?
                    };
                    self.submit(i, a)?;
                }
            }
            if self.step == COLLAPSE {
                return self.finish(b);
            }
            let borrowers = (0..6)
                .filter(|&i| self.log.spells[i].kind == TIME)
                .fold(0, |m, i| m | 1 << i);
            if borrowers == alive {
                for c in &mut self.log.spells {
                    if c.kind == TIME {
                        c.result[0] = 0
                    }
                }
            } else if self.stage(EXTRA, borrowers) {
                return Ok(None);
            }
            self.stage(EXTRA, 0);
        }
        if self.step == EXTRA {
            for i in 0..6 {
                if alive & (1 << i) != 0 {
                    let t = self.log.extra[i];
                    let x = if t == NONE {
                        self.log.ranks[i].tiles[0]
                    } else {
                        t
                    };
                    self.log.clash.primary[i] = x;
                    self.log.clash.claim[i] = x
                }
            }
            if self.stage(DECIDE, collisions(&self.log.clash.primary)) {
                return Ok(None);
            }
        }
        if self.step == DECIDE {
            self.retreat = 0;
            for i in 0..6 {
                if self.required & (1 << i) != 0 && self.log.decisions[i] != 1 {
                    self.retreat |= 1 << i
                }
            }
            if self.stage(REPLACE, self.retreat) {
                return Ok(None);
            }
        }
        if self.step == REPLACE {
            for i in 0..6 {
                if self.required & (1 << i) != 0 {
                    let t = self.log.replacements[i];
                    self.log.clash.claim[i] = if t == NONE {
                        self.default_choice(i)?
                    } else {
                        t
                    }
                }
            }
            if self.stage(DRAW, collisions(&self.log.clash.claim)) {
                return Ok(None);
            }
        }
        self.finish(b)
    }
    #[inline(never)]
    fn finish(&mut self, b: &Board) -> Result<Option<(Record, Outcome)>> {
        let mut pending = Pending {
            locked: self.state.alive,
            actions: self.log.ranks,
            ..Default::default()
        };
        if self.state.phase == LAND {
            let mut free = self.state.intact;
            let mut displaced = 0u8;
            let priority =
                |domain: &[u8], i: usize| hash(&[domain, &b.seed, &[self.state.turn, i as u8]]);
            for t in 0..20 {
                let players = group(&self.log.clash.claim, t);
                if players == 0 {
                    continue;
                }
                let mut winner = players.trailing_zeros() as usize;
                if players.count_ones() > 1 {
                    let mut high = 0;
                    for i in 0..6 {
                        if players & (1 << i) != 0 {
                            let raw = self.log.blades[i];
                            let p = if raw == NONE {
                                weakest(self.hands[i])
                            } else {
                                raw
                            };
                            self.log.clash.swords[i] = p;
                            if p != 0 {
                                self.hands[i] &= !(1 << (p - 1))
                            }
                            high = high.max(p.max(1))
                        }
                    }
                    let mut tied: Vec<usize> = (0..6)
                        .filter(|&i| {
                            players & (1 << i) != 0 && self.log.clash.swords[i].max(1) == high
                        })
                        .collect();
                    if tied.len() > 1 {
                        tied.sort_unstable_by_key(|&i| priority(b"practice/sudden", i));
                        for (k, &i) in tied.iter().enumerate() {
                            self.log.clash.sudden[i] = k as u8 + 1
                        }
                    }
                    winner = *tied.last().ok_or(Error::Invariant)?;
                    displaced |= players & !(1 << winner);
                }
                free &= !bit(t);
                pending.actions[winner] = Action::landing(self.state.intact, 0, &[t])?;
            }
            let mut losers: Vec<usize> = (0..6).filter(|&i| displaced & (1 << i) != 0).collect();
            losers.sort_unstable_by_key(|&i| priority(b"practice/fallback", i));
            for i in losers {
                let allowed = free & !bit(self.log.clash.primary[i]) & !self.banned(i);
                let t = self.best(i, if allowed != 0 { allowed } else { free })?;
                pending.actions[i] = Action::landing(self.state.intact, 0, &[t])?;
                free &= !bit(t)
            }
        }
        let mut low = self.state.clone();
        for v in &mut low.credits {
            *v = (*v).min(3)
        }
        let (mut next, record) = resolve(&low, b, &pending, false, &DemoTie)?;
        self.bloom = [NONE; 6];
        for i in 0..6 {
            let debit = self.cost(i);
            let c = &mut self.log.spells[i];
            let hold = low.credits[i] - next.credits[i];
            next.credits[i] = (self.state.credits[i] - debit - hold
                + u8::from(next.alive & (1 << i) != 0))
            .min(CAP);
            if c.kind == FLOWER && next.phase != DONE && next.alive & (1 << i) != 0 {
                let remaining = zone(c.args[0]) & b.green & next.intact;
                let t = if remaining == 0 {
                    20
                } else {
                    nth(
                        remaining,
                        choose(
                            b,
                            self.state.turn,
                            b"v2/bloom",
                            i as u8,
                            remaining.count_ones(),
                        ),
                    )
                };
                if t < 20 {
                    self.known[i][t as usize] = 2
                }
                self.bloom[i] = t;
                c.result[0] = t
            }
        }
        if self.state.phase == LAND {
            self.previous[self.state.turn as usize - 1] =
                self.log.offer.iter().fold(0, |m, &i| m | (1 << i));
        }
        self.state = next;
        self.stage(self.state.phase, self.state.alive);
        self.retreat = 0;
        let evidence = std::mem::take(&mut self.log);
        self.log.offer = offer(self, b);
        Ok(Some((evidence, record.outcome)))
    }
}
