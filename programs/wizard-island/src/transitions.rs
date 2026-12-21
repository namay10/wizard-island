use super::*;
pub fn now() -> Result<i64> {
    Ok(Clock::get()?.unix_timestamp)
}
pub fn after(t: i64) -> Result<i64> {
    now()?.checked_add(t).ok_or(error!(Fault::Time))
}
pub fn rules<T>(r: engine::Result<T>) -> Result<T> {
    r.map_err(|_| error!(Fault::Action))
}
pub fn encode<T: borsh::BorshSerialize>(v: &T) -> Result<Vec<u8>> {
    borsh::to_vec(v).map_err(|_| error!(Fault::Data))
}
pub fn decode<T: borsh::BorshDeserialize>(data: &[u8]) -> Result<T> {
    borsh::from_slice(data).map_err(|_| error!(Fault::Data))
}
pub fn deposit<'info>(
    payer: &Signer<'info>,
    to: &AccountInfo<'info>,
    sys: &Program<'info, System>,
    n: u64,
) -> Result<()> {
    transfer(
        CpiContext::new(
            sys.key(),
            Transfer {
                from: payer.to_account_info(),
                to: to.clone(),
            },
        ),
        n,
    )
}
pub fn pay(a: &mut Claim, stage: u8) -> Result<()> {
    let v = &mut a.vault;
    require!(v.stage == stage, Fault::Phase);
    let i = v.players[..v.count as usize]
        .iter()
        .position(|p| *p == a.payer.key())
        .ok_or(Fault::Seat)?;
    require!(v.claimed & (1 << i) == 0, Fault::Claimed);
    let n = v.due[i];
    v.claimed |= 1 << i;
    v.liability = v.liability.checked_sub(n).ok_or(Fault::Funds)?;
    v.sub_lamports(n)?;
    a.payer.add_lamports(n)?;
    emit!(Withdrawal {
        vault: v.key(),
        seat: i as u8,
        lamports: n
    });
    Ok(())
}
impl Arena {
    pub fn seat(&self, key: Pubkey) -> Result<usize> {
        self.players
            .iter()
            .position(|p| *p == key)
            .ok_or(error!(Fault::Seat))
    }
}
impl PrivateAction<'_> {
    pub fn window(&self, seat: u8, turn: u8) -> Result<(State, Pending, usize)> {
        let g = &self.arena;
        let i = seat as usize;
        let signer = self.payer.key();
        require!(
            i < 6
                && (g.players[i] == signer
                    || (self.pocket.session != Pubkey::default()
                        && self.pocket.session == signer
                        && now()? < self.pocket.expires)),
            Fault::Seat
        );
        require!(
            g.version == 1
                && matches!(g.phase, LAND | COLLAPSE)
                && turn == g.turn
                && now()? < g.deadline,
            Fault::Phase
        );
        Ok((decode(&g.state)?, decode(&self.board.pending)?, i))
    }
    pub fn lock(&mut self, seat: u8, turn: u8, phase: u8, action: Action) -> Result<()> {
        require!(self.arena.phase == phase, Fault::Phase);
        let (s, mut p, i) = self.window(seat, turn)?;
        rules(p.submit(&s, i, action))?;
        self.pocket.turn = turn;
        self.pocket.action = encode(&action)?;
        self.arena.locked = p.locked;
        self.board.pending = encode(&p)?;
        Ok(())
    }
}
pub fn resolve(a: &mut Play, turn: u8, timeout: bool) -> Result<()> {
    let g = &mut a.arena;
    require!(
        g.version == 1 && matches!(g.phase, LAND | COLLAPSE) && turn == g.turn,
        Fault::Phase
    );
    require!(!timeout || now()? >= g.deadline, Fault::Time);
    let mut p: Pending = decode(&a.board.pending)?;
    let (s, record) = rules(engine::resolve(
        &decode(&g.state)?,
        &decode(&a.board.layout)?,
        &p,
        timeout,
        &engine::DemoTie,
    ))?;
    let out = encode(&record.outcome)?;
    g.outcomes.extend_from_slice(&out);
    record.serialize(&mut a.board.history)?;
    p.actions = Default::default();
    p.locked = 0;
    a.board.pending = encode(&p)?;
    g.phase = s.phase;
    g.turn = s.turn;
    g.locked = 0;
    g.deadline = after(30)?;
    g.state = encode(&s)?;
    emit!(Resolved {
        vault: g.vault,
        turn,
        next: s.phase,
        credits: s.credits,
        outcome: out
    });
    Ok(())
}
#[event]
pub struct Lifecycle {
    pub vault: Pubkey,
    pub stage: u8,
    pub count: u8,
    pub liability: u64,
}
pub fn event(v: &Account<Vault>) {
    emit!(Lifecycle {
        vault: v.key(),
        stage: v.stage,
        count: v.count,
        liability: v.liability
    })
}
#[event]
pub struct Withdrawal {
    pub vault: Pubkey,
    pub seat: u8,
    pub lamports: u64,
}
#[event]
pub struct BoardReady {
    pub vault: Pubkey,
    pub commitment: [u8; 32],
}
#[event]
pub struct Resolved {
    pub vault: Pubkey,
    pub turn: u8,
    pub next: u8,
    pub credits: [u8; 6],
    pub outcome: Vec<u8>,
}
#[error_code]
pub enum Fault {
    #[msg("Wrong phase, stale turn or closed window")]
    Phase,
    #[msg("Invalid seat or signer")]
    Seat,
    #[msg("Invalid commitment")]
    Commitment,
    #[msg("Invalid account binding")]
    Identity,
    #[msg("Escrow invariant failed")]
    Funds,
    #[msg("Already claimed")]
    Claimed,
    #[msg("Invalid gameplay action")]
    Action,
    #[msg("Invalid clock or early timeout")]
    Time,
    #[msg("Malformed record")]
    Data,
}
