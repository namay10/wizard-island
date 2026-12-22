#![allow(unexpected_cfgs)]
use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer};
use engine::{Action, Board, Pending, State, ALL, COLLAPSE, DONE, LAND, STAKE};
use ephemeral_rollups_sdk::{
    access_control::{
        instructions::CreateEphemeralPermissionCpi,
        structs::{EphemeralMembersArgs, Member},
    },
    anchor::{commit, delegate, ephemeral, vrf, vrf_callback},
    consts::{EPHEMERAL_VAULT_ID, MAGIC_PROGRAM_ID, PERMISSION_PROGRAM_ID},
    cpi::DelegateConfig,
    ephem::MagicIntentBundleBuilder,
    ephemeral_accounts::EphemeralAccount,
    vrf::{
        self,
        instructions::{create_request_scoped_randomness_ix, RequestRandomnessParams},
        types::SerializableAccountMeta,
    },
};
use game_engine as engine;
#[cfg(all(feature = "devnet-v3", feature = "devnet-v4"))]
compile_error!("Select a single Devnet deployment");
#[cfg(feature = "devnet-v4")]
declare_id!("73Qwxu78Hef56gR6yoFfzrBUyu8rWviFQBQcu3e2g8un");
#[cfg(not(any(feature = "devnet-v3", feature = "devnet-v4")))]
declare_id!("22MbfTzAfm39JFeTzwWiCCC2dH9Dg59dFeu9hePVcQnL");
#[cfg(feature = "devnet-v3")]
declare_id!("A3k2aBuhVmJTxRY5euwoCWFLFMErRNdfdbWa313AqBzG");
const TEE: Pubkey = pubkey!("MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo");
const CONFIG_VERSION: u8 = if cfg!(feature = "devnet-v4") {
    4
} else {
    engine::RULES
};
const DEMO_TIES: bool = !cfg!(feature = "devnet-v4");
const LOBBY: u8 = 0;
const LOCKED: u8 = 1;
const REQUESTED: u8 = 2;
const READY: u8 = 3;
const DELEGATED: u8 = 4;
const REFUNDS: u8 = 5;
const CLAIMS: u8 = 6;
const CLOSED: u8 = 7;
const SETUP: u8 = 0;
const COMMITTED: u8 = 4;
const ABORTED: u8 = 5;
const BOARD: u8 = 6;
const ARENA_SPACE: usize = 8704;
const SECRET_SPACE: u32 = 5632;
const POCKET_SPACE: u32 = 192;

