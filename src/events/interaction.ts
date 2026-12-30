import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Interaction,
  type StringSelectMenuInteraction
} from 'discord.js';
import type { Logger } from 'pino';
import type { AniListClient } from '../sources/anilist.js';
import type { MangaDexClient } from '../sources/mangadex.js';
import type { Database } from '../services/database.js';
import type { EmojiService } from '../services/emojis.js';
import { getRecommendation } from '../services/recommendations.js';
import { libraryEmbed, mediaEmbed, recommendationEmbed } from '../ui/theme.js';
import type { Media } from '../types.js';

interface Deps {
  database: Database;
  mangaDex: MangaDexClient;
  aniList: AniListClient;
  emojis: EmojiService;
  logger: Logger;
}

export async function handleInteraction(interaction: Interaction, deps: Deps): Promise<void> {
  try {
    if (interaction.isChatInputCommand() && interaction.commandName === 'read') await handleRead(interaction, deps);
    else if (interaction.isButton()) await handleButton(interaction, deps);
    else if (interaction.isStringSelectMenu()) await handleSelect(interaction, deps);
  } catch (error) {
    deps.logger.error({ error, userId: interaction.user.id }, 'Interaction failed');
    if (!interaction.isRepliable()) return;
    const message = { content: '🍡 MochiReads hit a small snag. Your library is safe—please try again.', ephemeral: true };
    if (interaction.replied || interaction.deferred) await interaction.followUp(message);
    else await interaction.reply(message);
  }
}

async function handleRead(interaction: ChatInputCommandInteraction, deps: Deps): Promise<void> {
  const subcommand = interaction.options.getSubcommand();
  if (subcommand === 'library') {
    await interaction.reply({
      embeds: [
        libraryEmbed(deps.database.list(interaction.user.id, interaction.guildId ?? 'dm'), interaction.user.displayName, deps.emojis)
      ],
      ephemeral: true
    });
    return;
  }
  if (subcommand === 'reminders') {
    const guildId = interaction.guildId ?? 'dm';
    deps.database.setReminder({ userId: interaction.user.id, guildId, channelId: interaction.channelId, kind: 'chapter', enabled: true });
    deps.database.setReminder({ userId: interaction.user.id, guildId, channelId: interaction.channelId, kind: 'daily', enabled: true });
    await interaction.reply({
      content:
        '🔔 Reminders are on for this channel. I’ll post new chapter alerts for your tracked titles and one daily recommendation. Run `/read reminders` here again any time you want to refresh the delivery channel.',
      ephemeral: true
    });
    return;
  }
  await interaction.deferReply({ ephemeral: subcommand !== 'search' });
  if (subcommand === 'search' || subcommand === 'track' || subcommand === 'untrack' || subcommand === 'update') {
    const title = interaction.options.getString('title', true);
    const results = await search(deps, title);
    if (!results.length) {
      await interaction.editReply('🔎 I couldn’t find that title. Try fewer words or an alternate title.');
      return;
    }
    const media = results[0];
    if (!media) {
      await interaction.editReply('🔎 I couldn’t find that title. Try fewer words or an alternate title.');
      return;
    }
    if (subcommand === 'track' && media.source === 'anilist') {
      const releaseMatch = (await deps.mangaDex.search(media.title))[0];
      if (releaseMatch) media.releaseSourceId = releaseMatch.sourceId;
    }
    deps.database.saveMedia(media);
    if (subcommand === 'search') {
      for (const result of results.slice(0, 5)) deps.database.saveMedia(result);
      await interaction.editReply({ embeds: [mediaEmbed(media, deps.emojis)], components: [searchButtons(results), titleButtons(media)] });
      return;
    }
    const guildId = interaction.guildId ?? 'dm';
    if (subcommand === 'track') {
      deps.database.track(interaction.user.id, guildId, media);
      deps.database.setReminder({ userId: interaction.user.id, guildId, channelId: interaction.channelId, kind: 'chapter', enabled: true });
      await interaction.editReply({
        content: `📖 Added **${media.title}** to your Reading list. I’ll let you know when new chapters arrive.`,
        embeds: [
          mediaEmbed(
            media,
            deps.emojis,
            deps.database.list(interaction.user.id, guildId).find((item) => item.media.id === media.id)
          )
        ]
      });
      return;
    }
    if (subcommand === 'untrack') {
      deps.database.untrack(interaction.user.id, guildId, media.id);
      await interaction.editReply(`Removed **${media.title}** from your library.`);
      return;
    }
    deps.database.updateProgress(interaction.user.id, guildId, media.id, interaction.options.getString('chapter', true));
    await interaction.editReply(`✨ Updated **${media.title}** to chapter **${interaction.options.getString('chapter', true)}**.`);
    return;
  }
  if (subcommand === 'recommend' || subcommand === 'daily') {
    const recommendation = await getRecommendation(deps.aniList, deps.database, interaction.user.id, interaction.guildId ?? 'dm');
    await interaction.editReply(
      recommendation
        ? { embeds: [recommendationEmbed(recommendation, deps.emojis)], components: [titleButtons(recommendation.media)] }
        : 'I couldn’t find a fresh recommendation right now. Try again later.'
    );
  }
}

