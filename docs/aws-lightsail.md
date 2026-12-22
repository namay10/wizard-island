# Run Wizard Island on AWS Lightsail

Use one Ubuntu 24.04 Linux instance, the Small 2 GB public IPv4 bundle, and a hostname such as play.yourdomain.com. This setup runs the website, pitch assets, chat and automatic keeper. Solana Devnet and MagicBlock continue to host the deployed v4 program and its private arena.

## Provision the instance

In Lightsail choose Create instance, Linux/Unix, OS only, Ubuntu, then the 2 GB public IPv4 bundle. Attach a Lightsail static IP and point your hostname’s DNS A record to it. Allow inbound TCP 80 and 443 from players. Restrict TCP 22 to your administrative IP. Apply the same access policy to IPv6 if enabled. Leave application port 4173 private. Allow outbound HTTPS to Solana and MagicBlock.

AWS lists this bundle at $12/month before extras. Check account-specific promotional credits, domain renewal and optional snapshot charges. Set a budget alert. [Bundle prices](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-bundles.html) · [Static IP](https://docs.aws.amazon.com/lightsail/latest/userguide/lightsail-create-static-ip.html) · [Firewall](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-firewall-rules-reference.html)

## Install and build

SSH in as ubuntu. Install Git, a system-wide Node.js release compatible with pnpm 11 (use Node 24 LTS at its latest patch), npm and Caddy. Use the [Node downloads](https://nodejs.org/en/download) and [Caddy Debian/Ubuntu package instructions](https://caddyserver.com/docs/install#debian-ubuntu-raspbian). The unit commands below use the absolute path to your installed Node executable. Use a system-wide location accessible to both service users.

Clone the published game repository into /srv/wizard-island with the deployment user as owner. Use the revision containing the keeper's --discover option, the MP4, the deck and the compiled Practice WASM. If your repository has an enclosing directory, adjust the working directories below so the project root contains pnpm-workspace.yaml.

```sh
sudo install -d -o ubuntu -g ubuntu /srv/wizard-island
git clone YOUR_REPOSITORY_URL /srv/wizard-island
cd /srv/wizard-island
sudo npm install --global pnpm@11.25.0
pnpm install --frozen-lockfile --prod=false
pnpm --dir apps/web run build
ls -lh apps/web/dist/pitch/
```

## Give the keeper a dedicated Devnet wallet

Run the following once from the project root. It creates two unprivileged service accounts. The generated key file is readable only by the keeper, and the command prints only its public address. Fund that address with Devnet SOL using a Devnet faucet or a separate Devnet wallet. Monitor its balance through judging.

```sh
sudo useradd --system --no-create-home --shell /usr/sbin/nologin island-web
sudo useradd --system --no-create-home --shell /usr/sbin/nologin island-keeper
sudo install -d -m 0700 -o island-keeper -g island-keeper /var/lib/island-keeper
sudo -u island-keeper "$(command -v node)" --input-type=module <<'JS'
import { Keypair } from '@solana/web3.js';
import { writeFileSync } from 'node:fs';
const wallet = Keypair.generate();
writeFileSync('/var/lib/island-keeper/devnet.json', JSON.stringify(Array.from(wallet.secretKey)), {mode: 0o600, flag: 'wx'});
console.log(wallet.publicKey.toBase58());
JS
```

## Start both services at boot

Run from /srv/wizard-island. Install the workspace dependencies in a location readable by the service users. Keep wallet material outside the source tree.

```sh
NODE_BIN="$(command -v node)"
sudo tee /etc/systemd/system/island-web.service >/dev/null <<UNIT
[Unit]
Description=Wizard Island web and chat
After=network-online.target
Wants=network-online.target

[Service]
User=island-web
WorkingDirectory=/srv/wizard-island/apps/web
Environment=HOST=127.0.0.1
Environment=PORT=4173
ExecStart=$NODE_BIN --import tsx server/start.ts
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT

sudo tee /etc/systemd/system/island-keeper.service >/dev/null <<UNIT
[Unit]
Description=Wizard Island Devnet keeper
After=network-online.target
Wants=network-online.target

[Service]
User=island-keeper
WorkingDirectory=/srv/wizard-island
Environment=WIZARD_WALLET=/var/lib/island-keeper/devnet.json
ExecStart=$NODE_BIN --import tsx apps/keeper/src/index.ts --discover
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT

sudo systemctl daemon-reload
sudo systemctl enable --now island-web island-keeper
systemctl is-active island-web island-keeper
curl --fail http://127.0.0.1:4173/healthz
```

## Enable HTTPS

On this new instance, set /etc/caddy/Caddyfile to the following, replacing the hostname. Caddy proxies the game, video, chat and replay under one origin and manages TLS certificates.

```caddyfile
play.yourdomain.com {
    reverse_proxy 127.0.0.1:4173
}
```

```sh
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl enable --now caddy
sudo systemctl reload caddy
curl --fail https://play.yourdomain.com/healthz
```

[Automatic HTTPS requirements](https://caddyserver.com/docs/automatic-https)

## Verify for judging

1. Stop local keepers. Open the public hostname on another device. Check Practice, the pitch film, chapter seeking, deck and wallet-free replay.
2. Create a v4 match with six separate Devnet wallets, each with 0.01 test SOL plus fees. The creator also needs rent. Verify that the AWS keeper detects the full lobby, advances setup, and accepts the six player seeds. Use chat from two browsers and check a timed duel.
3. Restart island-keeper during a test match. Verify it rediscovers the vault and play resumes. Check settlement, claims, zero liability and replay. The web health endpoint only checks the web process. Check the keeper separately with `sudo journalctl -u island-keeper --since '10 minutes ago'`.
4. Reboot the instance and confirm all three services return. Chat sessions and history clear when the web process restarts. Players can rejoin chat. Public match progress is recoverable from Devnet.
5. Share the HTTPS root for the game and /pitch/ for the submission film. One judge can play Practice or verify the recorded Devnet match. A fresh live match requires six seats.

For updates, deploy the intended release, install its locked dependencies, rebuild the web bundle and run `sudo systemctl restart island-web island-keeper` between matches. This single-instance setup assumes hackathon traffic. Its capacity and recovery need verification on the selected AWS instance.
