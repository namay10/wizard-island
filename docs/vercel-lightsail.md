# Publish Wizard Island on Vercel and AWS

Judges open one HTTPS address ending in `.vercel.app`. Vercel serves the game, Practice, the replay viewer, the deck and the captioned film. A single AWS Lightsail **Container Service** runs two Node processes, the signed chat relay and the v4 Devnet keeper. The browser sends chat requests to its own website and Vercel forwards them to AWS. The keeper reads Devnet directly and keeps working after you close your laptop.

Budget **$10/month** for one Micro node during judging, plus any applicable usage charges and taxes. This is a starting size to test. Vercel Hobby can cover an eligible personal or non-commercial project within its usage limits. Set an AWS billing alert and check the price displayed for your region before creating the service. [Lightsail container pricing](https://aws.amazon.com/lightsail/pricing/) · [Vercel Hobby terms](https://vercel.com/legal/terms)

## 1. Prepare the release on your Mac

You need a GitHub repository accessible to Vercel, a Vercel account, an AWS account with Lightsail access, Node 24 at its latest patch, pnpm 11.25.0, Docker Desktop, AWS CLI v2 and the Lightsail CLI plugin. Configure AWS CLI access using your AWS profile, for example with `aws configure sso` and `aws sso login --profile YOUR_PROFILE`. Export `AWS_PROFILE` if you use a named profile. Start Docker Desktop. [AWS image upload prerequisites](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-pushing-container-images.html)

Run the following in the **wizard-island project root** containing package.json and pnpm-lock.yaml. Install pnpm with `npm install --global pnpm@11.25.0` if needed.

```sh
aws sts get-caller-identity
docker info
pnpm install --frozen-lockfile --prod=false
pnpm run check
pnpm --dir apps/web run build
ls -lh apps/web/dist/pitch/
```

Expect index.html, the MP4, SRT and PowerPoint. Include their source files in the release you push to GitHub, including docs/devnet-v4/Wizard-Island.pptx and apps/web/public/pitch/. Include apps/web/public/practice.wasm and the deployment files under deploy/lightsail/. Build output is generated on each host. Review the files being published and keep .wallets/, local Solana keypairs, .env files and target/ private.

## 2. Build and smoke-test the backend image

Use the supplied Dockerfile from the project root. The image includes the built web bundle because the existing HTTP server indexes it at startup. Its dedicated Docker ignore file allows only build inputs. The same image starts in two different roles on AWS.

```sh
docker buildx build --platform linux/amd64 --load \
  --file deploy/lightsail/Dockerfile --tag wizard-island-backend:v1 .
docker run --detach --rm --name wizard-relay-check \
  --publish 127.0.0.1:4174:4173 wizard-island-backend:v1
curl --retry 8 --retry-connrefused --fail http://127.0.0.1:4174/healthz
docker stop wizard-relay-check
```

The expected response is `ok`. If the build cannot copy apps/web/dist, run the web build in step 1. Keep the same working directory for the Docker command.

## 3. Create the Lightsail service and upload the image

In **AWS Console → Lightsail → Containers → Create container service**, choose a region, power **Micro**, scale **1**, and name **wizard-island** if available. Create an empty service and wait until AWS accepts a deployment. One node keeps the in-memory chat room together and runs one keeper discovery loop. Choose a larger power size if rehearsal shows CPU or memory pressure.

Set the variables to the **actual AWS service name and region**. The example region below is Mumbai.

```sh
export WI_AWS_REGION=ap-south-1
export WI_AWS_SERVICE=wizard-island
aws lightsail push-container-image \
  --region "$WI_AWS_REGION" --service-name "$WI_AWS_SERVICE" \
  --label backend --image wizard-island-backend:v1
```

Copy the image identifier AWS prints, such as `:wizard-island.backend.1`. Use this exact version for both containers. [AWS image push](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-pushing-container-images.html)

## 4. Create and fund a dedicated keeper wallet

On your Mac with the Solana CLI installed, generate a new Devnet-only fee payer outside the repository. These commands use the public address for the funding and balance checks.

```sh
install -d -m 700 "$HOME/.config/wizard-island"
WI_KEEPER_FILE="$HOME/.config/wizard-island/judging-keeper.json"
(umask 077 && solana-keygen new --no-bip39-passphrase --silent --outfile "$WI_KEEPER_FILE")
chmod 600 "$WI_KEEPER_FILE"
WI_KEEPER_ADDRESS="$(solana-keygen pubkey "$WI_KEEPER_FILE")"
echo "$WI_KEEPER_ADDRESS"
solana airdrop 1 "$WI_KEEPER_ADDRESS" --url devnet
solana balance "$WI_KEEPER_ADDRESS" --url devnet
```

If the faucet is rate-limited, transfer test SOL from a funded Devnet wallet to the displayed address. The keeper pays for public transitions. Each player still needs their own wallet with test SOL for the stake and fees.

## 5. Deploy both backend containers

Under the service, choose **Deployments → Create deployment**. Add these two entries to the same deployment.

| Setting | web | keeper |
| --- | --- | --- |
| Image | Exact uploaded image identifier | Same image |
| Command | Leave blank to use the image default | `/bin/sh /app/keeper.sh` (two arguments if the editor separates them) |
| Open ports | 4173, HTTP | None |
| Environment | HOST and PORT already default to 0.0.0.0 and 4173 | Set DEVNET_KEEPER_JSON to the entire JSON array from the dedicated fee payer file |

On macOS you can copy the JSON locally with `pbcopy < "$WI_KEEPER_FILE"`, paste it into the **keeper container's environment value**, and clear the clipboard with `pbcopy < /dev/null`. The launcher creates a private temporary wallet file when the keeper starts. Treat AWS deployment settings and historical deployment versions as sensitive. Restrict who can read them. Use only the dedicated Devnet wallet here. Keep its value out of your image, GitHub, Vercel, chat and logs.

Set **Public endpoint** to **web**, port **4173**, and health check path **/healthz**, success code **200**. Deploy and wait for **RUNNING**. Copy the HTTPS endpoint from the service page. In your terminal, set it as follows using the real hostname, without a trailing slash.

```sh
export WI_AWS_ORIGIN='https://YOUR-ACTUAL-SERVICE-HOSTNAME'
curl --fail "$WI_AWS_ORIGIN/healthz"
```

Expect `ok`. Check both container logs in Lightsail. A healthy web endpoint checks only the web process. Keeper acceptance is in step 8. [AWS deployment and public endpoint settings](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-container-services-deployments.html)

## 6. Connect the chat route before pushing the release

Create **vercel.json** beside the root package.json. Substitute the real AWS host from step 5 in the destination. If a Vercel configuration already exists, merge these settings into it.

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": null,
  "installCommand": "npx --yes pnpm@11.25.0 install --frozen-lockfile --prod=false",
  "buildCommand": "npm --prefix apps/web run build",
  "outputDirectory": "apps/web/dist",
  "rewrites": [
    {
      "source": "/island-chat",
      "destination": "https://YOUR-ACTUAL-SERVICE-HOSTNAME/island-chat"
    }
  ]
}
```

Commit this configuration along with the reviewed release files and push the branch you want judges to see. The AWS hostname is public. The keeper key belongs only in the AWS keeper settings. Match URLs use a hash, so they work from the root page. Preserve the pitch page as a separate directory with its own index.html. [Vercel external rewrites](https://vercel.com/docs/routing/rewrites)

## 7. Publish the branded production URL

1. Open **Vercel → Add New → Project**, import the GitHub repository and choose the production branch.
2. Set **Root Directory** to the directory with vercel.json, pnpm-lock.yaml and apps/. If GitHub starts at the game root, use `.`. If it contains an enclosing workspace, choose `wizard-island`.
3. Select **Other** for the framework and **Node 24.x**. Use the build and output settings from vercel.json. The game uses the existing public Devnet endpoints. Vercel requires no wallet credentials.
4. Choose the desired available project name and deploy. Under **Settings → Domains**, copy the stable production address ending in vercel.app. Verify that it opens in a signed-out browser. The pitch URL is the same address with `/pitch/` appended. [Vercel production URLs](https://vercel.com/docs/deployments/generated-urls)

## 8. Verify the actual judging flow

Set WI_SITE to the real production address with no trailing slash.

```sh
export WI_SITE='https://YOUR-PROJECT.vercel.app'
curl --fail --location --head "$WI_SITE/pitch/"
curl --silent --show-error --dump-header - --output /dev/null \
  --header 'Range: bytes=0-7' "$WI_SITE/pitch/Wizard-Island.mp4"
