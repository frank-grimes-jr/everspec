# Is it safe to install?

**Local project access.** The plugin can discover a bundled full app or a trusted checkout selected by `EVERSPEC_HOME`. Discovery reads local metadata and probes only recorded loopback sessions with redirects disabled. The launcher and CLI are included in the release checksums. The full viewer renders graph data with installed scripts. A portable server runs the generated files next to the map, so rebuild with a trusted installation before running an unfamiliar copy.

The new `npm run everspec` command exposes the [project CLI](../skills/everspec/references/project-cli.md). Setup writes missing Everspec data in the selected repository after confirmation or an explicit `init`. The CLI shares the launcher's project operations, including local validation and SQLite history. No agent or provider starts during discovery. The command is outside the plugin's pre-approved script list.

Plugins for Claude Code and Codex can run code on your computer, so it's worth asking. Some malicious plugins look harmless when you install them, then download and run something else later (a "stage two"). Everspec is built so it can't do that, a test checks it on every change, and you can confirm all of it yourself.

## What Everspec never does

- **No hooks installed.** The plugin ships no active hooks. A separate [opt-in command](skill-attribution.md) prints settings for teams who want to observe local skill use. These only run if you add them to a harness. Inspect the script paths and permissions first.
- **No MCP servers.** Everspec has none, so it never starts a server that downloads its newest version with `npx`.
- **No dependencies, no install scripts.** The package scripts start the local project launcher, build or verify the example and run tests with Node.
- **No automatic package downloads.** The plugin uses bundled code. Browser journeys in the checkout use a separately installed Playwright Core adapter. Everspec never applies or executes GitHub patches.
- **Never changes your code.** **Create project** writes a new folder in `.everspec-projects/` with the original spec, product plan, requirements and blueprint. Saving a feature updates that project’s local manifest. Validation stores the plan and completed result summary in the project folder. The plugin writes its own `everspec/` folder and, in Claude Code and only if you say yes, a marked section of `CLAUDE.local.md`. The optional test runner also creates and removes temporary snapshots. See [What's in your project](project-files.md).
- **No analytics or tracking.**

## Everything it does

An optional `.everspec/documentation.json` tells the builder which project files to fingerprint and which Markdown guides to check. This never executes runbook steps or project commands. The separate `--docs-check --all-files` check uses Git to list files. See [documentation privacy](privacy-and-security.md#what-runs-where).

### The network

The plugin listings link to [the Everspec repository](https://github.com/frank-grimes-jr/everspec). The Codex listing also links to the [privacy guide](privacy-and-security.md). The local viewer does not fetch those pages.

- **The checkout launcher** (`tools/start.mjs`) binds to loopback. Its API checks the host, origin and a per-launch token. It starts the local plan and build scripts and a separate viewer for the selected project with agents disabled. **Explore demo** builds the example on demand. Saved projects contain local text files and a private SQLite database for Intelligence. Neither is encrypted by Everspec, so omit secrets.
- **The map's server** (`everspec/serve.mjs`) listens on `127.0.0.1` only, so other machines can't reach it. It answers only to `127.0.0.1` and `localhost` at its own port, and its API needs a token that only the map page receives.
- **Optional project connections.** The [project console](project-console.md) reads commit metadata and patches from api.github.com when you link or inspect a repository. The optional token stays on the server and is sent only to that API. **Validate** contacts the local app you specify and can start a fresh browser to interact with it. Only use trusted test environments. The app under test can contact other services or modify data. The layout engine and fonts remain bundled.
- **The page enforces that itself.** Every map carries a Content-Security-Policy: only the page's own scripts run (each is allowed by its SHA-256 hash, computed when the page is written), and images and fonts can only come from inside the file. An **exported copy** may contact nothing at all (`connect-src 'none'`); `everspec/index.html` and the page the map's server serves may contact only that local server (`connect-src 'self'`), for asking questions, live reload, flows and Export. So even if text from a repository ever slipped past the map's escaping and became script, it couldn't send the map anywhere. The copy made for the Claude app (`--artifact`) has no policy of its own, because the Claude app runs its own code in that page and applies its own rules.

Optional AI engines may send questions, accepted build specifications and code to their providers. Only an explicit engine selection enables CLI discovery and version checks. The sample uses `--engine none`. The Build button defaults to an offline starter. Implementation mode reuses the read-only CLI and returns a patch for review. The server never applies or executes it.

### The programs it runs

The optional [skill update command](skill-updates.md) is outside the pre-approved list. It uses Node's built-in signing and file APIs. A separately supplied registry maps checks to specific SKILL.md files and public keys. The viewer cannot sign or write a skill. The owner signs an exact proposal with a private key file, then a separate apply step checks the evidence, key and version before replacing the file. Rollback needs a new owner signature. The verifier only records skill use and proposes additions.

The separate [verification command](verification.md) requires an explicitly supplied plan outside the mapped project. It starts Node with `--permission` and `--test` in a fresh temporary directory containing the selected files. No shell, install, arbitrary executable or agent output is used. Only run trusted tests and builds. The [Node permission model](https://nodejs.org/api/permissions.html) cannot contain malicious code or enforce offline execution. Use isolated CI for untrusted inputs. The verifier is excluded from the plugin's pre-approved commands.

| Program | When | Why |
|---|---|---|
| `git` | scan | Read-only: which files are tracked, the current branch and commit, what changed since the last map |
| `where` (Windows) or `which` | starting with an explicitly selected engine | Finding the Claude Code or Codex CLI |
| `claude` or `codex` | explicit engine startup and questions | Checking the version and answering questions, read-only: `claude -p` limited to reading files and Everspec's lookup script, or `codex exec --sandbox read-only` |
| `node` | throughout | Running Everspec's own scripts |
| `node` | explicit `verify.mjs` or its watch mode | Run approved Node test files against snapshots of the selected build files |
| `cmd /c start`, `open` or `xdg-open` | opening the map | Opening the map's local address in your browser |

Each is started directly with its arguments, never as a command line for a shell to interpret. The one shell is Windows' `cmd /c start`, given only the map's own local address.

### What runs without asking

In Claude Code, while the skill is in use, it pre-approves one kind of command: `node` running one of its own scripts, each named exactly (`scripts/build.mjs`, `describe.mjs`, `open.mjs`, `plan.mjs`, `recent.mjs`, `refresh.mjs`, `scan.mjs` and `status.mjs`). That list is fixed by the tests below. Anything else Claude does asks according to your permission settings, as usual. Codex asks according to your approval settings.

### The workflow file

`skills/everspec/workflow.json` is data, not code: the same steps as SKILL.md, for people who run Everspec from their own scripts or CI ([Running without an agent session](unattended.md)). Nothing in Everspec reads it to decide what to run.

### Three things worth explaining

- **`skills/everspec/assets/vendor/elk.bundled.js`** is a 1.6 MB minified file: the layout engine that arranges the map. It's [elkjs](https://github.com/kieler/elkjs) 0.9.3, byte for byte the same as the official package on npm. Its SHA-256 is `b0745abd7f23cd91690a1587e377edbe19fd7233c783300290936720546216d4`. To check it yourself:
  ```bash
  npm pack elkjs@0.9.3
  tar -xzf elkjs-0.9.3.tgz package/lib/elk.bundled.js
  ```
  Then compare `package/lib/elk.bundled.js` with Everspec's copy, for example with `sha256sum` (macOS: `shasum -a 256`; Windows PowerShell: `Get-FileHash`).
- **One `new Function`** in `serve.mjs` runs only with an enabled CLI. It loads the map's lookup code from `everspec/query.mjs`, a file Everspec's build wrote into your project. It never runs anything from the network.
- **Health reads the middle part of tokens it finds** (it decodes them from base64) to tell what kind of token each is, so it can skip ones that are public by design. It never stores or shows the token itself.

## Checked on every change

[`tests/supply-chain.test.mjs`](../tests/supply-chain.test.mjs) runs on every push and pull request, on Linux and Windows (and weekly on macOS). It fails if a change would:

- add a hook, an MCP server, a dependency or an install script;
- send a request anywhere other than the map's own server;
- start a program not in the table above, or start one through a shell;
- use `eval`, load code at run time, or hide a long encoded string in the code;
- add a script that would run without asking;
- change the bundled layout engine, or add a vendored file.

Each check was tested by planting exactly that kind of change and seeing it fail. A change to any of this has to change the test and this page together, in the open.

To run the same checks on your own copy:

```bash
node --test tests/supply-chain.test.mjs
```

## Check that your installed copy is a real release

Every release includes `CHECKSUMS.txt`: a SHA-256 fingerprint of every file the plugin runs from (the skill, the plugin manifests and the marketplace files). Run this from the Everspec checkout you installed to compare its files with the plugin cache.

```bash
node tools/checksums.mjs --check <installed folder>
```

`<version>` is the version you have (`claude plugin list` or `codex plugin list` shows it). The installed folder is:
- **Claude Code:** `~/.claude/plugins/cache/everspec/everspec/<version>`
- **Codex:** `~/.codex/plugins/cache/everspec/everspec/<version>`

It prints either that all files are identical, or which ones changed, are extra or are missing.

## The honest limits

- Verify the source of your local checkout before installing or updating. Review the [changelog](../CHANGELOG.md) and compare the installed files with a trusted copy.
- Everspec works by having Claude or Codex read your code to describe it. That goes to Anthropic or OpenAI under your account, like any other task you give them. See [Privacy and security](privacy-and-security.md).

## Found something?

Please report it privately, as described in the [security policy](../SECURITY.md).
