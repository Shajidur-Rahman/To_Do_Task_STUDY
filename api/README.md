# Chronos HSC — Antigravity Local CLI & REST API

Zero-dependency Node.js bridge (`api/`) allowing **Antigravity** or PC scripts to add, edit, and delete subjects, chapters/chains, daily slices, batch exams, and countdowns directly in Cloud Firestore — syncing live to both the **PC Web Studio** and the **Chronos HSC Android App** without editing the Android app.

## 1. One-Time Pairing (20 seconds)

1. Open the PC Web Studio: **https://to-do-task-842bb.web.app** and sign in with your Google account.
2. Click **Antigravity API** in the top bar (or press `Ctrl+K` → *Antigravity API*).
3. Either:
   - **1-Click Pair:** Start `node api/server.mjs` and click **Connect Local Server**, OR
   - **CLI Copy:** Copy the one-time `node api/chronos-cli.mjs auth ...` command and run it in terminal.

Credentials are saved locally in gitignored `api/.chronos-auth.json` (mode `600`).

## 2. Antigravity CLI Examples

Add `--json` to any command for clean machine-readable output:

```bash
# Check summary (today's slices, overdue, XP, countdowns)
node api/chronos-cli.mjs summary --json

# Browse NCTB HSC syllabus
node api/chronos-cli.mjs syllabus --subject PHYSICS --paper FIRST_PAPER

# Add a chapter chain (auto-fills Bangla NCTB chapter title if --name is omitted)
node api/chronos-cli.mjs add-chain --subject PHYSICS --paper FIRST_PAPER --chapter 2 --days 5 --problems 6

# Add a Custom Subject & a chapter under it
node api/chronos-cli.mjs add-subject --name "Engineering Math" --code EMATH --color "#00E5FF"
node api/chronos-cli.mjs add-chain --custom-subject EMATH --chapter 1 --name "Matrices" --days 4

# Edit or delete a chain / slice
node api/chronos-cli.mjs edit-chain <chainId> --days 6 --problems 8
node api/chronos-cli.mjs toggle-slice <sliceId>
node api/chronos-cli.mjs domino-shift

# Batch exams & countdowns
node api/chronos-cli.mjs add-batch-exam --subject Physics --paper "1st Paper" --chapters "Ch 2, 3" --date 2026-12-20 --batch "Udvash"
node api/chronos-cli.mjs add-countdown --title "HSC 2027 Final" --date 2027-04-01 --pin true
```

## 3. Local REST API (`http://127.0.0.1:4789`)

```bash
node api/server.mjs
curl http://127.0.0.1:4789/api/help
```

Bound strictly to `127.0.0.1:4789` (no external hosting needed).
