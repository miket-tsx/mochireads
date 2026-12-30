# MochiReads

MochiReads is a warm, polished Discord reading companion for manga, manhwa,
and manhua. It searches real catalogues, gives spoiler-light recommendations,
keeps a private reading library, and alerts readers when chapters appear.

**Developer:** Mikey.js

The visual language is built around **#80DBDF** with soft, compact embeds and
text alongside every emoji for accessibility.

## Features

- `/read search` with AniList metadata and MangaDex fallback
- `/read track`, `/read untrack`, `/read update`, and `/read library`
- Per-title chapter alerts with quiet, non-judgmental copy
- Scheduled MangaDex chapter polling with deduplication
- `/read recommend` and `/read daily` recommendations from AniList trending data
- Banner art, cover art, synopsis, type, status, genres, and links in embeds
- Optional custom emoji upload from `assets/Emojis.zip`
- SQLite persistence with WAL mode and graceful shutdown
- Typed TypeScript, schema-validated environment, structured logs, Docker, and tests

## Data sources

MochiReads uses AniList for metadata/discovery and MangaDex for release feeds.
It stores provider IDs and links users back to the source. It does not host or
link to manga pages or downloads. Respect each provider's terms, attribution
requirements, and rate limits before operating a public bot.

## Setup

1. Create a Discord application and bot at the [Developer Portal](https://discord.com/developers/applications).
2. Copy `.env.example` to `.env` and set `DISCORD_TOKEN` and `DISCORD_CLIENT_ID`.
3. Install and build:

```bash
npm install
npm run build
npm run register
npm start
```

For fast command iteration, set `DISCORD_DEV_GUILD_ID`; guild commands update
immediately. If it is omitted, MochiReads uses `EMOJI_GUILD_ID` for immediate
registration. Keep the bot token private.

Mentioning the bot produces a short introduction with the project link. Enable
the **Message Content Intent** in the Developer Portal for this feature.

### Custom emoji upload

`assets/Emojis.zip` and `assets/mochireads.png` are included fallback assets.
Replace them with final artwork if desired, then set:

```env
EMOJI_UPLOAD=true
EMOJIS_ZIP=./assets/Emojis.zip
EMOJI_GUILD_ID=your-home-guild-id
BOT_ICON_PATH=./assets/mochireads.png
```

The bot needs **Manage Expressions** to upload emojis. Set `EMOJI_GUILD_ID` to
the bot's home/asset guild to upload there only. Discord does not provide a
global emoji inventory owned by a bot account; custom emojis belong to guilds.
Existing emoji names are reused instead of duplicated. The UI falls back to
Unicode when a server does not have the custom emoji.

## Development

```bash
npm run dev
npm run typecheck
npm test
npm run lint
npm run format
```

MochiReads is intentionally built as a small, readable service: Discord event
handlers call domain services, providers are isolated behind source clients,
and all durable state lives behind `Database`.
