import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

describe('configuration', () => {
  it('validates and applies safe defaults', () => {
    const config = loadConfig({ DISCORD_TOKEN: 'token', DISCORD_CLIENT_ID: 'client' });
    expect(config.CHECK_INTERVAL_MINUTES).toBe(30);
    expect(config.EMOJI_UPLOAD).toBe(false);
  });
  it('rejects missing Discord credentials', () => {
    expect(() => loadConfig({})).toThrow('DISCORD_TOKEN');
  });
});
