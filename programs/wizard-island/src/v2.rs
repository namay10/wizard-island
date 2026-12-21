use super::*;
use engine::arcana::{self, Match};

pub fn start(a: &mut Play, b: &Board) -> Result<()> {
    let m = Match::new(b);
    a.arena.state = m.view();
    a.board.pending = encode(&m)?;
    // Only newly initialized boards record the opening balance. Matches
    // already in progress keep their original unprefixed history.
    a.board.history.push(arcana::STARTING_CREDITS);
    a.arena.deadline = after(34)?;
    Ok(())
}
fn store(p: &mut Pocket, m: &Match, i: usize) -> Result<()> {
    p.turn = m.state.turn;
    p.action = m.intel(i);
    let c = m.log.spells[i];
    if c.kind == arcana::RADAR {
        p.radar = encode(&engine::Scan {
            turn: m.state.turn,
            origin: c.args[0],
            intact: m.state.intact,
            found: c.result[0] == 1,
        })?;
    }
    Ok(())
}
fn validate(g: &Arena, turn: u8, step: u8) -> Result<()> {
    require!(
        g.version == 2
            && matches!(g.phase, LAND | COLLAPSE)
            && g.turn == turn
            && g.state.get(76) == Some(&step),
        Fault::Phase
    );
    Ok(())
}
#[inline(never)]
pub fn act(
    a: &mut PrivateAction,
    seat: u8,
    turn: u8,
    step: u8,
    op: u8,
    args: [u8; 20],
) -> Result<()> {
    let g = &mut a.arena;
    validate(g, turn, step)?;
    let i = seat as usize;
    let signer = a.payer.key();
    require!(
        i < 6
            && (g.players[i] == signer
                || (a.pocket.session != Pubkey::default()
                    && a.pocket.session == signer
                    && now()? < a.pocket.expires)),
        Fault::Seat
    );
    let mut m: Match = decode(&a.board.pending)?;
    require!(
        now()? >= g.deadline - m.seconds() && now()? < g.deadline,
        Fault::Time
    );
    match op {
        0..=7 => {
            rules(m.cast(
                &decode(&a.board.layout)?,
                i,
                op,
                [args[0], args[1], args[2]],
            ))?;
        }
        8 => rules(m.declare(i, args[0]))?,
        9 => rules(m.submit(
            i,
            Action {
                tiles: args,
                bid: 0,
            },
        ))?,
        10 => rules(m.respond(i, args[0]))?,
        _ => return err!(Fault::Action),
    }
    store(&mut a.pocket, &m, i)?;
    g.locked = m.ready;
    g.state = m.view();
    a.board.pending = encode(&m)?;
    Ok(())
}
#[inline(never)]
pub fn advance(a: &mut AdvanceV2, turn: u8, step: u8) -> Result<()> {
    let g = &mut a.arena;
    validate(g, turn, step)?;
    let mut m: Match = decode(&a.board.pending)?;
    let b: Board = decode(&a.board.layout)?;
    let mut pause = 0;
    if let Some((log, outcome)) = rules(m.advance(&b, now()? >= g.deadline))? {
        g.outcomes.extend_from_slice(&encode(&outcome)?);
        g.outcomes.extend_from_slice(&encode(&log.clash)?);
        log.serialize(&mut a.board.history)?;
        // Immersive reveal, recap and landing flight run before the next input clock.
        pause = if step == arcana::DRAW { 20 } else { 16 };
        emit!(Resolved {
            vault: g.vault,
            turn,
            next: m.state.phase,
            credits: m.state.credits,
            outcome: encode(&outcome)?
        });
    }
    let pockets = [
        &mut a.p0, &mut a.p1, &mut a.p2, &mut a.p3, &mut a.p4, &mut a.p5,
    ];
    for (i, p) in pockets.into_iter().enumerate() {
        require_keys_eq!(
            p.key(),
            Pubkey::find_program_address(&[b"private", g.key().as_ref(), &[i as u8]], &crate::ID).0,
            Fault::Identity
        );
        store(p, &m, i)?;
    }
    g.phase = m.state.phase;
    g.turn = m.state.turn;
    g.locked = m.ready;
    g.deadline = after(m.seconds() + pause)?;
    g.state = m.view();
    a.board.pending = encode(&m)?;
    Ok(())
}
