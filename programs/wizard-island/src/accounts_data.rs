use super::*;
#[account]
pub struct GameConfig {
    pub version: u8,
    pub validator: Pubkey,
    pub stake: u64,
    pub demo_ties: bool,
}
#[account]
pub struct Vault {
    pub creator: Pubkey,
    pub nonce: u64,
    pub version: u8,
    pub stage: u8,
    pub deadline: i64,
    pub count: u8,
    pub players: [Pubkey; 6],
    pub commitments: [[u8; 32]; 6],
    pub vrf: [u8; 32],
    pub liability: u64,
    pub due: [u64; 6],
    pub claimed: u8,
}
#[account]
pub struct Arena {
    pub vault: Pubkey,
    pub version: u8,
    pub players: [Pubkey; 6],
    pub commitments: [[u8; 32]; 6],
    pub vrf: [u8; 32],
    pub deadline: i64,
    pub phase: u8,
    pub turn: u8,
    pub opened: u8,
    pub received: u8,
    pub locked: u8,
    pub board_hash: [u8; 32],
    pub state: Vec<u8>,
    pub outcomes: Vec<u8>,
    pub disclosure: Vec<u8>,
}
#[account]
#[derive(Default)]
pub struct SecretBoard {
    pub secrets: [[u8; 32]; 6],
    pub layout: Vec<u8>,
    pub pending: Vec<u8>,
    pub history: Vec<u8>,
}
#[account]
#[derive(Default)]
pub struct Pocket {
    pub radar: Vec<u8>,
    pub turn: u8,
    pub action: Vec<u8>,
    pub session: Pubkey,
    pub expires: i64,
}
#[derive(Accounts)]
pub struct InitConfig<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(init,payer=payer,space=64,seeds=[b"config"],bump)]
    pub config: Account<'info, GameConfig>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
