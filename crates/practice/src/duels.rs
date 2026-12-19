//! Wallet-free Landing. Every choice is made without access to credits or tile colours.
use game_engine::{hash, Action, Error, Hash, Result, NONE};

pub const DECIDE: u8 = 4;
pub const REPLACE: u8 = 5;
pub const DRAW: u8 = 6;
pub const FULL_HAND: u8 = 0b11111;

#[derive(Clone, Copy, Default)]
pub struct Prompt {
    pub stage: u8,
    pub tile: u8,
    pub seats: u8,
    pub legal: u32,
    pub default: u8,
}

#[derive(Clone)]
pub struct Landing {
    pub primary: [u8; 6],
    pub claim: [u8; 6],
    pub swords: [u8; 6],
    pub sudden: [u8; 6],
    pub prompt: Prompt,
    retreat: u8,
    ranks: [Action; 6],
    intact: u32,
    turn: u8,
    seed: Hash,
}
impl Default for Landing {
    fn default() -> Self {
        Self {
            primary: [NONE; 6],
            claim: [NONE; 6],
            swords: [NONE; 6],
            sudden: [0; 6],
            prompt: Prompt::default(),
            retreat: 0,
            ranks: [Action::default(); 6],
            intact: 0,
            turn: 0,
            seed: [0; 32],
        }
    }
}

