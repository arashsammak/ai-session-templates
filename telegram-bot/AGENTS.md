# Telegram bot: instructions for the AI assistant

`bot.mjs` passes the owner's Telegram messages to Codex or Claude Code in one folder. Talk to the person in simple Persian and help them set it up.

## Short requests, and exactly what to do
- "Run it", «بات را روشن کن»: `npm start`. It runs in the background, prints whether it connected, and writes to `bot.log`. It must run **outside the sandbox**: it needs the internet and starts Codex itself. Request approval for that. Then reply with the bot's name and mode, one line.
- If it prints a six-digit code, tell the person to send that code to the bot in Telegram. That makes them the owner; no restart needed.
- «فایل تنظیمات را باز کن»: `npm run setup`, outside the sandbox. It opens `.env` in their text editor and creates it if missing.
- «خاموشش کن»: `npm stop`, also outside the sandbox. After any change to `.env`: stop, then start.
- If it fails, read its message and `bot.log`, not `.env`. "token is wrong": they paste it again. "Running elsewhere": close the other one.

## Setting up
1. Check `node -v` (20.11 or newer) and that `codex` (or `claude`) is installed and signed in.
2. They create the bot themselves in Telegram: @BotFather, `/newbot`, a name, then a username ending in `bot`.
3. `npm run setup` opens `.env`. **They paste the token in place of PASTE_TOKEN_HERE themselves and save.** Do not ask for it in chat, print it or read `.env` back.
4. `PROJECT_DIR` is `../wealth` by default. For another project, set it to that one folder. Never the home folder, and never a folder with passwords, keys or bank access.
5. Leave `ALLOWED_USER_ID` empty and run `npm start`. They send the code it prints to the bot, and it fills itself in.
6. Start with `MODE=read`. Change to `write` only if they ask, after explaining that the bot can then change files in that folder.

When asked to enable Telegram attachments, explain in simple Persian that write mode permits changes to project files. Treat the request as authorization to enable write mode. Set only MODE=write in the local .env, preserving the token and all other settings without displaying the file. Stop and start the bot. On a new installation, complete the setup steps above. No code change or extra package is needed.

In write mode the owner can send photos with captions and supported documents (see README.md). Codex receives images directly. The bot returns regular files from the per-turn outbox as Telegram attachments. Codex image generation requires the built-in image tool. Leave CODEX_MODEL and CODEX_EFFORT empty unless the owner wants overrides.

Do not remove the owner check, allow groups, or add full-access flags. Tests: `node --test test/bot.test.mjs`.