curl --include --header 'Content-Type: application/json' \
  --data '{"op":"poll"}' "$WI_SITE/island-chat"
```

Expect a successful pitch page, **206 Partial Content** for the video, and a **401 JSON response** asking you to rejoin match chat. That 401 confirms the Vercel POST reached the live relay. A 404 or an HTML game page suggests an incorrect root directory or rewrite. A 502 suggests the AWS endpoint or port is unavailable.

- Stop local keepers. On another device, use the public site to open Practice, play the film, seek chapters, download the deck and verify the recorded seven-turn match.
- Create a fresh v4 match. Join with six separate funded Devnet wallets, each with 0.01 test SOL plus fees. The creator also pays match rent. Each player uses their joining browser until private setup completes.
- Confirm the six-seat lobby advances automatically. Watch the keeper logs for the vault address. Send chat messages between two browsers, use a power, contest a tile, wait through a timeout, finish the match, verify replay and claim.
- Separately rehearse an AWS backend redeployment. Confirm the keeper rediscovers a live vault. Chat is in memory, so users rejoin after a backend restart. Deployment and recovery timing can affect short decisions.
- Check keeper balance, logs, CPU and memory before judging. A stuck lobby with fewer than six wallets is waiting for players. A full lobby stuck after seeds or a deadline needs a keeper, balance and RPC check.
- Submit the stable Vercel production root for **Website** and its **/pitch/** URL for **Pitch & Demo**. One judge can play Practice and inspect the recorded match independently. A new live game requires six seats.

## Updates and recovery

For frontend changes, push a reviewed revision to Vercel's production branch and check the resulting deployment. For backend changes, rebuild and upload a new version of the image, then deploy that version to both Lightsail entries between matches. Retain the previous working versions for rollback. Keep the service enabled and the keeper funded throughout judging. Once judging ends, delete the paid Lightsail container service if you intend to stop using it and verify billing in AWS.