async function search(deps: Deps, title: string): Promise<Media[]> {
  const ani = await deps.aniList.search(title);
  if (ani.length) return ani;
  return deps.mangaDex.search(title);
}
function titleButtons(media: Media): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`track:${media.id}`).setLabel('Track').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`details:${media.id}`).setLabel('Details').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`close:${media.id}`).setLabel('Close').setStyle(ButtonStyle.Secondary)
  );
}

function searchButtons(results: Media[]): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    ...results.slice(0, 5).map((media, index) =>
      new ButtonBuilder()
        .setCustomId(`pick:${media.id}`)
        .setLabel(`${index + 1}. ${media.title.slice(0, 70)}`)
        .setStyle(ButtonStyle.Secondary)
    )
  );
}

async function handleButton(interaction: ButtonInteraction, deps: Deps): Promise<void> {
  const [action, ...parts] = interaction.customId.split(':');
  if (!action) return;
  if (action === 'close') {
    await interaction.update({ content: 'Closed.', embeds: [], components: [] });
    return;
  }
  const mediaId = parts.join(':');
  const media = await findMedia(deps, mediaId);
  if (!media) {
    await interaction.reply({ content: 'That title is no longer available. Please search again.', ephemeral: true });
    return;
  }
  if (action === 'pick') {
    await interaction.update({ embeds: [mediaEmbed(media, deps.emojis)], components: [titleButtons(media)] });
    return;
  }
  if (action === 'track') {
    deps.database.track(interaction.user.id, interaction.guildId ?? 'dm', media);
    await interaction.reply({ content: `📖 Added **${media.title}** to your Reading list.`, ephemeral: true });
    return;
  }
  if (action === 'details') {
    await interaction.reply({
      embeds: [
        mediaEmbed(
          media,
          deps.emojis,
          deps.database.list(interaction.user.id, interaction.guildId ?? 'dm').find((item) => item.media.id === media.id)
        )
      ],
      ephemeral: true
    });
  }
}
async function handleSelect(interaction: StringSelectMenuInteraction, deps: Deps): Promise<void> {
  void interaction;
  void deps;
}
async function findMedia(deps: Deps, id: string): Promise<Media | null> {
  const stored = deps.database.getMedia(id);
  if (stored) return stored;
  const [source, ...rest] = id.split(':');
  const sourceId = rest.join(':');
  if (!source || !sourceId) return null;
  const result = source === 'mangadex' ? await deps.mangaDex.search(sourceId) : await deps.aniList.search(sourceId);
  return result.find((item) => item.id === id) ?? result[0] ?? null;
}
