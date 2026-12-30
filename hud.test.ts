import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contextPercent, formatReset, parseGitStatus, profileLabel, render } from './hud.ts';

const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '');

test('profileLabel trims claude prefixes and hides the default dir', () => {
  assert.equal(profileLabel(undefined), '');
  assert.equal(profileLabel('/Users/x/.claude'), '');
  assert.equal(profileLabel('/Users/x/.claude/'), '');
  assert.equal(profileLabel('/Users/x/.claude-tes'), 'tes');
  assert.equal(profileLabel('/Users/x/claude-work'), 'work');
  assert.equal(profileLabel('/Users/x/other'), 'other');
});

test('contextPercent prefers native percentage, falls back to tokens', () => {
  assert.equal(contextPercent({ used_percentage: 42.4 }), 42);
  assert.equal(contextPercent({ context_window_size: 200000, current_usage: { input_tokens: 40000, cache_read_input_tokens: 10000 } }), 25);
  assert.equal(contextPercent(undefined), 0);
});

test('formatReset uses the dominant unit', () => {
  const now = 1_000_000_000_000;
  const at = (ms: number) => (now + ms) / 1000;
  assert.equal(formatReset(at(30 * 60_000), now), '30m');
  assert.equal(formatReset(at(3.6 * 3600_000), now), '3.6h');
  assert.equal(formatReset(at(4.6 * 86400_000), now), '4.6d');
  assert.equal(formatReset(at(-1000), now), '');
  assert.equal(formatReset(null, now), '');
});

test('parseGitStatus reads branch and dirty marker', () => {
  assert.equal(parseGitStatus('## main...origin/main [ahead 1]\n'), 'main');
  assert.equal(parseGitStatus('## No commits yet on main\n?? .gitignore\n'), 'main*');
  assert.equal(parseGitStatus('## feat/x\n M a.ts\n'), 'feat/x*');
  assert.equal(parseGitStatus('## open-platform-run4\n M a.ts\n'), 'open-pla*');
});

test('render produces the full line', () => {
  const now = 1_000_000_000_000;
  const line = render(
    {
      model: { display_name: 'Opus 5.5 (1M context)' },
      cwd: '/Users/x/simonhud',
      context_window: { used_percentage: 0 },
      rate_limits: {
        five_hour: { used_percentage: 3, resets_at: (now + 3.6 * 3600_000) / 1000 },
        seven_day: { used_percentage: 67, resets_at: (now + 4.6 * 86400_000) / 1000 },
      },
    },
    { configDir: '/Users/x/.claude-tes', now, git: () => 'main*' },
  );
  assert.equal(strip(line), '[Op·tes] 0% |simonhud (main*) |3% (3.6h) |67% (4.6d)');
});

test('render abbreviates known model families', () => {
  const name = (display_name: string) => strip(render({ model: { display_name } }, { now: 0, git: () => '' }));
  assert.equal(name('Fable 5.2'), '[Fa] 0%');
  assert.equal(name('Haiku 5.5'), '[Haiku] 0%');
});

test('render shows effort as one letter, with max distinct from medium', () => {
  const tag = (level?: string, configDir?: string) =>
    strip(render({ model: { display_name: 'Opus 5.6' }, effort: level ? { level } : undefined }, { configDir, now: 0, git: () => '' }));
  assert.equal(tag('high', '/Users/x/.claude-sg'), '[Op·sg·h] 0%');
  assert.equal(tag(undefined, '/Users/x/.claude-sg'), '[Op·sg] 0%');
  assert.deepEqual(['low', 'medium', 'high', 'xhigh', 'max'].map((l) => tag(l)), ['l', 'm', 'h', 'x', 'M'].map((c) => `[Op·${c}] 0%`));
});

test('render omits usage when rate_limits are absent', () => {
  const line = render({ model: { display_name: 'Sonnet 5.5' }, cwd: '/tmp/p' }, { now: 0, git: () => '' });
  assert.equal(strip(line), '[So] 0% |p');
});
