# Release guide

## 1. Repository

Use the directory containing Dockerfile as the root of a GitHub repository. Include .github, .gitattributes and ops. Use main as the default branch. Keep secrets, databases, private conversations and deployment keys outside Git. Only publish material that can be shared. A private repository must give reviewers access before submission.

Windows PowerShell with Git and GitHub CLI installed, from an extracted source folder:

```powershell
gh auth login
git init -b main
git add .
git status --short
git commit -m "Add game marketplace, browser tests and VPS delivery pipeline"
gh repo create eneba-marketplace --private --source=. --remote=origin --push
```

Check Actions. CI runs without production credentials. Leave VPS_ENABLED unset until both test jobs pass and the server is ready. Protect main when the repository plan allows it. Restrict write access and review workflow changes. Deployment credentials must never be given to untrusted collaborators. Only the main push or manual main event can trigger the deployment job.

## 2. VPS prerequisites

Sections 2 to 4 describe fresh installations. For an existing installation, use its own working directory and release account. Never bootstrap over a running deployment.

Use a dedicated fresh Ubuntu 24.04 x86-64 VPS with a public IPv4 address, 2 vCPU and 4 GB RAM. This workflow builds for amd64. Set an A record for a real subdomain pointing at the server and remove incorrect AAAA records. Use direct DNS during setup. Allow inbound TCP 80 and 443 for Caddy and SSH on TCP 22 for admin and deployment. Use key authentication. Do not publish the database port. Use the provider console to verify the server's SSH host key before the first SSH connection.

Install [Docker Engine and Compose v2 from Docker's Ubuntu instructions](https://docs.docker.com/engine/install/ubuntu/). The bootstrap script expects docker compose, openssl, curl, python3, flock and ssh-keygen. On a fresh host verify that ports 80 and 443 are available. Do not use the script on an existing production server.

## 3. One-time provisioning

The example uses a root administrator with SSH keys for setup. Where the host provides a different admin account, upload to its home directory and run bootstrap.sh with sudo. Use an independent Ed25519 key for Actions. Never copy the administrator's private SSH key to GitHub. From Windows PowerShell, replace the example values first.

```powershell
$Server = "YOUR_VPS_IPV4"
$Domain = "games.your-domain.example"
$Key = "$HOME\.ssh\eneba_actions"
ssh-keygen -t ed25519 -f $Key -C "eneba-actions"
scp -r ./ops "root@${Server}:/root/eneba-ops"
scp "$Key.pub" "root@${Server}:/root/eneba-ops/deploy.pub"
ssh "root@$Server" "bash /root/eneba-ops/bootstrap.sh $Domain"
```

Use a new key path. For this dedicated unattended Actions key, leave the passphrase blank at both prompts. Keep the local file private. The bootstrap creates marketdeploy, its forced-command SSH key and a random database password in /home/marketdeploy/marketplace/.env. This account can access Docker, which is root-equivalent. A compromised deployment key can deploy an arbitrary application image. Use an isolated VPS and revoke the entry in authorized_keys if the key leaks. The script refuses to reuse an existing account.

Use Settings → Secrets and variables → Actions in the GitHub repository. Configure repository variables and secrets, not organization-wide credentials.

| Name | Type | Value |
|---|---|---|
| VPS_HOST | Variable | Exact IPv4 address |
| VPS_USER | Variable | marketdeploy |
| VPS_DOMAIN | Variable | DNS hostname without protocol or slash |
| VPS_KNOWN_HOSTS | Secret | Complete line from trusted bootstrap output, replacing VPS_IPV4 with the exact VPS_HOST value |
| VPS_SSH_KEY | Secret | Entire private key for eneba_actions, including header and footer |
| VPS_ENABLED | Variable | true, set last |

Alternatively use GitHub CLI from the repository after bootstrap. Set VPS_KNOWN_HOSTS in GitHub first. These commands do not echo private key material.

```powershell
gh variable set VPS_HOST --body $Server
gh variable set VPS_USER --body marketdeploy
gh variable set VPS_DOMAIN --body $Domain
Get-Content -Raw $Key | gh secret set VPS_SSH_KEY
gh variable set VPS_ENABLED --body true
gh workflow run check.yml --ref main
gh run list --limit 3
```

The workflows deploy the application image only. For infrastructure changes, review and install updated scripts, Compose and Caddy configuration separately on the VPS before deploying. Reload Caddy for a changed Caddyfile. Do not rerun bootstrap or replace .env.

## 4. Verify and recover a bootstrap installation

```powershell
Invoke-RestMethod "https://$Domain/api/health"
git rev-parse HEAD
```

The status must be ok and the revision must match the deployed SHA. Open an incognito browser, register a disposable test account and verify one purchase, logout and key recovery. An application replacement can briefly interrupt requests and reset file-backed sessions. Accounts and orders persist in the database volume.

The release script tracks the active and previous SHA. The VPS checks local HTTPS using the real hostname and loopback. A failed upgrade or local health check attempts to restore the previous image and fails the Actions job. A failed first release has no previous image. A failed public network probe after local acceptance requires inspection. As an administrator on the VPS:

```bash
cd /home/marketdeploy/marketplace
REVISION=$(cat active)
export REVISION
docker compose --env-file .env -f compose.prod.yaml ps
docker compose --env-file .env -f compose.prod.yaml logs --tail 60 web caddy
```

If the first release failed, set REVISION to the attempted SHA from GitHub instead. To manually restore the previous image when available:

```bash
sudo -u marketdeploy /home/marketdeploy/marketplace/release.sh rollback
```

If rollback is needed, also revert the offending commit on main. Keep both image tags while cleaning older releases. Monitor docker system df and disk space. Before schema changes back up PostgreSQL on the VPS and copy the dump to secure off-host storage.

```bash
umask 077
docker compose --env-file .env -f compose.prod.yaml exec -T db pg_dump -U marketplace -Fc marketplace > "$HOME/marketplace-$(date +%Y%m%d-%H%M%S).dump"
```

Only backwards-compatible database changes are suitable for automatic application rollback. Do not run compose down -v on production.

## 5. Free submission URL

Create a separate empty PostgreSQL database on Neon Free. In Render create a Blueprint from render.yaml on main and confirm Free. Enter DB_USER, DB_PASSWORD and DB_DSN as private configuration. Use the PDO DSN format below with the database host and name from Neon. Do not paste a postgres:// URL into DB_DSN.

```text
pgsql:host=YOUR_HOST;port=5432;dbname=YOUR_DATABASE;sslmode=require
```

The blueprint uses checksPass and /api/health. Render builds the Dockerfile independently. The health endpoint reports RENDER_GIT_COMMIT, falling back to APP_REVISION and then local. Verify the public onrender.com URL after CI and check the purchase flow separately. Cold starts are possible. Accounts do not transfer between demo and VPS. Send the free URL as the requested demo, with the VPS link as an additional deployment. Supply the GitHub link and the complete required AI history separately.
