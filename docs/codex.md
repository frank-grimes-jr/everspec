# Everspec in Codex

Everspec works in [Codex](https://developers.openai.com/codex) the same way it works in Claude Code: the same skill, scripts and map, on your own ChatGPT sign-in. There are no API keys to set up.

## What you need

- Codex: the desktop app or the CLI, signed in with your ChatGPT account.
- [Node.js](https://nodejs.org) 24 or newer for the full app and project commands. Standalone maps support Node.js 18 or newer.

## Install

In Codex, open **Plugins**, choose **Add a marketplace**, enter `frank-grimes-jr/everspec` and install **Everspec**. You can also use the CLI.

```sh
codex plugin marketplace add frank-grimes-jr/everspec
codex plugin add everspec@everspec
```

Start a new chat to use the skill. For local edits, use the [local marketplace](#trying-a-working-copy). The [standalone visualizer](../README.md#quick-start) works without a plugin.

## Make your first map

Open your project in Codex and ask in plain words:

> Draw a map of this codebase

To call the skill by name, type `$everspec`. Everything after that is the same as in Claude Code ([Getting started](getting-started.md#make-your-first-map)): Codex scans the code, describes every part, file and web request, builds the map and opens it. Later, "update the map" re-reads only what changed.

The viewer starts locally with Ask disabled. To reopen an existing map, run `node everspec/serve.mjs` or open `everspec/index.html`.

## Asking questions on the map

When enabled, the map's Ask bar runs your own Codex on your computer: `codex exec` in Codex's **read-only** sandbox, in your project folder, with your ChatGPT sign-in. It reads the map and your source to answer, and can't change any files. These runs aren't saved to your Codex history; a follow-up question brings the last few questions and answers along instead.

To enable only this engine, run

```bash
node everspec/serve.mjs --engine codex
```

It finds `codex` on your PATH, and on Windows the CLI that comes with the Codex desktop app. If yours is somewhere else, pass `--codex /path/to/codex`. `--model <name>` picks the model; otherwise your Codex settings decide.

## What's different from Claude Code

- **No notes file.** In Claude Code, Everspec can keep a short note in `CLAUDE.local.md` (personal and never committed, and only if you say yes) that points future sessions at the map. Codex has no personal, uncommitted equivalent (`AGENTS.md` is shared with your team), so in Codex Everspec leaves your project's notes alone.
- **No Claude app.** Publishing the map to the Claude app is a Claude feature. In Codex the map opens in your browser, served from your computer.
- **When Codex is enabled in the viewer.** The Health panel's ready-made fix prompts are for pasting into Codex. On a [blueprint](getting-started.md#plan-something-you-havent-built-yet), the same goes for **Build this with Codex**, and the Ask bar's **Change** switch runs Codex in its read-only sandbox too: Codex replies with the updated plan, and the map's server saves it.

## Update or remove it

In the app, open **Plugins**, find the Everspec marketplace and choose **Upgrade** to get the latest version, or **Remove marketplace** to take it out. From a terminal:

```bash
codex plugin marketplace upgrade everspec
codex plugin add everspec@everspec
```

```bash
codex plugin remove everspec@everspec
codex plugin marketplace remove everspec
```

Your maps stay in each project's `everspec/` folder until you delete them.

## Trying a working copy

Point Codex at your local clone instead of GitHub:

```bash
codex plugin marketplace add /path/to/everspec
codex plugin add everspec@everspec
```

Codex copies a local plugin into its cache when you add it (unlike Claude Code, which runs a local plugin straight from the folder). After you change the plugin, run `codex plugin add everspec@everspec` again and start a new session.

## Opening Everspec from an agent

Ask Codex to check Everspec status before it starts work. The [CLI guide](../skills/everspec/references/project-cli.md) covers interactive launch, headless discovery, version checks and reporting real agent activity. A plugin provides instructions and discovery. You can also run the same commands from any terminal.

For a local development checkout, point `EVERSPEC_HOME` at its absolute path in the environment used to start Codex. An updated plugin will then discover the checkout's commands and launch its UI, including changes between plugin releases. Alternatively call the checkout's `tools/everspec.mjs` directly. An old cached plugin needs a one-time update to learn discovery. A running session that never invokes Everspec won't automatically receive changes.
