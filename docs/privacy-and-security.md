# Privacy and security

For what the plugin installs, what stays optional and how to verify your copy, see [Is it safe to install?](is-it-safe.md).

[Automatic attribution](skill-attribution.md) requires explicit harness setup. Local callbacks may receive sensitive tool results and prompts. Everspec keeps only bounded attribution metadata. The optional session directory grants access to matching events appended during a turn. Protect the registry and its adjacent event state. Do not enable this on untrusted projects.

## What runs where

[Independent verification](verification.md) executes a trusted test plan in temporary directories. It records run metadata, paths, criterion text, result counts and fingerprints in the map and its private `.cache/verification/` folder. Raw logs and assertion payloads are discarded. Review downloaded evidence before sharing it. Treat tests and build modules as executable code with potential network access.

The optional [requirement coverage](requirements.md) manifest adds criterion text, builder and reviewer names, review notes, paths, reported results and digests to the local map. A Markdown evidence file under `docs/` with `<!-- everspec:local -->` opts into local preview. Shared HTML and artifacts omit the coverage data. A requirement handoff puts its ID and text in the request preview. Review that text before sharing.

The optional [documentation policy](documentation.md) names local inputs. A build hashes the declared files and directories, including ignored files inside those directories. Choose narrow paths and exclude secrets. Statuses, assessments, exceptions, decision titles, paths and drill environment labels enter the local graph. A Markdown file containing `<!-- everspec:local -->` also opts its text into the local preview. Secret masking is a precaution. Keep private data out of those fields and files.

Use **Export** to share a copy. Export and artifact creation omit the documentation report and previews. Other map content, including independently scanned files and infrastructure declarations, can still identify the project. Review the copy before sharing it.

