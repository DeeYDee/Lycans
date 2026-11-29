# Your Anthropic API key: get it and keep it safe

The AI agents in Lycans.ai run on Claude. They need an **API key**, which is like a password that lets the app use your Anthropic account. Anyone with the key can spend your money, so treat it like a bank card number.

## 1. Create an Anthropic account and add credit (5 minutes)

1. Go to **https://console.anthropic.com** and sign up with your email.
2. Open **Settings → Billing** and add a payment method. Buy a small amount of credit to start (for example $10).
3. Open **Settings → Limits** and set a **monthly spend limit** (recommended: $25 while testing). This is your safety net: the API stops instead of surprising you with a bill.

## 2. Create a key just for Lycans (2 minutes)

1. In the console, go to **Settings → API keys** and click **Create key**.
2. Name it after where it will live, for example `lycans-production`. Make a second one called `lycans-local` for your laptop. Separate keys mean you can switch one off without breaking the other.
3. Copy the key (it starts with `sk-ant-`). **You only see it once.** Paste it straight into the place below, not into a note, email or chat.

## 3. Put the key where the app can read it

**On your laptop:** open the file `.env.local` in the project folder (copy it from `.env.example` if it doesn't exist) and fill in:

```
ANTHROPIC_API_KEY=sk-ant-...your key...
```

`.env.local` is listed in `.gitignore`, so Git will never upload it. Restart `npm run dev` afterwards.

**In production (Vercel):** Project → **Settings → Environment Variables** → add `ANTHROPIC_API_KEY`, tick **Production** only, and tick **Sensitive** so nobody can read it back. Then redeploy. See `DEPLOYMENT.md`.

## Rules that keep the key safe

- Never paste a key into code, a GitHub issue, a chat message or a screenshot.
- If you think a key leaked, go to the console, **delete it**, create a new one and update Vercel. It takes two minutes and costs nothing. GitHub also scans for leaked Anthropic keys and warns you.
- Rotate (replace) the production key every 90 days. Put a reminder in your calendar.
- The key is only ever used on the server. It is never sent to a browser.

## What it costs

Lycans uses `claude-opus-5-5` by default ($4 per million input tokens, $20 per million output tokens). A typical Assistant reply uses a few thousand tokens, so roughly a few cents. For a small team that's usually a few dollars to tens of dollars a month.

If you want it cheaper at high volume, set `LYCANS_AI_MODEL=claude-haiku-5-5` (about 40x cheaper per token) and compare the answer quality on your own tickets before switching for good.

The app also turns on Anthropic's **refusal fallback**: if the model declines a request for safety reasons, the API automatically retries on a suitable fallback model in the same call.
