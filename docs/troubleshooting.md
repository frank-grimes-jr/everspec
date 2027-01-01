# Troubleshooting

## Project launcher

| Symptom | What to check |
| --- | --- |
| I see a technical map or a tour | Choose **Overview** in the sidebar. On a narrow screen, open navigation at the top left first. If there is no project navigation, run `npm start` from the checkout and open your project through **Projects**. The tour belongs to **Explore demo**. |
| My project is missing | Check the folder printed on the launcher page. Use the URL from the current terminal because a busy port moves the launcher to the next free one. [Check the project files](project-files.md#launcher-projects). |
| A save says another window changed the project | Copy your unsaved edits, refresh the older tab, review the latest scope and reapply only the changes you still need. |
| A feature passed validation but stays blue | Check implementation and outcome separately. A test cannot mark the outcome met. Use **Update progress** to record a measure and an observation. |
| A check needs review | Confirm the local URL, browser prerequisites and exact expected text. A manual check remains amber. [See check types](project-console.md#validate-a-running-app). |
| A diff shows no affected feature | Check the repository-relative path under **Edit feature → Review scope → Repository paths**. Linking GitHub alone does not assign features to files. |

### Agent Command Center

| Symptom | What to check |
| --- | --- |
| An agent is working but the list is empty | Choose **Reset**, check **All work** and confirm the project. Everspec does not discover external sessions. Use **Track activity** or [connect an adapter](project-console.md#connect-a-harness). |
| The sidebar count is larger than the number in Agents | The sidebar counts the entire project. **Needs attention** respects the filters in the current view. |
| An assignment looks stale | Confirm progress with the harness. **Tools → Flag silence after** controls how long a running assignment can go without a report before it gets flagged. |
| A pause is still pending | Check that the adapter is polling and has reported the confirmed state. Local validation pauses between checks. |
| A report says the activity changed | Read the latest event, then compare the current state and pending request before retrying. |
| History is unavailable | Stop writers and compare the journal and head with a trusted backup. Follow the [recovery steps](project-console.md#protect-and-restore-history) before resuming. |

### Optional Ask controls

The local viewer hides Ask, Change and requests for new flows. To enable questions for a generated code map, select an engine explicitly when starting the server. An optional path override goes with the engine flag.

```sh
node everspec/serve.mjs --engine claude --claude /path/to/claude
node everspec/serve.mjs --engine codex --codex /path/to/codex
```

If the selected CLI is unavailable, the map still works locally. Use `--engine none` to override an environment setting. If a map still displays old prompts, rebuild it from this checkout and restart the server.

### A question fails with "Prompt is too long"
With Claude Code, update the map (`claude plugin update everspec@everspec`, then rebuild): questions now run without your MCP servers, whose tool descriptions were filling the context. With Codex, the MCP servers you set up for Codex still load, so turn off the ones you don't need (`enabled = false` under that server in `~/.codex/config.toml`).

### `node` isn't recognized
Install [Node.js](https://nodejs.org) 18 or newer, then start a new session so Claude Code or Codex picks it up.

### Claude or Codex keeps asking to run `node` scripts
In Claude Code, Everspec pre-approves its own scripts while it's running, but it may still ask in some setups. Choose the option to always allow them for this project. Codex asks according to your approval settings; allowing Everspec's `node` scripts for the project stops the prompts.

### The skill doesn't show up
Plugins load when a session starts, so start a new one after installing. Check that it's installed and enabled:

```bash
claude plugin list
```

Plain requests like "make me a map" work without the slash command. If you do want it, it's `/everspec:everspec`.

In Codex, check **Plugins** in the app, or run `codex plugin list`, and start a new chat after installing. To call it by name, type `$everspec`.

### The map looks out of date
Ask Claude or Codex to "update the map". If a tab was already open, it reloads itself once the update finishes.

### The map is blank, or stuck on "Laying out"
Rebuild the map with the installed Everspec skill and reopen `everspec/index.html`. The layout engine is bundled with the viewer and works offline.

### The Ask bar has no Change switch
**Change** appears only on a [blueprint](getting-started.md#plan-something-you-havent-built-yet), opened through its server (`node everspec/serve.mjs`) with the Claude Code CLI or Codex available. A map of real code doesn't have it: ask Claude Code or Codex to change the code, then update the map.

### A change to a blueprint failed, or I don't like it
If the updated plan doesn't pass Everspec's checks after a second try, nothing is saved and the map stays as it was; try asking more specifically. If a change went through but isn't what you wanted, press **Undo** in its summary, or ask for another change. The previous versions are kept in `everspec/.cache/history/`.

### A connection is missing
Everspec finds most web requests and imports by reading the code, but not all of them, for example requests to an address that only exists in settings. Ask Claude to add the missing connection to the map; it records it in `architecture.json` and it stays on every update.

### A file is in the wrong part, or under "Unassigned"
Ask Claude to move it, or edit the `paths` patterns in `everspec/architecture.json` and ask for an update.

### A repo is missing from the map, or the scan lists PROBLEMS
The scan lists each repo git couldn't list files for, with the likely fix. The usual causes:
- **git isn't installed**, or isn't on the PATH of whatever runs Everspec;
- **"dubious ownership"**: git refuses a checkout owned by a different user, which is common in containers and shared folders. Mark it safe with `git config --global --add safe.directory <folder>`, then update the map.

If you run Everspec from CI or a script, [unattended mode](unattended.md) turns these into errors, so a map with a repo missing can't slip through.

### "everspec/ already exists here and isn't a map"
Your project has its own folder called `everspec`, which Everspec won't write into. Rename your folder, or ask Claude to build the map somewhere else; the scan and build scripts accept `--out <folder>`.

### `git status` shows files under `everspec/`
They were committed before Everspec started ignoring the folder. Untrack them, keeping the files on disk:

```bash
git rm -r --cached everspec
```

### Port 4378 is in use
Nothing to do. The server moves to the next free port, and the URL it prints, or that Claude gives you, is the right one.

### Stopping the background server

```bash
node everspec/serve.mjs --stop
```

It also stops by itself two hours after the last tab closes.

### Still stuck?
Open an issue in your Everspec repository with what you asked, what happened, whether you used Claude Code or Codex, and the output it showed. Please leave out anything private from your code.