fn group(tiles: &[u8; 6], t: u8) -> u8 {
    (0..6)
        .filter(|&i| tiles[i] == t)
        .fold(0, |mask, i| mask | (1 << i))
}
fn contains(mask: u32, tile: u8) -> bool {
    tile < 20 && mask & (1 << tile) != 0
}
// Zero represents the reusable wooden sword. NONE means no sword was played.
fn available(hand: u8) -> impl Iterator<Item = u8> {
    (0..=5).filter(move |&p| {
        if p == 0 {
            hand == 0
        } else {
            hand & (1 << (p - 1)) != 0
        }
    })
}
impl Landing {
    pub fn start(
        seed: Hash,
        turn: u8,
        intact: u32,
        alive: u8,
        ranks: [Action; 6],
        bots_retreat: u8,
        hand: u8,
    ) -> Result<Self> {
        let mut l = Self {
            seed,
            turn,
            intact,
            ranks,
            ..Self::default()
        };
        for (i, rank) in ranks.iter().enumerate() {
            if alive & (1 << i) != 0 {
                l.primary[i] = rank.tiles[0];
            }
        }
        l.claim = l.primary;
        for i in 0..6 {
            let tile = l.primary[i];
            if tile == NONE {
                continue;
            }
            let seats = group(&l.primary, tile);
            if seats.count_ones() > 1 {
                if i == 0 {
                    l.prompt = Prompt {
                        stage: DECIDE,
                        tile,
                        seats,
                        ..Prompt::default()
                    };
                } else if bots_retreat & (1 << i) != 0 {
                    l.retreat |= 1 << i;
                }
            }
        }
        if l.prompt.stage == 0 {
            l.replace(hand)?;
        }
        Ok(l)
    }
    fn priority(&self, domain: &[u8], i: usize) -> Hash {
        hash(&[domain, &self.seed, &[self.turn, i as u8]])
    }
    fn best(&self, i: usize, free: u32) -> Result<u8> {
        self.ranks[i]
            .tiles
            .iter()
            .copied()
            .find(|&t| contains(free, t))
            .ok_or(Error::Invariant)
    }
    fn replace(&mut self, hand: u8) -> Result<()> {
        // Reserve every uncontested or defended tile before anyone re-picks.
        // Simultaneous retreats can collide once. That clash is mandatory.
        let mut free = self.intact;
        for i in 0..6 {
            if self.retreat & (1 << i) == 0 && self.primary[i] != NONE {
                free &= !(1 << self.primary[i]);
            }
        }
        for i in 0..6 {
            if self.retreat & (1 << i) == 0 {
                continue;
            }
            let tile = self.primary[i];
            let legal = free & !(1 << tile);
            self.claim[i] = self.best(i, legal)?;
            if i == 0 {
                self.prompt = Prompt {
                    stage: REPLACE,
                    tile,
                    seats: group(&self.primary, tile) & !self.retreat,
                    legal,
                    default: self.claim[i],
                };
            }
        }
        if self.prompt.stage == 0 {
            self.arm(hand);
        }
        Ok(())
    }
    fn arm(&mut self, hand: u8) {
        let tile = self.claim[0];
        let seats = group(&self.claim, tile);
        if tile != NONE && seats.count_ones() > 1 {
            self.prompt = Prompt {
                stage: DRAW,
                tile,
                seats,
                default: available(hand).next().unwrap(),
                ..Prompt::default()
            };
        }
    }
    pub fn answer(&mut self, value: u8, hand: u8) -> Result<()> {
        let prompt = std::mem::take(&mut self.prompt);
        let choice = if value == NONE { prompt.default } else { value };
        match prompt.stage {
            DECIDE if choice <= 1 => {
                if choice == 0 {
                    self.retreat |= 1;
                }
                self.replace(hand)?;
            }
            REPLACE if contains(prompt.legal, choice) => {
                self.claim[0] = choice;
                self.arm(hand);
            }
            DRAW if available(hand).any(|p| p == choice) => self.swords[0] = choice,
            _ => return Err(Error::Invalid),
        }
        Ok(())
    }
    pub fn finish(&mut self, hands: &mut [u8; 6]) -> Result<[u8; 6]> {
        if self.prompt.stage != 0 {
            return Err(Error::Incomplete);
        }
        let mut assigned = [NONE; 6];
        let mut free = self.intact;
        let mut displaced = vec![];
        for tile in 0..20 {
            let mut players: Vec<_> = (0..6).filter(|&i| self.claim[i] == tile).collect();
            if players.is_empty() {
                continue;
            }
            free &= !(1 << tile);
            let mut winner = players[0];
            if players.len() > 1 {
                for &i in &players {
                    if i != 0 {
                        // A bot commits from its own hand independent of other choices.
                        self.swords[i] = available(hands[i])
                            .min_by_key(|&p| self.priority(b"practice/blade", 6 * i + p as usize))
                            .ok_or(Error::Invariant)?;
                    }
                    let p = self.swords[i];
                    if !available(hands[i]).any(|v| v == p) {
                        return Err(Error::Used);
                    }
                    if p != 0 {
                        hands[i] &= !(1 << (p - 1));
                    }
                }
                let power = |i: usize| self.swords[i].max(1);
                let high = players.iter().map(|&i| power(i)).max().unwrap();
                let mut tied: Vec<_> = players
                    .iter()
                    .copied()
                    .filter(|&i| power(i) == high)
                    .collect();
                if tied.len() > 1 {
                    // Shuffle the tied seats, then deal unique temporary strengths.
                    tied.sort_by_key(|&i| self.priority(b"practice/sudden", i));
                    for (rank, &i) in tied.iter().enumerate() {
                        self.sudden[i] = rank as u8 + 1;
                    }
                }
                winner = *tied.last().unwrap();
                players.retain(|&i| i != winner);
                displaced.extend(players);
            }
            assigned[winner] = tile;
        }
        // All winners are protected before allocating ranked fallbacks, even
        // if several independent duels finish in the same turn.
        displaced.sort_by_key(|&i| self.priority(b"practice/fallback", i));
        for i in displaced {
            let t = self.best(i, free & !(1 << self.primary[i]))?;
            assigned[i] = t;
            free &= !(1 << t);
        }
        Ok(assigned)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn clash(tiles: [u8; 6], retreat: u8) -> Landing {
        let mask = (1 << 20) - 1;
        let ranks = tiles.map(|t| Action::landing(mask, 0, &[t, 10, 11]).unwrap());
        Landing::start([4; 32], 1, mask, 63, ranks, retreat, FULL_HAND).unwrap()
    }

    #[test]
    fn simultaneous_retreat_protects_other_wizards_and_forces_second_clash() {
        let mut l = clash([1, 1, 2, 3, 4, 5], 2);
        let mut hands = [FULL_HAND; 6];
        assert_eq!(l.prompt.stage, DECIDE);
        l.answer(NONE, hands[0]).unwrap();
        assert_eq!(l.prompt.stage, REPLACE);
        assert_eq!(l.prompt.seats, 0);
        assert_eq!(l.prompt.legal & 0b111110, 0);
        assert_eq!(l.prompt.default, 10);
        l.answer(NONE, hands[0]).unwrap();
        assert_eq!(l.prompt.stage, DRAW);
        l.answer(NONE, hands[0]).unwrap();
        let a = l.finish(&mut hands).unwrap();
        assert_eq!(&a[2..], &[2, 3, 4, 5]);
        assert!(a[..2].contains(&10) && a[..2].contains(&11));
        assert_eq!(hands[0], FULL_HAND - 1);
    }

    #[test]
    fn lone_defender_never_spends_a_card() {
        let mut l = clash([0, 0, 2, 3, 4, 5], 2);
        let mut hands = [FULL_HAND; 6];
        l.answer(1, hands[0]).unwrap();
        assert_eq!(l.finish(&mut hands).unwrap(), [0, 10, 2, 3, 4, 5]);
        assert_eq!(hands, [FULL_HAND; 6]);
        assert_eq!(l.swords, [NONE; 6]);
    }

    #[test]
    fn excalibur_beats_dagger_and_other_duels_resolve_in_parallel() {
        let mut l = clash([0, 0, 0, 3, 3, 5], 0);
        let mut hands = [16, 1, 4, 8, 2, 31];
        l.answer(1, hands[0]).unwrap();
        assert_eq!(l.prompt.seats, 7);
        l.answer(5, hands[0]).unwrap();
        let a = l.finish(&mut hands).unwrap();
        assert_eq!([a[0], a[3], a[5]], [0, 3, 5]);
        assert_eq!(hands, [0, 0, 0, 0, 0, 31]);
        assert_eq!(l.sudden, [0; 6]);
        assert_eq!(a.iter().collect::<std::collections::HashSet<_>>().len(), 6);
    }

    #[test]
    fn only_top_ties_draw_and_empty_hands_can_always_play() {
        for mut hands in [[0; 6], [16, 16, 16, 16, 8, 4]] {
            let mut l = clash([3; 6], 0);
            l.answer(1, hands[0]).unwrap();
            l.answer(NONE, hands[0]).unwrap();
            let a = l.finish(&mut hands).unwrap();
            let winner = a.iter().position(|&t| t == 3).unwrap();
            let high = if l.swords[0] == 0 { 6 } else { 4 };
            assert_eq!(l.sudden[winner], high);
            l.sudden.sort();
            assert_eq!(
                l.sudden,
                if high == 6 {
                    [1, 2, 3, 4, 5, 6]
                } else {
                    [0, 0, 1, 2, 3, 4]
                }
            );
            assert_eq!(hands, [0; 6]);
        }
    }
}
