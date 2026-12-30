# simonhud

Minimal statusline for [Claude Code](https://docs.claude.com/en/docs/claude-code/statusline). One TypeScript file, no runtime dependencies, no network calls.

```
[Op·tes·h] 8% |simonhud (main*) |3% (3.6h) |67% (4.6d)
```

| Segment | Meaning |
|---|---|
| `[Op·tes·h]` | Model name without its version number (Opus → Op, Fable → Fa, Sonnet → So), plus the profile label from `CLAUDE_CONFIG_DIR` (see below), plus the effort level: `l` low, `m` medium, `h` high, `x` xhigh, `M` max (hidden when the model has no effort setting) |
| `8%` | Context window used |
| `simonhud (main*)` | Working directory name, git branch (first 8 chars), `*` when the tree is dirty |
| `3% (3.6h)` | 5-hour usage limit, time until reset |
| `67% (4.6d)` | 7-day usage limit, time until reset |

Everything comes from the JSON Claude Code pipes to the statusline on stdin. The only extra work is one `git status` call (1s timeout) for the branch.

## Install

Requires [Bun](https://bun.sh) or Node 22.21+ (Node runs the `.ts` file directly via native type stripping). Bun starts about twice as fast, which matters for a command that runs on every refresh.

```sh
git clone https://github.com/SimonRen/simonhud.git
```

Add to `~/.claude/settings.json` (or `$CLAUDE_CONFIG_DIR/settings.json`), using absolute paths:

```json
{
  "statusLine": {
    "type": "command",
    "command": "/path/to/bun /path/to/simonhud/hud.ts"
  }
}
```

## Profile label

When `CLAUDE_CONFIG_DIR` is set, its directory name is shown next to the model, with a leading `.claude-` or `claude-` removed:

| `CLAUDE_CONFIG_DIR` | Label |
|---|---|
| unset or `~/.claude` | none |
| `~/.claude-tes` | `tes` |
| `~/claude-work` | `work` |
| `~/other` | `other` |

Usage limits are reported by Claude Code for whichever account that config dir is logged into, so each profile shows its own numbers.

## Usage limits

Claude Code includes `rate_limits` in the statusline input for subscription accounts, starting after the first response of a session. Until then, and for API-key, Bedrock or Vertex sessions, the two usage segments are hidden.

## Colors

| Segment | Normal | Warning | Critical |
|---|---|---|---|
| Context | green | yellow at 70% | red at 85% |
| Usage | bright blue | bright magenta at 75% | red at 90% |

## Development

```sh
npm install      # TypeScript + @types/node, only for type checking
npm test         # node --test
npm run check    # tsc --strict
```

Try it by hand:

```sh
echo '{"model":{"display_name":"Opus 5.5"},"cwd":"'"$PWD"'","context_window":{"used_percentage":42}}' | node hud.ts
```

## Credits

Look and thresholds follow [claude-hud](https://github.com/jarrodwatts/claude-hud) by Jarrod Watts.

## License

[MIT](LICENSE)
