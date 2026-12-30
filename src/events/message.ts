import { EmbedBuilder, type Message } from 'discord.js';

const GITHUB_URL = 'https://github.com/miket-tsx/mochireads';

export async function handleMessage(message: Message): Promise<void> {
  if (message.author.bot || !message.client.user) return;

  const mentionPattern = new RegExp(`<@!?${message.client.user.id}>`);
  if (!mentionPattern.test(message.content)) return;

  const embed = new EmbedBuilder()
    .setColor(0x80dbdf)
    .setTitle('🍡 MochiReads')
    .setDescription(
      'Your cozy companion for discovering manga, manhwa, and manhua. Search titles, track your reading progress, and get notified when new chapters drop.'
    )
    .addFields(
      { name: 'What I can do', value: '`/read search` · `/read track` · `/read library` · `/read recommend`', inline: false },
      { name: 'Developer', value: 'Mikey.js', inline: true },
      { name: 'Source code', value: `[View MochiReads on GitHub](${GITHUB_URL})`, inline: true }
    )
    .setFooter({ text: 'Use /read to start exploring.' });

  await message.reply({
    content: '🍡 MochiReads · manga, manhwa & manhua discovery, tracking, and chapter alerts.',
    embeds: [embed],
    allowedMentions: { repliedUser: false }
  });
}
