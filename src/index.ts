import { Client, GatewayIntentBits, Partials } from 'discord.js';
import { loadConfig } from './config.js';
import { createLogger } from './utils/logger.js';
import { Database } from './services/database.js';
import { MangaDexClient } from './sources/mangadex.js';
import { AniListClient } from './sources/anilist.js';
import { EmojiService } from './services/emojis.js';
import { Scheduler } from './services/scheduler.js';
import { registerCommands } from './events/ready.js';
import { handleInteraction } from './events/interaction.js';
import { handleMessage } from './events/message.js';

const config = loadConfig();
const logger = createLogger(config.LOG_LEVEL);
const database = new Database(config.DATABASE_PATH);
const mangaDex = new MangaDexClient();
const aniList = new AniListClient();
const emojis = new EmojiService(config, logger);
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.MessageContent],
  partials: [Partials.Channel]
});

const scheduler = new Scheduler({ config, database, mangaDex, aniList, emojis, logger });

client.once('clientReady', async (readyClient) => {
  logger.info({ user: readyClient.user.tag }, 'MochiReads is online');
  await registerCommands(readyClient, config, logger);
  await emojis.prepare(readyClient);
  scheduler.start(readyClient);
});

client.on('interactionCreate', (interaction) => {
  void handleInteraction(interaction, { database, mangaDex, aniList, emojis, logger });
});

client.on('messageCreate', (message) => {
  void handleMessage(message).catch((error) => logger.error({ error }, 'Message handling failed'));
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Shutting down MochiReads');
  scheduler.stop();
  database.close();
  client.destroy();
  process.exit(0);
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

await client.login(config.DISCORD_TOKEN);
