import { REST, Routes, SlashCommandBuilder, type Client } from 'discord.js';
import { existsSync, readFileSync } from 'node:fs';
import type { Config } from '../config.js';
import type { Logger } from 'pino';

export const commands = [
  new SlashCommandBuilder()
    .setName('read')
    .setDescription('Discover and track manga, manhwa, and manhua')
    .addSubcommand((command) =>
      command
        .setName('search')
        .setDescription('Search for a title')
        .addStringOption((option) => option.setName('title').setDescription('Title to search for').setRequired(true))
    )
    .addSubcommand((command) =>
      command
        .setName('track')
        .setDescription('Track a title by name')
        .addStringOption((option) => option.setName('title').setDescription('Title to track').setRequired(true))
    )
    .addSubcommand((command) => command.setName('library').setDescription('Open your reading library'))
    .addSubcommand((command) => command.setName('recommend').setDescription('Get a recommendation'))
    .addSubcommand((command) =>
      command
        .setName('update')
        .setDescription('Update your current chapter')
        .addStringOption((option) => option.setName('title').setDescription('Title').setRequired(true))
        .addStringOption((option) => option.setName('chapter').setDescription('Chapter number').setRequired(true))
    )
    .addSubcommand((command) =>
      command
        .setName('untrack')
        .setDescription('Remove a title from your library')
        .addStringOption((option) => option.setName('title').setDescription('Title').setRequired(true))
    )
    .addSubcommand((command) => command.setName('reminders').setDescription('Show or configure chapter reminders'))
    .addSubcommand((command) => command.setName('daily').setDescription('Get today’s recommendation'))
].map((command) => command.toJSON());

export async function registerCommands(client: Client<true>, config: Config, logger: Logger): Promise<void> {
  const rest = new REST({ version: '10' }).setToken(config.DISCORD_TOKEN);
  const commandGuildId = config.DISCORD_DEV_GUILD_ID ?? config.EMOJI_GUILD_ID;
  const route = commandGuildId
    ? Routes.applicationGuildCommands(config.DISCORD_CLIENT_ID, commandGuildId)
    : Routes.applicationCommands(config.DISCORD_CLIENT_ID);
  await rest.put(route, { body: commands });
  if (commandGuildId) {
    // Older builds may have registered the same command globally. Remove that
    // copy so Discord does not show both a global and guild `/read` command.
    await rest.put(Routes.applicationCommands(config.DISCORD_CLIENT_ID), { body: [] });
  }
  logger.info({ count: commands.length, guild: commandGuildId ?? 'global' }, 'Registered slash commands');
  if (existsSync(config.BOT_ICON_PATH)) {
    try {
      await client.application.edit({ icon: readFileSync(config.BOT_ICON_PATH) });
      logger.info('Updated the MochiReads application icon');
    } catch (error) {
      logger.warn({ error }, 'Could not update the application icon');
    }
  }
}
