import { REST, Routes } from 'discord.js';
import { loadConfig } from './config.js';
import { commands } from './events/ready.js';

const config = loadConfig();
const rest = new REST({ version: '10' }).setToken(config.DISCORD_TOKEN);
const route = config.DISCORD_DEV_GUILD_ID
  ? Routes.applicationGuildCommands(config.DISCORD_CLIENT_ID, config.DISCORD_DEV_GUILD_ID)
  : Routes.applicationCommands(config.DISCORD_CLIENT_ID);
await rest.put(route, { body: commands });
console.log(`Registered ${commands.length} MochiReads commands.`);
