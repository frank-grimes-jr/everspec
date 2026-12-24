# Everspec · AI-DLC visualizer

Explore an AI-assisted development lifecycle in your browser. The included example follows one change through **Inception**, **Construction** and **Operations**. Each stage opens into steps with decisions, evidence and feedback.

## Quick start

Use Node.js 18 or newer with npm. There are no dependencies to install.

```sh
git clone https://github.com/frank-grimes-jr/everspec.git
cd everspec
npm start
```

If you already have a checkout, run `npm start` from its root. To use the plugin, follow the [Codex](docs/codex.md#install) or [Claude Code](docs/getting-started.md#install) installation guide.

This builds the example and opens a local server at `http://127.0.0.1:4378` or the next free port. Press Ctrl+C to stop it. On Windows, use `npm.cmd start` if PowerShell blocks npm scripts. Use `npm start -- --no-open` to print the URL without opening a browser.

- Double-click a stage to open it. Select a step to see who makes the decision and what moves forward.
- Use the [Legend](docs/using-the-map.md#legend) at the bottom to highlight a card or line type. In **Construction**, select **Decisions and feedback** to see where a failed check sends the work.
- Open **Docs** (the book icon) for coverage, runbooks, playbooks, decisions and incidents. Try **Runbooks → Operations** to see why recovery still needs a rehearsal.
- Open [**Coverage**](docs/requirements.md) and select **DR-3 → Read evidence**. Find out why two writers can lose a draft even when the reload check passes. Follow the linked cards or prepare a QA request for that requirement.
- Choose [**Coverage → Follow-up**](docs/follow-up.md) after a failed run. Inspect the local escalation, record a decision and compare the failing baseline with two successful retests. Confirmed prevention steps can travel with a later build or QA request.
- In [**Coverage → Skills**](docs/skill-updates.md), review proposed additions to registered skills. Recommend is the default. Each change requires a signed owner decision and a separate application step. Compare first-pass outcomes on future builds by skill version and agent.
- [Connect your harness once](docs/skill-attribution.md) to record skill usage during builds. Codex, Claude Code and GitHub Copilot CLI can supply local events. The verifier matches observed skills to the files it tests and labels the evidence source.
- Run [**independent tests**](docs/verification.md) with `npm run verify` on Node 22.13 or newer. **Coverage → Run evidence** shows the actual sample results. Two requirements pass and DR-3 deliberately fails, so this command returns exit code 1. Use `npm run verify -- --watch` alongside the local server for automatic updates.
- Choose **Build**, review or load your written spec, then choose **Accept spec and build**. Follow the [build console](docs/using-the-map.md#build-from-a-specification), save the log and inspect the proposed patch.
- Already have a specialist? Choose **Build → My agent · manual handoff** to [prepare a build or QA request](docs/using-the-map.md#use-your-own-agent) for Codex, Claude Code or GitHub Copilot CLI. Copy or save the preview and use it in your own session.
- Switch from **Components** to **Infrastructure** at the top. Select a resource to see its source, dependencies and the resources that use it. Switch back to return to your previous selection.
- Choose **Flows → Keep a draft after reload** to walk through a sample request. Use the arrow keys to step through it.
- Press **/** to search or **F** to fit the view. **Export** saves a standalone HTML copy.

## Make it yours

Edit [examples/ai-dlc/architecture.json](examples/ai-dlc/architecture.json). This is an editable example, with no live project data or automatic progress tracking.

| Field | What to change |
| --- | --- |
| `project` | The map title and overview |
| `nodes` | Stages and steps. Set `parent` to a stage ID to put a step inside it. Use `summary` for the card and `details` for the inspector. |
| `edges` | Links between IDs. The example uses `data` for handoffs and `event` for decisions and feedback. |
| `flows` and `tour` | Guided paths and the introductory tour |

Run `npm run build` after editing. An open server reloads the page. You can also open `examples/ai-dlc/everspec/index.html` directly offline. Files inside the generated `everspec/` directory are ignored by Git.

### Infrastructure

The starter reads its five example resources from [infrastructure.md](examples/ai-dlc/infrastructure.md). Replace that file with your own inventory or put infrastructure code in the project directory. No extra resource list in the workflow JSON is required.

The visualizer recognizes Terraform, Bicep, CDK, Docker Compose, Kubernetes, CloudFormation and [structured documentation](docs/using-the-map.md#infrastructure). It reads local declarations without executing them or contacting providers. The map shows declared dependencies and may differ from a live deployment.

To build a separate workflow, put your JSON in a new project directory and run these commands from this checkout.

```sh
node skills/everspec/scripts/build.mjs /path/to/project --workflow --arch /path/to/project/architecture.json
node /path/to/project/everspec/serve.mjs --engine none
```

## Local behavior

The starter reads supported local infrastructure files alongside the workflow without running the application scanner or code checks. It needs no account, agent discovery, signup, telemetry or external requests. Fonts and layout code are bundled. The local server provides live reload and export.

The original code mapping tools are available separately. They support [local code analysis](docs/development.md#try-your-working-copy), [blueprints](docs/getting-started.md#plan-something-you-havent-built-yet) and [automation](docs/unattended.md). Existing generated maps need a rebuild with this checkout to pick up the new viewer and server.

Agent integrations are optional. Running the generated server with `--engine claude` or `--engine codex` enables only that engine. The selected CLI may send questions and project context to its provider. See [Privacy and security](docs/privacy-and-security.md).

**Build** defaults to an offline Node.js starter with pending tests, six Markdown guides and a documentation policy. An enabled harness can propose implementation, tests and documentation together. Both modes stop for review. The optional [agent handoff](docs/ai-native/byoa.md) works without an enabled engine. It never launches an agent or installs a plugin.

## Documentation as code

Link components and resources to guides in `.everspec/documentation.json`. The [documentation guide](docs/documentation.md) covers setup, review, recovery drills and CI. This checkout checks its own engineering record with the following command.

```sh
node skills/everspec/scripts/build.mjs . --docs-check --all-files
```

The example under `examples/ai-dlc` deliberately contains a proposed decision and an unverified drill. An ordinary build keeps these gaps visible.

## AI-native interface proposal

Explore the [delivery plan](docs/ai-native/plan.md) or open [the interactive preview](docs/ai-native/preview.html) locally. Try simulated revisions and inspect the [reuse library](docs/ai-native/reuse.md) for portable components and harness helpers. The preview is separate from the running starter.

## Development

Run `npm test` for the regression suite. See the [map schema](skills/everspec/references/schema.md), [development guide](docs/development.md) and [documentation index](docs/README.md).

Based on Floorplan 0.11.0 by Hayden Smith. See the [MIT license](LICENSE) and [bundled third-party licenses](skills/everspec/assets/vendor/).
