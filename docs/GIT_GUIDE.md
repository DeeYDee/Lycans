# Git and GitHub for Lycans.ai, step by step

This guide assumes you've never used Git. You can do almost everything in the GitHub website; you only need the command line if you want to run the app on your own computer.

## The ideas in 60 seconds

- **Repository (repo):** the project folder, with its full history. Yours is `github.com/DeeYDee/Lycans`.
- **Commit:** a saved snapshot of changes, with a message saying what changed.
- **Branch:** a parallel copy where work happens without touching the live version. `main` is the live version. Claude works on branches named `claude/...`.
- **Pull request (PR):** a request to merge a branch into `main`. It shows exactly what changed, runs the automatic checks, and is where you approve.
- **Merge:** accepting the PR. Vercel then deploys `main` to production automatically.

The rule we follow: **nobody pushes straight to `main`. Everything goes through a pull request with green checks.**

## How you'll review and merge a pull request (the thing you'll do most)

1. Open the PR link I send you (or GitHub → your repo → **Pull requests**).
2. Read the description at the top: what changed and how it was tested.
3. Click the **Files changed** tab to skim the changes (you don't need to understand every line).
4. Scroll to the bottom. Wait for the checks to show a **green tick** ("All checks have passed"). If one is red, tell me and I'll fix it.
5. If Vercel is connected, the PR shows a **Preview** link. Click it and try the change.
6. Click **Merge pull request** → **Confirm merge**. Recommended merge type: **Squash and merge** (keeps history tidy).
7. Click **Delete branch** afterwards. Vercel deploys to production within a couple of minutes.

## One-time setup (recommended defaults)

### 1. Protect the `main` branch (5 minutes)

GitHub → repo → **Settings → Branches → Add branch ruleset** (or "Add rule"):

- Branch name pattern: `main`
- ✅ **Require a pull request before merging**
- ✅ **Require status checks to pass** → search and add **check** (that's our CI job; it appears after the first PR runs)
- ✅ **Block force pushes**
- ✅ **Restrict deletions**
- Click **Create / Save**

### 2. Turn on GitHub's security features (2 minutes)

**Settings → Code security** (or "Code security and analysis"):

- ✅ **Dependabot alerts** and **Dependabot security updates**
- ✅ **Secret scanning** and **Push protection** (blocks pushes that contain a key)

Dependabot will open small PRs to update libraries. Merge them when CI is green.

### 3. Keep the repo private

**Settings → General → Danger Zone → Change visibility** should say **Private**.

### 4. Give Claude access (if a push ever fails)

If I report a "403" or "permission denied" when pushing:

1. Go to **https://claude.ai/connect-github** and connect your GitHub account.
2. Install the **Claude GitHub App** on the `Lycans` repository: **https://github.com/apps/claude/installations/select_target** → choose your account → **Only select repositories** → pick `Lycans` → **Install**.

## Running the app on your own computer (optional)

Easiest path: install **GitHub Desktop** (https://desktop.github.com) and **Node.js 22 LTS** (https://nodejs.org).

1. GitHub Desktop → **File → Clone repository** → `DeeYDee/Lycans` → choose a folder → **Clone**.
2. In the branch menu at the top, pick the branch you want to try (for example `claude/project-thread-c6h2x4`), or `main`.
3. **Repository → Open in Terminal**, then run:
   ```bash
   npm install
   cp .env.example .env.local
   npm run setup
   npm run dev
   ```
4. Open http://localhost:3000 and sign in with a demo account printed by `npm run setup`.
5. To get the latest changes later: GitHub Desktop → **Fetch origin** → **Pull**.

## If you want to make a small change yourself

On the GitHub website, open a file → click the pencil ✏️ → edit → **Commit changes…** → choose **Create a new branch for this commit and start a pull request** → **Propose changes**. Never choose "Commit directly to main".

## Things to never commit

- `.env`, `.env.local` or any file with keys or passwords (already ignored by `.gitignore`)
- the `.data` folder (your local database; also ignored)
- exported customer data or audit logs