| Part | Where it runs | What it sends |
|---|---|---|
| Scan, build, updates | your computer (Node.js) | nothing |
| Build button in offline starter mode | The current browser tab | On a served map the local server receives the mode and outcome. Optional log and patch downloads contain portions of the spec or project. |
| [My agent · manual handoff](using-the-map.md#use-your-own-agent) | The current browser tab | Nothing goes to an agent from Everspec. Copy and Save include the full preview, including any patch you chose to share. |
| Build button in implementation mode | The explicitly selected read-only CLI | Your accepted spec and the project context the CLI chooses to read may go to the engine provider. The UI shows activity summaries, decisions and a proposed diff. |
| Writing names and descriptions | Claude or Codex, through your session | the files it reads, the same as any other task you give it |
| The map | your browser | nothing. Its layout engine and fonts are bundled into the file, so it works offline |
| The map's server (`serve.mjs`) | your computer, listening on `127.0.0.1` only | nothing on its own |
| Asking questions (Claude Code CLI) | a `claude -p` session on your computer, with your account | your question, and the files Claude chooses to read |
| Asking questions (Codex) | a `codex exec` run on your computer, with your ChatGPT sign-in, not saved to your Codex history | your question, and the files Codex chooses to read |
| Changing a blueprint from the map | the same as asking questions, with Claude Code or Codex; the map's server then writes only the plan's files in `everspec/` | your request, and the files the AI chooses to read |
| Asking questions (Claude app) | your claude.ai account | the map (names, descriptions, structure), never your source code. Claude asks before publishing it there |
| Exporting a copy | your computer: the map's server writes one HTML file | nothing. You decide who gets the file. It holds the map, plus Health or recent work only if you tick them, and never your folder path, git remotes or source code |

The local viewer has no telemetry, signup form or account lookup. The [project console](project-console.md) sends repository and commit requests to GitHub on demand and runs explicit validation against local test apps. The [project folder](project-files.md#launcher-projects) stores the original spec, product plan, feature paths, outcome observations, repository name, test plan and latest completed validation summary in plain text. Keep credentials and customer data out of these fields. A feature handoff can include the product vision, scope, stories and repository paths. Review the preview before sending it to a provider. Health dismissals stay in the map folder or browser. The starter explicitly sets `--engine none`. For other maps, only an explicit `--engine` or `EVERSPEC_ENGINE` selection enables CLI discovery. A CLI path or build label alone does not enable it. The host app integration is restricted to an explicitly built `--artifact` copy.

The layout engine ([elkjs](https://github.com/kieler/elkjs) 0.9.3, EPL-2.0) and fonts (Inter and JetBrains Mono, SIL Open Font License) are bundled in `skills/everspec/assets/vendor/` with their licenses, and every build copies them into the map.

## Observer and product drafts

[Everspec Intelligence](intelligence.md) runs local rules in the launcher. It reads the current project, checks and assignment history. You can pause it or exclude activity and checks in **Observer settings**. Each project's mutable SQLite database holds settings, decisions, validation history, recommendation fingerprints, pseudonymous activity summaries and impact counts. It excludes raw transcripts, test plans, report text and repository credentials. Identifiers and digests can still link records across exports. Protect the unencrypted database, private JSON downloads and old decision files. A shared map omits them. The sealed agent journal has separate retention.

Product drafts can contain feature names, intended outcomes, criterion text and the name of a suggested capability. Treat these as untrusted data. Inspect them before downloading a patch or sharing a handoff. A copied request uses the receiving harness's permissions. Confirm the destination, diff, tests and proposed push in that harness. The Observer has no GitHub write permission or tool for starting an agent.

## Intelligence Agent handoffs

Only queue evidence you can retain in the agent journal and share with the chosen harness. An approved request records feature and release labels, short goals and criteria, counts, result states and reuse indicators. The journal also stores the submitted finding. This data survives clearing Observer decisions. Review the [handoff and retention details](intelligence-agent.md#what-gets-recorded) before enabling immutable mode. The local adapter can read project data. Configure tool and network restrictions in the harness itself.

## Sharing an agent request

[Agent Command Center](project-console.md#agent-command-center) records manual summaries, adapter reports and local validation results in the project folder. It hashes supplied session references and excludes the journal from shared maps. The launcher checks new journal entries and validation inputs for common credentials. These checks can miss sensitive content. Review text before submission, especially before enabling immutable mode.

Only use adapters you trust with the project's files. An adapter runs with local filesystem privileges. The event source distinguishes operator, adapter and runner updates but does not authenticate individual users. For independent comparison, save the verified head digest outside the project. A person with write access to the directory can replace both the journal and its local head.

[Skill recommendations](skill-updates.md) include private decision notes and verification evidence. Only the reviewed prevention step and a Markdown heading are appended to the registered file. Keep the approval key outside the project and limit access to its owner. Review the registry separately. Anyone who can replace a trusted owner key or modify the skill directly can bypass the intended review process.

The [failure queue](follow-up.md) stores local decision notes, event times, owner names and evidence references. The server receives proposal mode and outcome for both starter and implementation attempts. The queue excludes raw specifications, exceptions and agent logs. Case downloads contain private decision text. A confirmed prevention step and check name enter a handoff only when selected. Review the preview first.

Review the specification, agent and dependency names, and any diff before copying or saving. The preview does not redact secrets. Clipboard history and saved files can outlive the tab. When you paste a request into a separate session, that session controls what files, tools, plugins and provider services the agent can access. Instructions in a request cannot enforce those limits. Check the destination and its permissions before sharing.

## The local server

- It listens on `127.0.0.1` only, so other machines on your network can't reach it.
- Every start creates a random token, which only the map page it serves receives. Asking questions and saving flows require that token, and those requests are refused when they come from another website.
- It answers only to `127.0.0.1` and `localhost` at its own port, so a website that points its own domain at your computer (DNS rebinding) can't load the map or its token.
- Questions run Claude with **read-only** tools: reading files, searching, and the map's own lookup script. It can't edit files or run other commands.
- With Codex, questions run in Codex's **read-only** sandbox: it can read and search, but not write files.
- On a blueprint (a map planned from a PRD), **Change** requests run the same read-only way. The agent replies with the updated plan, and the server itself writes only `everspec/plan.json`, `everspec/architecture.json` and `everspec/recent-work.json`, after checking them, keeping the old copies for Undo.
- A server started by `open.mjs` stops two hours after the last tab closes. Stop a foreground server with Ctrl+C.

## Secrets

The Health check looks for passwords, API keys and private keys in your code, and for `.env` files that would be committed. When it finds one, it records only the file, the line, the kind of secret, and a masked hint like "starts AKIA…, 20 characters". **Secret values are never stored in the map, printed, or sent anywhere**, and Claude is instructed never to repeat them.

Text written about your code is checked too. If a description, label, summary, note or recent-work entry (in `architecture.json`, `descriptions/`, `recent-work.json` and the other files in `everspec/`), or a comment the scan picked up, holds something that looks like a secret, the build puts it in the map as «hidden» and warns, naming the file and the field but never the value, so you can take it out. Your files are left as they are. It looks for well-known key formats, passwords in database addresses, quoted values given a secret-sounding name, `NAME=value` settings, and long generated-looking strings; ordinary words, file paths, commit hashes and IDs are left alone.

The check is a helpful first pass, not a security audit.

## Maps of code you didn't write

A map shows text Everspec didn't write: file names, endpoint paths and comments from the code, and descriptions written by an AI or a person. All of it is treated as text, never as part of the page: it's escaped wherever it's shown, it goes into the page's data in a form the browser can't mistake for markup, and characters that are invisible or reverse the text around them (which can make one file name read as another) are shown as a visible marker such as `[U+202E]`. Every map carries a Content-Security-Policy that lets only its own scripts run and keeps an exported copy from contacting anything (see [Is it safe to install?](is-it-safe.md#the-network)). A pattern in `architecture.json` that isn't valid is reported as a build error, and the scan skips config files over 1 MB and reads large files without slowing down.

## Git

Nothing Everspec creates is committed. See [What's in your project](project-files.md#staying-out-of-git).

## Reporting a vulnerability

Please report security problems privately, as described in [SECURITY.md](../SECURITY.md), rather than in a public issue.
