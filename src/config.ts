import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  DISCORD_TOKEN: z.string().min(1),
  DISCORD_CLIENT_ID: z.string().min(1),
  DISCORD_DEV_GUILD_ID: z.string().optional(),
  DATABASE_PATH: z.string().default('./data/mochireads.db'),
  BOT_TIMEZONE: z.string().default('UTC'),
  CHECK_INTERVAL_MINUTES: z.coerce.number().int().min(5).default(30),
  DAILY_RECOMMENDATION_HOUR: z.coerce.number().int().min(0).max(23).default(9),
  DEFAULT_CHAPTER_LANGUAGE: z.string().default('en'),
  EMOJI_UPLOAD: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  EMOJIS_ZIP: z.string().default('./assets/Emojis.zip'),
  EMOJI_GUILD_ID: z.string().optional(),
  BOT_ICON_PATH: z.string().default('./assets/mochireads.png'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info')
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    const details = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new Error(`Invalid environment: ${details}`);
  }
  return result.data;
}
