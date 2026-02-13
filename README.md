# LilChillWave Verification Bot (discord.js v14)

A production-ready Discord bot that provides a secure `!verify @user` workflow with role swapping and a welcome embed.

## Features

- Prefix command: `!verify @user` (prefix configurable via `.env`)
- Permission gate: only members with **Manage Roles** can run the command
- Targets the **first mentioned member** only
- Role swap behavior:
  - Adds `VERIFIED_ROLE_ID`
  - Removes `UNVERIFIED_ROLE_ID` (if present)
- Sends success confirmation in the same channel
- Sends welcome message in `WELCOME_CHANNEL_ID` with:
  - User mention (ping)
  - GIF in an embed image (URL is not shown as plain text)
- Clear role-permission and hierarchy error feedback
- Environment-based configuration with no hardcoded token

---

## Project Structure

```text
lilchillwave-verification-bot/
├── .env.example
├── .gitignore
├── package.json
├── README.md
└── src/
    └── index.js
```

---

## Prerequisites

- Node.js **18.17+** (or newer LTS)
- A Discord bot application in the [Discord Developer Portal](https://discord.com/developers/applications)
- Bot added to your server with proper permissions/intents

---

## Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Create environment file**

   ```bash
   cp .env.example .env
   ```

3. **Fill in `.env`**

   ```env
   BOT_TOKEN=your_bot_token_here
   PREFIX=!
   VERIFIED_ROLE_ID=1467851366436176085
   UNVERIFIED_ROLE_ID=1471243773269905614
   WELCOME_CHANNEL_ID=1469773335037739018
   GIF_URL=https://media.tenor.com/9o8qf8Jb5tQAAAAC/luffy-wano-one-piece.gif
   ```

4. **Run the bot**

   ```bash
   npm start
   ```

   > This project uses Node's built-in `--env-file` flag, so you do **not** need `dotenv` installed separately.

5. **Use the command**

   ```text
   !verify @user
   ```

---

## Required Bot Intents

Enable these in your bot settings (Developer Portal):

- **SERVER MEMBERS INTENT** (Privileged)
- **MESSAGE CONTENT INTENT** (Privileged)

The bot also uses:
- Guilds
- Guild Messages

---

## Invite Link Permissions

When generating your OAuth2 invite URL, include at least these **Bot Permissions**:

- View Channels
- Send Messages
- Embed Links
- Read Message History
- Manage Roles

You can use this URL template (replace `CLIENT_ID`):

```text
https://discord.com/api/oauth2/authorize?client_id=CLIENT_ID&permissions=268438544&scope=bot%20applications.commands
```

> `268438544` includes the minimum common set used by this bot (adjust if your server policy requires more/less).

---

## Role Hierarchy (Critical)

Discord enforces role hierarchy. For verification to work:

1. Bot role must have **Manage Roles** permission.
2. Bot’s **highest role must be above**:
   - Verified role (`VERIFIED_ROLE_ID`)
   - Unverified role (`UNVERIFIED_ROLE_ID`)
   - Any member being verified (their highest role)

If hierarchy is wrong, the bot will send a clear error explaining what to fix.

---

## Scripts

- `npm start` → run bot
- `npm run dev` → run with Node watch mode
- `npm run check` → syntax check for `src/index.js`

---

## Security Notes

- Never commit `.env`
- Keep `BOT_TOKEN` secret and rotate if leaked
- This project reads all secrets from environment variables

---

## Production Notes

- Logs are printed to stdout/stderr for easy container hosting
- Command handling is defensive and validates all critical configuration
- Permission and hierarchy failures are explicitly handled


---

## Troubleshooting

### Error: `Cannot find module 'dotenv'`

If you saw:

```text
Error: Cannot find module 'dotenv'
```

Use this checklist:

1. Ensure you are in the project root (same folder as `package.json`).
2. Run install again:

   ```bash
   npm install
   ```

3. Start with:

   ```bash
   npm start
   ```

This repository now uses Node's built-in `.env` loading (`--env-file=.env`), so `dotenv` is no longer required as a dependency.

### Error: `Cannot find module 'discord.js'`

That means dependencies are not installed in this folder. Run:

```bash
npm install
```

### Node version

Use Node **18.17+** (Node 20 LTS recommended).

### `!verify @user` does nothing

Use this exact checklist:

1. Confirm the bot is online and you see startup logs, including:
   - `[READY] Logged in as ...`
   - `[CONFIG] Command prefix set to: "!"` (or your chosen prefix)
2. Verify your `.env` prefix matches what you type:
   - `PREFIX=!` means command is `!verify @user`
3. In Discord Developer Portal, make sure **MESSAGE CONTENT INTENT** is enabled.
   - If this is off, prefix commands can appear to do nothing.
4. Ensure the command is run in a **server text channel** (not DMs).
5. Make sure you actually mention a user (`@user`) and not plain text.
6. Ensure **you** have `Manage Roles`; otherwise bot will reject command with an error message.
7. Ensure the bot can send messages in that channel (View Channel + Send Messages).
