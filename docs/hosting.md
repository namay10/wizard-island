# Hosting Wizard Island on Devnet

For independent judging, use **one always-on Node web service** and **one separate worker** for match progression. Point one HTTPS domain at the web service. The v4 program and configuration already exist on Devnet. No Solana redeployment or game database is required for a single-instance demo.

| Component | Role | What you supply |
| --- | --- | --- |
| Web service | Game, Practice, pitch page, replay, chat | A persistent Node process behind HTTPS, with the site at the root of the domain |
| Keeper | Advances public stages, deadlines and settlement | A continuously running worker with a dedicated Devnet fee payer |
| Solana and MagicBlock | Escrow, randomness, private gameplay and public results | Outbound connectivity, adequate RPC capacity and monitoring |
| Players | Six independent seats | Six desktop browser profiles with Phantom or Solflare on Devnet and test SOL |

## Web service

Use the directory containing `pnpm-workspace.yaml` as the project root. If the wider repository is deployed, this is `wizard-island/`. Include the workspace packages, checked-in `practice.wasm`, `apps/web/public/pitch/` and `docs/devnet-v4/Wizard-Island.pptx`. The build copies the deck into the pitch directory. Use a supported recent Node release, pin pnpm 11.25.0 and retain development dependencies for Vite and the server’s `tsx` loader. The local checks used Node 25.5.0.

**Build command**

```sh
pnpm install --frozen-lockfile --prod=false && cd apps/web && npm run build
```

**Start command** from the same project root in a fresh process

```sh
cd apps/web && HOST=0.0.0.0 npm start
```

The server reads the platform’s `PORT` and defaults to 4173. Terminate TLS at the host or reverse proxy. Use one replica and disable sleep. The web process needs no wallet keys. Restart after each build because the server indexes its files at startup.

| Route | Expected result |
| --- | --- |
| `GET /healthz` | 200 and `ok`. This tests the server only. |
| `GET /` | The game. Share the entire URL, including the vault after the hash. |
| `POST /island-chat` | Same-origin JSON requests. Preserve request bodies and disable caching. |
| `GET /pitch/` | Chapter player, deck, captions and proof links |
| `GET /pitch/Wizard-Island.mp4` | Requests with a valid single byte range return 206. Forward Range and Content-Range through any CDN. |

A static-only deployment drops the chat handler. If hosting assets separately, proxy `/island-chat` to the Node service on the same origin. The relay uses HTTP polling. Players sign a one-time chat challenge, and the server checks the six-seat v4 roster on Devnet. Ghosts retain access. Spectators can watch and verify. Chat is readable by the relay and excluded from the match replay.

Rooms keep 60 events in process memory. Sessions last two hours and rooms expire two hours after the last join. Restarts clear them. Multiple replicas need shared session, challenge, cooldown and room state or routing that keeps an entire match on one instance. The current challenge limit is 30 per minute per socket address. A proxy may put all players in one bucket. Before a wider release, enforce per-client limits at a trusted edge and test concurrent joins.

## Keeper and match operations

On your hosting platform, provision one always-on worker with automatic restart. Install the locked workspace with development dependencies. Mount a dedicated funded Devnet fee payer as a secret file and set `WIZARD_WALLET` to its absolute path in the worker environment. Use this start command from the project root.

```sh
npm run keeper -- --discover
```

The worker scans v4 vaults every five seconds, picks up full lobbies and in-progress games after restart, cancels expired lobbies containing deposits, and closes settled matches once all funds are claimed. Run a single replica. To monitor a particular vault manually, use `npm run keeper -- MATCH_ADDRESS`. Keep the signing file outside the repository and browser build. Players submit their own seeds, moves and claims.

The SDK defaults to `https://rpc.magicblock.app/devnet` and `https://devnet-tee.magicblock.app`. Allow these from the relevant clients and services. `DEVNET_RPC` can override the Node process’s base RPC. A host variable alone does not rewrite the built browser client. Monitor RPC failures, keeper fees, rollup return, settlement and unclaimed balances. A delegated arena must return before settlement or setup recovery.

## Before sharing the public URL

1. Open the site from a second device and a clean browser profile. Check Practice, graphics and sound, the captioned film, seeking, deck download and the wallet-free [seven-turn replay](hackathon.md).
2. Use six distinct Devnet test wallets. Budget 0.01 test SOL per seat plus fees. The creator pays rent and must also join to play. Keep the same profile through private setup. Test with installed wallet extensions.
3. Watch all six seats fill. Confirm roster lock, randomness, private permissions and all six seed submissions. Check that the first decision opens on the rollup clock.
4. Join chat with two seated wallets. Test text, quick messages, reactions, muting, an eliminated player and a spectator. Reconnect one player, take a turn, use a power, contest a tile and check a timeout.
5. Verify the public replay and the sum of the six claims. Confirm zero liability before closing. On a separate expired setup, test the refund route. Check keeper restart and chat rejoin after a server restart.
6. Share the public `/pitch/` link only after checking it without a login. Use Devnet test funds only.

The local production server passed playback, chapter seeking, signed chat between two test seats, historical refund display and seven-turn replay. A public domain, a hosted worker and six people using installed extensions remain untested.