#[instruction(nonce:u64)]
pub struct CreateMatch<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(seeds=[b"config"],bump,constraint=config.version==CONFIG_VERSION && config.stake==STAKE && config.validator==TEE && config.demo_ties==DEMO_TIES)]
    pub config: Account<'info, GameConfig>,
    #[account(init,payer=payer,space=576,seeds=[b"vault",payer.key().as_ref(),&nonce.to_le_bytes()],bump)]
    pub vault: Account<'info, Vault>,
    #[account(init,payer=payer,space=ARENA_SPACE,seeds=[b"arena",vault.key().as_ref()],bump)]
    pub arena: Account<'info, Arena>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct Base<'info> {
    pub payer: Signer<'info>,
    #[account(mut,seeds=[b"vault",vault.creator.as_ref(),&vault.nonce.to_le_bytes()],bump)]
    pub vault: Account<'info, Vault>,
}
#[derive(Accounts)]
pub struct Join<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut,seeds=[b"vault",vault.creator.as_ref(),&vault.nonce.to_le_bytes()],bump)]
    pub vault: Account<'info, Vault>,
    pub system_program: Program<'info, System>,
}
#[vrf_callback]
#[derive(Accounts)]
pub struct Fulfill<'info> {
    #[account(mut,seeds=[b"vault",vault.creator.as_ref(),&vault.nonce.to_le_bytes()],bump)]
    pub vault: Account<'info, Vault>,
}
#[delegate]
#[derive(Accounts)]
pub struct DelegateMatch<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut,seeds=[b"vault",vault.creator.as_ref(),&vault.nonce.to_le_bytes()],bump)]
    pub vault: Account<'info, Vault>,
    /// CHECK: Canonical PDA and owner checked before delegation. Discriminator checked on load.
    #[account(mut, del, seeds=[b"arena",vault.key().as_ref()],bump,owner=ID)]
    pub arena: UncheckedAccount<'info>,
    /// CHECK: Fixed private validator.
    #[account(address=TEE)]
    pub validator: UncheckedAccount<'info>,
}
#[derive(Accounts)]
#[instruction(index:u8)]
pub struct OpenPrivate<'info> {
    pub payer: Signer<'info>,
    #[account(mut,seeds=[b"arena",arena.vault.as_ref()],bump)]
    pub arena: Account<'info, Arena>,
    /// CHECK: Created and permissioned atomically on the rollup.
    #[account(mut,seeds=[b"private",arena.key().as_ref(),&[index]],bump)]
    pub slot: UncheckedAccount<'info>,
    /// CHECK: Canonical permission for the slot. Validated again by CPI.
    #[account(mut,seeds=[b"permission:",slot.key().as_ref()],bump,seeds::program=PERMISSION_PROGRAM_ID)]
    pub permission: UncheckedAccount<'info>,
    /// CHECK: Pinned MagicBlock permission program.
    #[account(address=PERMISSION_PROGRAM_ID)]
    pub permission_program: UncheckedAccount<'info>,
    /// CHECK: Pinned rent vault.
    #[account(mut,address=EPHEMERAL_VAULT_ID)]
    pub ephemeral_vault: UncheckedAccount<'info>,
    /// CHECK: Pinned rollup runtime.
    #[account(address=MAGIC_PROGRAM_ID)]
    pub magic_program: UncheckedAccount<'info>,
}
#[derive(Accounts)]
pub struct Play<'info> {
    pub payer: Signer<'info>,
    #[account(mut,seeds=[b"arena",arena.vault.as_ref()],bump)]
    pub arena: Account<'info, Arena>,
    #[account(mut,seeds=[b"private",arena.key().as_ref(),&[BOARD]],bump)]
    pub board: Account<'info, SecretBoard>,
}
#[derive(Accounts)]
#[instruction(seat:u8)]
pub struct PrivateAction<'info> {
    pub payer: Signer<'info>,
    #[account(mut,seeds=[b"arena",arena.vault.as_ref()],bump)]
    pub arena: Account<'info, Arena>,
    #[account(mut,seeds=[b"private",arena.key().as_ref(),&[BOARD]],bump)]
    pub board: Account<'info, SecretBoard>,
    #[account(mut,seeds=[b"private",arena.key().as_ref(),&[seat]],bump)]
    pub pocket: Account<'info, Pocket>,
}
#[derive(Accounts)]
pub struct AbortSetup<'info> {
    pub payer: Signer<'info>,
    #[account(mut,seeds=[b"arena",arena.vault.as_ref()],bump)]
    pub arena: Account<'info, Arena>,
}
#[commit]
#[derive(Accounts)]
pub struct CommitResult<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut,seeds=[b"arena",arena.vault.as_ref()],bump)]
    pub arena: Account<'info, Arena>,
}
#[derive(Accounts)]
pub struct Reconcile<'info> {
    pub payer: Signer<'info>,
    #[account(mut,seeds=[b"vault",vault.creator.as_ref(),&vault.nonce.to_le_bytes()],bump)]
    pub vault: Account<'info, Vault>,
    // Anchor ownership check fails while Arena is delegated.
    #[account(seeds=[b"arena",vault.key().as_ref()],bump,has_one=vault)]
    pub arena: Account<'info, Arena>,
}
#[derive(Accounts)]
pub struct Claim<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut,seeds=[b"vault",vault.creator.as_ref(),&vault.nonce.to_le_bytes()],bump)]
    pub vault: Account<'info, Vault>,
}

#[derive(Accounts)]
pub struct AdvanceV2<'info> {
    pub payer: Signer<'info>,
    #[account(mut,seeds=[b"arena",arena.vault.as_ref()],bump)]
    pub arena: Account<'info, Arena>,
    #[account(mut,seeds=[b"private",arena.key().as_ref(),&[BOARD]],bump)]
    pub board: Account<'info, SecretBoard>,
    // Each private PDA is checked against its precise seat by advance before return.
    #[account(mut)]
    pub p0: Box<Account<'info, Pocket>>,
    #[account(mut)]
    pub p1: Box<Account<'info, Pocket>>,
    #[account(mut)]
    pub p2: Box<Account<'info, Pocket>>,
    #[account(mut)]
    pub p3: Box<Account<'info, Pocket>>,
    #[account(mut)]
    pub p4: Box<Account<'info, Pocket>>,
    #[account(mut)]
    pub p5: Box<Account<'info, Pocket>>,
}
