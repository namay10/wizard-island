//! Wallet-free practice against five bots. This build has no access to live matches.
use game_engine::*;
use std::cell::RefCell;
struct Practice {
    board: Board,
    state: State,
    pending: Pending,
    bytes: [u8; 256],
    random: u32,
}
impl Practice {
    fn new() -> Self {
        Self {
            board: Board::new([1; 32]),
            state: State::default(),
            pending: Pending::default(),
            bytes: [0; 256],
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
            let bid = self.sample(1 + self.state.credits[i] as usize) as u8;
            for t in 0..20 {
                if self.state.intact & (1 << t) != 0 {
                    choices.push(Action::landing(self.state.intact, bid, &[t])?)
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
        Ok(choices[self.sample(choices.len())])
    }
    fn run(&mut self, op: u8) -> Result<()> {
        match op {
            0 => {
                let seed = self.bytes[..32].try_into().unwrap();
                *self = Self::new();
                self.board = Board::new(seed);
                self.random = u32::from_le_bytes(seed[..4].try_into().unwrap());
            }
            1 => {
                self.pending
                    .scan(&self.state, &self.board, 0, self.bytes[0])?;
            }
            2 | 3 => {
                if op == 2 && self.state.alive & 1 != 0 {
                    let a = borsh::from_slice::<Action>(&self.bytes[..21])
                        .map_err(|_| Error::Invalid)?;
                    self.pending.submit(&self.state, 0, a)?;
                }
                for i in 1..6 {
                    if self.state.alive & (1 << i) != 0 {
                        let a = self.bot(i)?;
                        self.pending.submit(&self.state, i, a)?;
                    }
                }
                let (next, record) =
                    resolve(&self.state, &self.board, &self.pending, true, &DemoTie)?;
                self.state = next;
                self.pending = Pending {
                    scans: self.pending.scans,
                    ..Default::default()
                };
                self.bytes[115..153].copy_from_slice(&borsh::to_vec(&record.outcome).unwrap());
            }
            _ => return Err(Error::Invalid),
        }
        self.bytes[32..108].copy_from_slice(&borsh::to_vec(&self.state).unwrap());
        self.bytes[108..115].copy_from_slice(&borsh::to_vec(&self.pending.scans[0]).unwrap());
        if self.state.phase == DONE {
            self.bytes[153..157].copy_from_slice(&self.board.red.to_le_bytes());
            self.bytes[157..161].copy_from_slice(&self.board.green.to_le_bytes());
        }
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
    GAME.with(|g| g.borrow_mut().run(op).is_err() as u8)
}
