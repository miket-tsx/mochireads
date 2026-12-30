import { describe, expect, it } from 'vitest';
import { truncate } from '../src/utils/text.js';

describe('text helpers', () => {
  it('truncates descriptions without leaving whitespace', () =>
    expect(truncate('  A very long synopsis with lots of words  ', 16)).toBe('A very long syn…'));
});
