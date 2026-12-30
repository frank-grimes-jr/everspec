# Everspec documentation

[Start Everspec locally](../README.md#quick-start) and choose **Explore demo** for sample work, or create a project and name your first release.

## Follow one feature

1. **Plan** the [outcome and release scope](project-console.md#plan-a-release). Define what should change for a user.
2. **Trace** the [assignment](project-console.md#agent-command-center) and [check the result](project-console.md#validate-a-running-app). Record user evidence separately.
3. **Improve** the next attempt. [Inspect local suggestions](observer.md), [ask your own agent for a review](intelligence-agent.md) or [take a reviewed change into your product](intelligence.md#bring-it-into-the-product).

## Choose a starting point

| Goal | Start here |
| --- | --- |
| Plan and compare releases | [Create a project](getting-started.md) and [plan a release](project-console.md#plan-a-release) |
| Understand the progress colors | [Follow a support desk feature](project-console.md#follow-a-feature-from-plan-to-evidence) and [read progress](project-console.md#read-progress) |
| Work with an existing codebase | [Map the code](getting-started.md#make-your-first-map) or [inspect GitHub changes](project-console.md#inspect-a-commit) |
| Give a coding agent a specific task | [Scope a build or QA handoff](project-console.md#plan-a-release) |
| Track assignments across coding tools | [Agent Command Center](project-console.md#agent-command-center) and [adapter setup](project-console.md#connect-a-harness) |
| Understand the Observer, its inputs and limits | [What is the Observer?](observer.md) |
| Run a review with your own harness | [Intelligence Agent](intelligence-agent.md) |
| Assess release risk and evaluate a workflow, model output or agent action | [Quality Engineer](quality-engineer.md) |
| Review suggested skills and agents and prepare a product PR | [Everspec Intelligence](intelligence.md) |
| Review events or correct an activity record | [History and rollback](project-console.md#protect-and-restore-history) |
| Investigate a failed check | [Validate a local app](project-console.md#validate-a-running-app) or [inspect independent test evidence](verification.md) |
| Find or restore a project | [Saved files](project-files.md#launcher-projects) and [troubleshooting](troubleshooting.md#project-launcher) |

## Reference guides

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

The [AI-native interface proposal](ai-native/plan.md) and its [simulated preview](ai-native/preview.html) describe design experiments. Use the [project console guide](project-console.md) for the working launcher.

The commands in these guides are written for a POSIX shell (macOS and Linux terminals, Git Bash or WSL on Windows). Most are plain `node …` or `claude …` commands that work the same in Windows PowerShell, with paths in quotes. Where they differ: set a variable for the session with `$env:EVERSPEC_UNATTENDED = "1"` instead of `export EVERSPEC_UNATTENDED=1`, use it as `$S` after `$S = "C:\path\to\everspec\skills\everspec"` instead of `S=…`, and run two commands one after the other with `;` (or `a; if ($?) { b }` to stop when the first fails) instead of `&&`.

For a technical plan before code exists, see [Plan something you haven't built yet](getting-started.md#plan-something-you-havent-built-yet), [Blueprints on the map](using-the-map.md#blueprints) and [How blueprints work](how-it-works.md#blueprints).
