#!/usr/bin/env node
// Claude Code statusline: [model·profile·effort] context |project (branch*) |5h usage |7d usage
import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';

type Window = { used_percentage?: number | null; resets_at?: number | null } | null;
export type Input = {
  model?: { id?: string; display_name?: string };
  effort?: { level?: string };
  cwd?: string;
  context_window?: {
    context_window_size?: number;
    used_percentage?: number | null;
    current_usage?: { input_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number } | null;
  };
  rate_limits?: { five_hour?: Window; seven_day?: Window } | null;
};

const RESET = '\x1b[0m';
const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const MAGENTA = '\x1b[35m';
const CYAN = '\x1b[36m';
const BRIGHT_BLUE = '\x1b[94m';
const BRIGHT_MAGENTA = '\x1b[95m';

const paint = (color: string, text: string) => `${color}${text}${RESET}`;
const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);


// CLAUDE_CONFIG_DIR=~/.claude-tes → "tes"; unset or plain ~/.claude → no label.
export function profileLabel(configDir: string | undefined): string {
  const name = basename(configDir?.trim().replace(/[/\\]+$/, '') ?? '');
  return name === '.claude' ? '' : name.replace(/^\.?claude-/, '');
}

export function contextPercent(cw: Input['context_window']): number {
  if (isNum(cw?.used_percentage)) return clamp(cw.used_percentage);
  const size = cw?.context_window_size ?? 0;
  const u = cw?.current_usage;
  const tokens = (u?.input_tokens ?? 0) + (u?.cache_creation_input_tokens ?? 0) + (u?.cache_read_input_tokens ?? 0);
  return size > 0 ? clamp((tokens / size) * 100) : 0;
}

export function formatReset(resetsAt: number | null | undefined, now: number): string {
  if (!isNum(resetsAt)) return '';
  const mins = (resetsAt * 1000 - now) / 60000;
  if (mins <= 0) return '';
  if (mins < 60) return `${Math.ceil(mins)}m`;
  const hours = mins / 60;
  return hours >= 24 ? `${(hours / 24).toFixed(1)}d` : `${hours.toFixed(1)}h`;
}

function usage(w: Window | undefined, now: number): string | null {
  if (!isNum(w?.used_percentage)) return null;
  const pct = clamp(w.used_percentage);
  const color = pct >= 90 ? RED : pct >= 75 ? BRIGHT_MAGENTA : BRIGHT_BLUE;
  const reset = formatReset(w.resets_at, now);
  return paint(color, reset ? `${pct}% (${reset})` : `${pct}%`);
}

// `## main...origin/main [ahead 1]` / `## No commits yet on main` → branch, plus any change line → dirty.
export function parseGitStatus(out: string): string {
  const [head = '', ...changes] = out.split('\n').filter(Boolean);
  const branch = head.replace(/^## (No commits yet on )?/, '').split('...')[0].split(' ')[0];
  return branch.slice(0, 8) + (changes.length ? '*' : '');
}

function gitBranch(cwd: string): string {
  try {
    const out = execFileSync('git', ['--no-optional-locks', 'status', '--porcelain', '--branch'], {
      cwd, encoding: 'utf8', timeout: 1000, stdio: ['ignore', 'pipe', 'ignore'],
    });
    return parseGitStatus(out);
  } catch {
    return '';
  }
}

export function render(input: Input, opts: { configDir?: string; now: number; git: (cwd: string) => string }): string {
  const model = (input.model?.display_name?.trim() || input.model?.id || 'Unknown').replace(/\s*\([^)]*context[^)]*\)/i, '').replace(/\s+\d+(\.\d+)*$/, '')
    .replace(/^(Opus|Fable|Sonnet)\b/, (m) => m.slice(0, 2));
  const label = profileLabel(opts.configDir);
  // low/medium/high/xhigh → first letter; max → "M" so it doesn't collide with medium.
  const level = input.effort?.level;
  const effort = level === 'max' ? 'M' : level?.[0];
  const ctx = contextPercent(input.context_window);
  const ctxColor = ctx >= 85 ? RED : ctx >= 70 ? YELLOW : GREEN;
  const parts = [`${paint(CYAN, `[${[model, label, effort].filter(Boolean).join('·')}]`)} ${paint(ctxColor, `${ctx}%`)}`];

  if (input.cwd) {
    const branch = opts.git(input.cwd);
    const project = paint(YELLOW, basename(input.cwd) || '/');
    parts.push(branch ? `${project} ${paint(MAGENTA, '(')}${paint(CYAN, branch)}${paint(MAGENTA, ')')}` : project);
  }

  for (const w of [input.rate_limits?.five_hour, input.rate_limits?.seven_day]) {
    const part = usage(w, opts.now);
    if (part) parts.push(part);
  }
  return parts.join(' |');
}

if (import.meta.main) {
  try {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    const input: Input = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    console.log(render(input, { configDir: process.env.CLAUDE_CONFIG_DIR, now: Date.now(), git: gitBranch }));
  } catch (e) {
    console.log(`[hud] ${e instanceof Error ? e.message : e}`);
  }
}
