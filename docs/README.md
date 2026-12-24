# Everspec documentation

[Start the local AI-DLC visualizer](../README.md#quick-start) or [edit its workflow](../README.md#make-it-yours). These guides also cover the optional code mapping tools.

**Design proposal** · [Everspec as an AI-native development interface](ai-native/plan.md) includes a [local preview](ai-native/preview.html) of component prompts, AI behavior labels and verification at each revision. The preview uses simulated results. Open it from this checkout to use the shared [Build console](using-the-map.md#build-from-a-specification).

| Guide | What's in it |
|---|---|
| [Documentation as code](documentation.md) | Map guides to components, record decisions and check operating procedures before release |
| [Requirement coverage](requirements.md) | Trace criteria to their builders, reviewers, files and reported check results across both map views |
| [Independent verification](verification.md) | Run approved Node tests on build outputs, monitor changes and inspect the evidence behind each result |
| [Learn from a failure](follow-up.md) | Route unresolved cases, record decisions, verify improvements and reuse confirmed prevention steps |
| [Review skill updates](skill-updates.md) | Register team skills, inspect proposals, sign owner decisions and compare later executions |
| [Detect skill use](skill-attribution.md) | Connect local harness events once and see the skill versions associated with a verified build |
| [Getting started](getting-started.md) | Installing, making your first map, keeping it updated, planning an app before it exists, updating and removing the plugin |
| [Everspec in Codex](codex.md) | Installing and using Everspec in Codex, and what's different from Claude Code |
| [Using the map](using-the-map.md) | Every button, view, panel, shortcut and right-click menu, and what a blueprint adds |
| [Bring your own agent](ai-native/byoa.md) | Prepare a build or QA request, decide when to include a skill or plugin and review the proposal for direct execution |
| [How it works](how-it-works.md) | The pipeline from scan to map, how connections are found, how updates stay cheap, how blueprints are drawn and changed |
| [What's in your project](project-files.md) | Every file Everspec creates, which ones you can edit, and how it stays out of git |
| [Privacy and security](privacy-and-security.md) | What runs where, what leaves your machine, and how secrets are handled |
| [Is it safe to install?](is-it-safe.md) | Everything Everspec does on your computer, how a test enforces it, and how to verify your installed copy |
| [Troubleshooting](troubleshooting.md) | Common problems and how to fix them |
| [Running without an agent session](unattended.md) | Running Everspec in CI, in scripts or from your own tooling: unattended mode, results as JSON, exit codes and the workflow file |
| [Developing Everspec](development.md) | Repo layout, testing a local copy, releasing a new version |

New here? Start with [Getting started](getting-started.md).

The commands in these guides are written for a POSIX shell (macOS and Linux terminals, Git Bash or WSL on Windows). Most are plain `node …` or `claude …` commands that work the same in Windows PowerShell, with paths in quotes. Where they differ: set a variable for the session with `$env:EVERSPEC_UNATTENDED = "1"` instead of `export EVERSPEC_UNATTENDED=1`, use it as `$S` after `$S = "C:\path\to\everspec\skills\everspec"` instead of `S=…`, and run two commands one after the other with `;` (or `a; if ($?) { b }` to stop when the first fails) instead of `&&`.

Everspec is mainly for mapping code you already have, and every guide is written for that. It can also draw a **blueprint**, a map planned from a PRD or spec before the code exists: see [Plan something you haven't built yet](getting-started.md#plan-something-you-havent-built-yet), [Blueprints on the map](using-the-map.md#blueprints) and [how blueprints work](how-it-works.md#blueprints).
