# Deployment

Order matters: sandbox check, GitHub, Render, Vercel, connect the two, verify.

**1. Check the real TMS sandbox** (Node 20+)
```bash
npm install
npm run generate -w apps/api
npm run tms:probe
```
It prints a sandbox key once. Keep it out of Git. If a line says FAIL, fix that before deploying: `apps/api/tms-probe-report.json` shows the real field names.

**2. GitHub.** Create a new **public** repository, then:
```bash
git remote add origin https://github.com/<you>/dellivery-rescue-ai.git
git push -u origin main
```

**3. Render (API, workers, Postgres, Redis).** New → Blueprint → choose the repository. Render reads `render.yaml` and asks for:
| Variable | Value |
|---|---|
| TMS_API_KEY | from step 1 |
| SEED_PASSWORD | 10+ characters, the demo users' password |
| WEBHOOK_SECRET | `openssl rand -hex 16` |
| WEB_ORIGIN | `https://<your-app>.vercel.app` (correct it after step 4) |
| PUBLIC_API_URL | the Render address of this API |

Wait until `https://<api>.onrender.com/api/health` shows `"status":"ok"`. Migrations and demo users are created on start.

> The free plan sleeps after 15 idle minutes and takes about a minute to wake. While asleep there is no polling and no reminder, and a judge's first request may time out. For the judging period choose a paid instance for the API.

**4. Vercel (web).** New project → same repository → Root Directory `apps/web` → environment variable `API_URL=https://<api>.onrender.com` → Deploy. `API_URL` is read at build time, so redeploy after changing it.

**5. Connect.** Set `WEB_ORIGIN` on Render to the exact Vercel address, without a trailing slash. Sign in on the Vercel link. Settings → Register webhook.

**6. Verify the live link.** This plays customers through the public endpoints and then reads the TMS:
```bash
TMS_API_KEY=<key> npm run tms:probe -- --app https://<your-app>.vercel.app
```
Every line must say PASS. Also open the link in an incognito window and sign in.

**After judging:** set `EVAL_ENABLED=false` and change the demo passwords.

## Problems
| Symptom | Cause |
|---|---|
| "Origin not allowed" when saving | WEB_ORIGIN differs from the address in the browser |
| 502 on the Vercel link | API asleep or API_URL wrong. Vercel waits up to 120 seconds |
| No NDRs | No TMS key, or the first sync is still running (about 3 minutes) |
| API does not start | Render log names the missing variable |
