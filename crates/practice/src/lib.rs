//! Wallet-free practice against five bots. This build has no access to live matches.
mod arcade;
mod duels;
use duels::*;
use game_engine::*;
use std::cell::RefCell;

const SPELL_COST: u8 = 2;
const CREDIT_CAP: u8 = 5;

#[derive(Clone)]
struct Practice {
    board: Board,
    state: State,
    pending: Pending,
    landing: Landing,
    hands: [u8; 6],
    credits: [u8; 6],
    storm: collapse::Storm,
    bytes: [u8; 704],
    random: u32,
}
impl Practice {
    fn new() -> Self {
        Self {
            board: Board::new([1; 32]),
            state: State::default(),
            pending: Pending::default(),
            landing: Landing::default(),
            hands: [FULL_HAND; 6],
            credits: [arcana::STARTING_CREDITS; 6],
            storm: collapse::Storm::default(),
            bytes: [0; 704],
            random: 1,
        }
    }
    fn sample(&mut self, n: usize) -> usize {
        self.random = self.random.wrapping_mul(1664525).wrapping_add(1013904223);
        ((self.random >> 8) as usize) % n
    }
    fn bot(&mut self, i: usize) -> Result<Action> {
        let mut choices = vec![];
        if self.state.phase == LAND {
            for t in 0..20 {
                if self.state.intact & (1 << t) != 0 {
                    choices.push(Action::landing(self.state.intact, 0, &[t])?)
                }
            }
        } else {
            for d in 0..20 {
                if legal_move(self.state.pos[i], d, self.state.stayed & (1 << i) != 0) {
                    for t in 0..20 {
                        if can_smash(d, t, self.state.intact) {
                            choices.push(Action::smash(d, t))
                        }
                    }
                }
            }
        }
        if choices.is_empty() {
            return Err(Error::Invariant);
        }
        let mut action = choices[self.sample(choices.len())];
        if self.state.phase == LAND {
            action.tiles[1..choices.len()].sort_by_cached_key(|&t| {
                hash(&[
                    b"practice/backup",
                    &self.board.seed,
                    &[self.state.turn, i as u8, t],
                ])
            });
        }
        Ok(action)
    }
    fn begin(&mut self, automatic: bool) -> Result<()> {
        self.landing = Landing::default();
        let mut retreat = 0;
        for i in 0..6 {
            if self.state.alive & (1 << i) == 0 {
                continue;
            }
            let a = if i != 0 {
                if self.state.phase == LAND && self.sample(4) == 0 {
                    retreat |= 1 << i;
                }
                self.bot(i)?
            } else if automatic {
                self.state.automatic(i)?
            } else {
                borsh::from_slice::<Action>(&self.bytes[..21]).map_err(|_| Error::Invalid)?
            };
            if a.bid != 0 {
                return Err(Error::Invalid);
            }
            self.pending.submit(&self.state, i, a)?;
        }
        if self.state.phase == LAND {
            self.landing = Landing::start(
                self.board.seed,
                self.state.turn,
                self.state.intact,
                self.state.alive,
                self.pending.actions,
                retreat,
                self.hands[0],
            )?;
            while automatic && self.landing.prompt.stage != 0 {
                self.landing.answer(NONE, self.hands[0])?;
            }
        }
        Ok(())
    }
    fn settle(&mut self) -> Result<()> {
        // The shared v1 resolver sees unique zero-bid landings. Its original
        // state format and three-credit audit remain unchanged for Devnet.
        if self.state.phase == LAND {
            let assignments = self.landing.finish(&mut self.hands)?;
            for (i, &t) in assignments.iter().enumerate() {
                if t != NONE {
                    self.pending.actions[i] = Action::landing(self.state.intact, 0, &[t])?;
                }
            }
        }
        let (next, record) = resolve(&self.state, &self.board, &self.pending, false, &DemoTie)?;
        for i in 0..6 {
            // Only Hold can debit the shared resolver's capped balance.
            let spent = self.state.credits[i] - next.credits[i];
            let income = u8::from(next.alive & (1 << i) != 0);
            self.credits[i] = (self.credits[i] - spent + income).min(CREDIT_CAP);
        }
        self.state = next;
        self.pending = Pending {
            scans: self.pending.scans,
            ..Default::default()
        };
        self.bytes[115..153].copy_from_slice(&borsh::to_vec(&record.outcome).unwrap());
        Ok(())
    }
    fn run(&mut self, op: u8) -> Result<()> {
        let stage = self.landing.prompt.stage;
        match op {
            0 => {
                let seed = self.bytes[..32].try_into().unwrap();
                *self = Self::new();
                self.board = Board::new(seed);
                self.random = u32::from_le_bytes(seed[..4].try_into().unwrap());
            }
            1 if stage == 0 => {
                if self.credits[0] < SPELL_COST {
                    return Err(Error::Credits);
                }
                self.pending
                    .scan(&self.state, &self.board, 0, self.bytes[0])?;
                self.credits[0] -= SPELL_COST;
            }
            2 | 3 if stage == 0 => self.begin(op == 3)?,
            DECIDE | REPLACE | DRAW if stage == op => {
                self.landing.answer(self.bytes[0], self.hands[0])?
            }
            _ => return Err(Error::Phase),
        }
        let p = self.landing.prompt;
        if op >= 2 && p.stage == 0 {
            self.settle()?;
        }
        self.state.credits = self.credits.map(|c| c.min(3));
        let mut view = self.state.clone();
        view.credits = self.credits;
        self.bytes[32..108].copy_from_slice(&borsh::to_vec(&view).unwrap());
        self.bytes[108..115].copy_from_slice(&borsh::to_vec(&self.pending.scans[0]).unwrap());
        if self.state.phase == DONE {
            self.bytes[153..157].copy_from_slice(&self.board.red.to_le_bytes());
            self.bytes[157..161].copy_from_slice(&self.board.green.to_le_bytes());
        }
        // Only public prompt information crosses the bridge before resolution.
        self.bytes[161..164].copy_from_slice(&[p.stage, p.tile, p.seats]);
        self.bytes[164..168].copy_from_slice(&p.legal.to_le_bytes());
        self.bytes[168] = p.default;
        self.bytes[169..175].copy_from_slice(&self.hands);
        if p.stage == 0 {
            self.bytes[175..181].copy_from_slice(&self.landing.primary);
            self.bytes[181..187].copy_from_slice(&self.landing.claim);
            self.bytes[187..193].copy_from_slice(&self.landing.swords);
            self.bytes[193..199].copy_from_slice(&self.landing.sudden);
        }
        self.bytes[199] = SPELL_COST;
        self.bytes[200] = CREDIT_CAP;
        Ok(())
    }
}
thread_local! {static GAME:RefCell<Practice>=RefCell::new(Practice::new());}
#[no_mangle]
pub extern "C" fn buffer() -> *mut u8 {
    GAME.with(|g| g.borrow_mut().bytes.as_mut_ptr())
}
#[no_mangle]
pub extern "C" fn play(op: u8) -> u8 {
    GAME.with(|g| {
        let mut current = g.borrow_mut();
        let mut next = current.clone();
        if next.run(op).is_err() {
            return 1;
        }
        *current = next;
        0
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn successful_scan_charges_once_and_duels_ignore_empty_balance() {
        let mut g = Practice::new();
        g.bytes[..32].fill(17);
        g.run(0).unwrap();
        g.credits[0] = SPELL_COST;
        g.bytes[0] = 19;
        assert!(g.run(1).is_err());
        assert_eq!(g.credits[0], SPELL_COST);
        g.bytes[0] = 0;
        g.run(1).unwrap();
        assert_eq!(g.credits[0], 0);
        assert!(g.run(1).is_err());
        let action = Action::landing(g.state.intact, 0, &[17]).unwrap();
        g.bytes[..21].copy_from_slice(&borsh::to_vec(&action).unwrap());
        g.run(2).unwrap();
        g.bytes[0] = 1;
        g.run(DECIDE).unwrap();
        g.bytes[0] = 5;
        g.run(DRAW).unwrap();
        assert_eq!(g.credits[0], 1);
        assert_eq!(g.state.pos[0], 17);
        assert_eq!(g.hands[0], 15);
    }

    #[test]
    fn collapse_charges_hold_before_survival_income_even_above_the_v1_cap() {
        let mut g = Practice::new();
        g.bytes[..32].fill(48);
        g.run(0).unwrap();
        let landing = Action::landing(g.state.intact, 0, &[12]).unwrap();
        g.bytes[..21].copy_from_slice(&borsh::to_vec(&landing).unwrap());
        g.run(2).unwrap();
        for _ in 0..3 {
            g.run(3).unwrap();
        }
        assert_eq!(g.state.phase, COLLAPSE);
        assert_eq!(g.credits[0], CREDIT_CAP);
        let hand = g.hands;
        // B1 is a spent tile with no legal smash in this deal.
        g.bytes[..21].copy_from_slice(&borsh::to_vec(&Action::smash(1, NONE)).unwrap());
        let mut scanned = g.clone();
        scanned.bytes[0] = 0;
        scanned.run(1).unwrap();
        assert_eq!(scanned.credits[0], CREDIT_CAP - SPELL_COST);
        scanned.bytes[..21].copy_from_slice(&g.bytes[..21]);
        g.run(2).unwrap();
        scanned.run(2).unwrap();
        let income = u8::from(g.state.alive & 1 != 0);
        assert_eq!(g.credits[0], CREDIT_CAP - 1 + income);
        assert_eq!(scanned.credits[0], CREDIT_CAP - SPELL_COST - 1 + income);
        assert_eq!(g.hands, hand);
        assert_eq!(g.state.alive, scanned.state.alive);
    }
}