#[ephemeral]
#[program]
pub mod wizard_island {
    use super::*;
    pub fn initialize_config(ctx: Context<InitConfig>) -> Result<()> {
        ctx.accounts.config.set_inner(GameConfig {
            version: CONFIG_VERSION,
            validator: TEE,
            stake: STAKE,
            demo_ties: DEMO_TIES,
        });
        Ok(())
    }
    pub fn create_match(ctx: Context<CreateMatch>, nonce: u64) -> Result<()> {
        let a = ctx.accounts;
        let v = &mut a.vault;
        v.creator = a.payer.key();
        v.nonce = nonce;
        // Only the explicit create_v4 instruction may initialize this release.
        #[cfg(feature = "devnet-v4")]
        require!(v.version == 4, Fault::Phase);
        if !matches!(v.version, 2..=4) {
            v.version = a.config.version;
        }
        // A trial vault must always be replayable under the v3 program ID.
        #[cfg(feature = "devnet-v3")]
        require!(v.version == 3, Fault::Phase);
        v.deadline = after(300)?;
        a.arena.vault = v.key();
        a.arena.version = v.version;
        // Sponsor ephemeral PDAs separately from the stakes.
        deposit(
            &a.payer,
            &a.arena.to_account_info(),
            &a.system_program,
            400_000,
        )?;
        event(v);
        Ok(())
    }
    pub fn create_v2(ctx: Context<CreateMatch>, nonce: u64) -> Result<()> {
        ctx.accounts.vault.version = 2;
        create_match(ctx, nonce)
    }
    pub fn create_v3(ctx: Context<CreateMatch>, nonce: u64) -> Result<()> {
        ctx.accounts.vault.version = 3;
        create_match(ctx, nonce)
    }
    pub fn create_v4(ctx: Context<CreateMatch>, nonce: u64) -> Result<()> {
        ctx.accounts.vault.version = 4;
        create_match(ctx, nonce)
    }
    pub fn play_v2(
        ctx: Context<PrivateAction>,
        seat: u8,
        turn: u8,
        step: u8,
        op: u8,
        args: [u8; 20],
    ) -> Result<()> {
        v2::act(ctx.accounts, seat, turn, step, op, args)
    }
    pub fn advance_v2(ctx: Context<AdvanceV2>, turn: u8, step: u8) -> Result<()> {
        v2::advance(ctx.accounts, turn, step)
    }
    pub fn join_match(ctx: Context<Join>, commitment: [u8; 32]) -> Result<()> {
        let a = ctx.accounts;
        let v = &mut a.vault;
        require!(
            v.stage == LOBBY && now()? < v.deadline && v.count < 6,
            Fault::Phase
        );
        require!(
            !v.players.contains(&a.payer.key()) && commitment != [0; 32],
            Fault::Seat
        );
        deposit(&a.payer, &v.to_account_info(), &a.system_program, STAKE)?;
        let i = v.count as usize;
        v.players[i] = a.payer.key();
        v.commitments[i] = commitment;
        v.count += 1;
        v.liability = v.liability.checked_add(STAKE).ok_or(Fault::Funds)?;
        event(v);
        Ok(())
    }
    pub fn lock_roster(ctx: Context<Base>) -> Result<()> {
        let v = &mut ctx.accounts.vault;
        require!(v.stage == LOBBY && v.count == 6, Fault::Phase);
        v.stage = LOCKED;
        v.deadline = after(120)?;
        event(v);
        Ok(())
    }
    pub fn request_randomness(ctx: Context<Request>) -> Result<()> {
        let v = &mut ctx.accounts.vault;
        require!(v.stage == LOCKED && now()? < v.deadline, Fault::Phase);
        v.stage = REQUESTED;
        let ix = create_request_scoped_randomness_ix(RequestRandomnessParams {
            payer: ctx.accounts.payer.key(),
            oracle_queue: ctx.accounts.oracle_queue.key(),
            callback_program_id: ID,
            callback_discriminator: instruction::FulfillRandomness::DISCRIMINATOR.to_vec(),
            caller_seed: v.key().to_bytes(),
            accounts_metas: Some(vec![SerializableAccountMeta {
                pubkey: v.key(),
                is_signer: false,
                is_writable: true,
            }]),
            callback_args: None,
            ..Default::default()
        });
        event(v);
        ctx.accounts
            .invoke_signed_vrf(&ctx.accounts.payer.to_account_info(), &ix)?;
        Ok(())
    }
    pub fn fulfill_randomness(ctx: Context<Fulfill>, randomness: [u8; 32]) -> Result<()> {
        let v = &mut ctx.accounts.vault;
        require!(v.stage == REQUESTED && now()? < v.deadline, Fault::Phase);
        v.vrf = randomness;
        v.stage = READY;
        v.deadline = after(120)?;
        event(v);
        Ok(())
    }
    pub fn delegate_match(ctx: Context<DelegateMatch>) -> Result<()> {
        let v = &mut ctx.accounts.vault;
        require!(v.stage == READY && now()? < v.deadline, Fault::Phase);
        let k = v.key();
        let mut a = Arena::try_deserialize(&mut &ctx.accounts.arena.try_borrow_data()?[..])?;
        require_keys_eq!(k, a.vault, Fault::Identity);
        a.players = v.players;
        a.commitments = v.commitments;
        a.vrf = v.vrf;
        a.deadline = v.deadline;
        a.try_serialize(&mut &mut ctx.accounts.arena.try_borrow_mut_data()?[..])?;
        v.stage = DELEGATED;
        event(v);
        ctx.accounts.delegate_arena(
            &ctx.accounts.payer,
            &[b"arena", k.as_ref()],
            DelegateConfig {
                validator: Some(TEE),
                commit_frequency_ms: u32::MAX,
                ..Default::default()
            },
        )?;
        Ok(())
    }
    pub fn open_private(ctx: Context<OpenPrivate>, index: u8) -> Result<()> {
        let a = ctx.accounts;
        let g = &mut a.arena;
        require!(
            index <= BOARD
                && g.phase == SETUP
                && now()? < g.deadline
                && g.opened & (1 << index) == 0,
            Fault::Phase
        );
        let key = g.key();
        let sponsor: &[&[u8]] = &[b"arena", g.vault.as_ref(), &[ctx.bumps.arena]];
        let slot: &[&[u8]] = &[b"private", key.as_ref(), &[index], &[ctx.bumps.slot]];
        let signs: &[&[&[u8]]] = &[sponsor, slot];
        let is_board = index == BOARD;
        EphemeralAccount::new(
            &g.to_account_info(),
            &a.slot.to_account_info(),
            &a.ephemeral_vault.to_account_info(),
        )
        .with_signer_seeds(signs)
        .create(if is_board { SECRET_SPACE } else { POCKET_SPACE })?;
        // The PDA is the sole authority. No wallet can read the board or change membership.
        let mut members = vec![Member {
            flags: 1,
            pubkey: a.slot.key(),
        }];
        if !is_board {
            members.push(Member {
                flags: 0,
                pubkey: g.players[index as usize],
            })
        }
        CreateEphemeralPermissionCpi {
            payer: g.to_account_info(),
            permissioned_account: a.slot.to_account_info(),
            permission: a.permission.to_account_info(),
            vault: a.ephemeral_vault.to_account_info(),
            magic_program: a.magic_program.to_account_info(),
            permission_program: a.permission_program.to_account_info(),
            args: EphemeralMembersArgs {
                is_private: true,
                members,
            },
        }
        .invoke_signed(signs)?;
        if is_board {
            SecretBoard::default().try_serialize(&mut &mut a.slot.try_borrow_mut_data()?[..])?
        } else {
            Pocket::default().try_serialize(&mut &mut a.slot.try_borrow_mut_data()?[..])?
        }
        g.opened |= 1 << index;
        Ok(())
    }
    pub fn submit_secret(ctx: Context<Play>, secret: [u8; 32]) -> Result<()> {
        let a = ctx.accounts;
        let g = &mut a.arena;
        require!(
            g.opened == 127 && g.phase == SETUP && now()? < g.deadline,
            Fault::Phase
        );
        let i = g.seat(a.payer.key())?;
        require!(
            g.received & (1 << i) == 0
                && engine::commitment(&g.vault.to_bytes(), &a.payer.key().to_bytes(), &secret)
                    == g.commitments[i],
            Fault::Commitment
        );
        a.board.secrets[i] = secret;
        g.received |= 1 << i;
        Ok(())
    }
    pub fn initialize_board(ctx: Context<Play>) -> Result<()> {
        let a = ctx.accounts;
        let g = &mut a.arena;
        require!(
            g.phase == SETUP && g.received == ALL && now()? < g.deadline,
            Fault::Phase
        );
        let b = Board::new(engine::derive(
            &g.vault.to_bytes(),
            &g.vrf,
            &a.board.secrets,
        ));
        g.board_hash = b.commitment();
        a.board.layout = encode(&b)?;
        a.board.pending = encode(&Pending::default())?;
        g.state = encode(&State::default())?;
        g.phase = LAND;
        g.turn = 1;
        g.deadline = after(30)?;
        if matches!(g.version, 2..=4) {
            v2::start(a, &b)?;
        }
        emit!(BoardReady {
            vault: a.arena.vault,
            commitment: a.arena.board_hash
        });
        Ok(())
    }
    // A wallet can rotate or revoke its match-scoped signer. The signer can
    // only scan and submit actions, never set another key or withdraw SOL.
    pub fn authorize_session(ctx: Context<PrivateAction>, seat: u8, session: Pubkey) -> Result<()> {
        let a = ctx.accounts;
        let g = &a.arena;
        require!(
            g.seat(a.payer.key())? == seat as usize && g.opened == 127,
            Fault::Seat
        );
        require!(
            matches!(g.phase, SETUP | LAND | COLLAPSE) && now()? < g.deadline,
            Fault::Phase
        );
        if g.phase != SETUP {
            rules(decode::<State>(&g.state[..76])?.eligible(seat as usize))?;
        }
        require!(
            session == Pubkey::default() || !g.players.contains(&session),
            Fault::Seat
        );
        a.pocket.session = session;
        a.pocket.expires = if session == Pubkey::default() {
            0
        } else {
            after(660)?
        };
        Ok(())
    }
    pub fn scan(ctx: Context<PrivateAction>, seat: u8, turn: u8, origin: u8) -> Result<()> {
        let a = ctx.accounts;
        let (s, mut p, i) = a.window(seat, turn)?;
        let scan = rules(p.scan(&s, &decode(&a.board.layout)?, i, origin))?;
        a.pocket.radar = encode(&scan)?;
        a.board.pending = encode(&p)?;
        Ok(())
    }
    pub fn submit_landing(
        ctx: Context<PrivateAction>,
        seat: u8,
        turn: u8,
        tiles: [u8; 20],
        bid: u8,
    ) -> Result<()> {
        ctx.accounts.lock(seat, turn, LAND, Action { tiles, bid })
    }
    pub fn submit_collapse(
        ctx: Context<PrivateAction>,
        seat: u8,
        turn: u8,
        dest: u8,
        target: u8,
    ) -> Result<()> {
        ctx.accounts
            .lock(seat, turn, COLLAPSE, Action::smash(dest, target))
    }
    pub fn resolve_turn(ctx: Context<Play>, turn: u8) -> Result<()> {
        resolve(ctx.accounts, turn, false)
    }
    pub fn resolve_timeout(ctx: Context<Play>, turn: u8) -> Result<()> {
        resolve(ctx.accounts, turn, true)
    }
    pub fn finish_match(ctx: Context<Play>) -> Result<()> {
        let a = ctx.accounts;
        let g = &mut a.arena;
        require!(g.phase == DONE, Fault::Phase);

        g.disclosure = encode(&a.board.secrets)?;
        g.disclosure.extend_from_slice(&a.board.layout);
        if g.version == 1 {
            let p: Pending = decode(&a.board.pending)?;
            g.disclosure.extend_from_slice(&encode(&p.scans)?);
        }
        g.disclosure.extend_from_slice(&a.board.history);
        g.phase = COMMITTED;
        Ok(())
    }
    pub fn abort_setup(ctx: Context<AbortSetup>) -> Result<()> {
        let g = &mut ctx.accounts.arena;
        require!(
            g.phase == SETUP && g.deadline != 0 && now()? >= g.deadline,
            Fault::Phase
        );
        g.phase = ABORTED;
        Ok(())
    }
    pub fn commit_result(ctx: Context<CommitResult>) -> Result<()> {
        let a = ctx.accounts;
        require!(matches!(a.arena.phase, COMMITTED | ABORTED), Fault::Phase);
        MagicIntentBundleBuilder::new(
            a.payer.to_account_info(),
            a.magic_context.to_account_info(),
            a.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[a.arena.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }
    pub fn cancel_match(ctx: Context<Reconcile>) -> Result<()> {
        let a = ctx.accounts;
        let v = &mut a.vault;
        require!(
            now()? >= v.deadline
                && match v.stage {
                    LOBBY => v.count < 6,
                    LOCKED | REQUESTED | READY => true,
                    DELEGATED => a.arena.phase == ABORTED,
                    _ => false,
                },
            Fault::Phase
        );
        v.stage = REFUNDS;
        let count = v.count as usize;
        v.due[..count].fill(STAKE);
        event(v);
        Ok(())
    }
    pub fn finalize_settlement(ctx: Context<Reconcile>) -> Result<()> {
        let a = ctx.accounts;
        let v = &mut a.vault;
        let g = &a.arena;
        require!(
            v.stage == DELEGATED
                && g.phase == COMMITTED
                && g.vrf == v.vrf
                && v.players == g.players
                && g.commitments == v.commitments
                && !g.disclosure.is_empty(),
            Fault::Phase
        );
        require!(g.version == v.version, Fault::Identity);
        let s: State = decode(&g.state[..76])?;
        require!(
            s.phase == DONE
                && (s.alive.count_ones() == 1
                    || (g.version == 4 && s.alive.count_ones() == 2 && s.pot == 0))
                && s.earned.iter().try_fold(0u64, |a, x| a.checked_add(*x)) == Some(v.liability),
            Fault::Funds
        );
        v.stage = CLAIMS;
        v.due = s.earned;
        event(v);
        Ok(())
    }
    pub fn claim_winnings(ctx: Context<Claim>) -> Result<()> {
        pay(ctx.accounts, CLAIMS)
    }
    pub fn claim_refund(ctx: Context<Claim>) -> Result<()> {
        pay(ctx.accounts, REFUNDS)
    }
    pub fn close_match(ctx: Context<Base>) -> Result<()> {
        let v = &mut ctx.accounts.vault;
        require!(
            matches!(v.stage, CLAIMS | REFUNDS) && v.liability == 0,
            Fault::Funds
        );
        v.stage = CLOSED;
        event(v);
        Ok(())
    }
}

mod accounts_data;
mod v2;
use accounts_data::*;
mod transitions;
use transitions::*;
#[vrf]
#[derive(Accounts)]
pub struct Request<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut,seeds=[b"vault",vault.creator.as_ref(),&vault.nonce.to_le_bytes()],bump)]
    pub vault: Account<'info, Vault>,
    /// CHECK: Pinned to the MagicBlock devnet queue.
    #[account(mut,address=vrf::consts::DEFAULT_QUEUE)]
    pub oracle_queue: UncheckedAccount<'info>,
}
