# Everspec

[![Everspec, your command center for AI-native product development](docs/site/everspec.svg)](https://frank-grimes-jr.github.io/everspec/)

**Everspec is an open-source command center for product teams working with coding agents.** Follow a feature from its intended outcome through agent assignments, code changes and independent checks. Then see what actually changed for users.

[Quick start](#quick-start) · [Product walkthrough](https://frank-grimes-jr.github.io/everspec/#example) · [Everspec Intelligence](#everspec-intelligence) · [Agent Command Center](#agent-command-center) · [Documentation](docs/README.md)

## Read the product map at a glance

**Three features are built. Which ones are ready?** In this support desk example, the team can answer a different question for each feature.

[![The support desk release map separates build status, validation and user outcomes for three features.](docs/ai-native/product-map.png)](docs/ai-native/product-map.png)

| Feature | What the evidence says | Release decision |
| --- | --- | --- |
| Request tracking | The check passed. In a study, 19 of 20 people found their request. | The goal was met. Keep the study with the release. |
| Queue assignment | The correct team received the request. Time to assignment is unknown. | Measure how long a request waits for an owner. |
| Overdue alerts | A test found an overdue request that never triggered an escalation. | Trace the failed check to the implementation and assign a fix. |

Everspec tracks **Build**, **Validation** and **Outcome** separately. Open a feature to see the acceptance criteria, linked work and evidence behind its status. [Follow this example](docs/project-console.md#follow-a-feature-from-plan-to-evidence) using synthetic data.

## Quick start

Run the launcher locally with **Node.js 24+** and npm. Each saved project uses built-in SQLite for Intelligence. No account, API key, database server or package installation is needed. The standalone mapping scripts and portable viewer still run on **Node.js 18+**.

```sh
git clone https://github.com/frank-grimes-jr/everspec.git
cd everspec
npm start
```

Choose **Explore demo** to inspect sample work. To start your own product, create a project, name a release and add one feature. Describe what a user should be able to do. Open **Intelligence → Starter ideas** for a first checklist and reviewer brief.

[Map an existing codebase](docs/getting-started.md#make-your-first-map) · [Connect GitHub](docs/project-console.md#inspect-a-commit) · [Back up local projects](docs/project-files.md#launcher-projects)

## Everspec Intelligence

When two features fail on retries, do they need the same regression test? **Intelligence** helps you decide what to investigate, what to reuse and what to change in your product.

| | How it helps | How it runs |
| --- | --- | --- |
| [**Observer**](docs/observer.md) | Spots repeated work, failed checks and missing outcomes. Suggests skills and reviewers and flags existing capabilities for reuse. | Local rules check recorded evidence while the viewer is open. No model required. |
| [**Intelligence Agent**](docs/intelligence-agent.md) | Compares up to four features and proposes one skill, reviewer or product change with a way to test it. It can also explain what evidence is missing. | You approve the evidence and pass the request to your own AI tool through a manual handoff or trusted adapter. |
| [**Quality Engineer**](docs/quality-engineer.md) | Adapts the test plan to the release, feature risks and past failures. Evaluates conventional workflows, AI outputs and agents that take actions. | Local rules build the plan. Your chosen harness returns trial evidence. Everspec checks exact answers and flags blockers for the release owner. |

Open **Intelligence → Quality Engineer** to see what still needs evidence for a release. For example, a queue can contain an older request with the right owner while a new request remains unassigned. Use **Validate → JSON record** to check the new request by ID. Then give a separate reviewer the retry scenario and compare the final assignment count with the expected answer. [Try both examples](docs/quality-engineer.md).

### Run a review with your own agent

1. In **Agents**, open **Tools → Ask Intelligence Agent**. Choose the feature and any others to compare.
2. Preview the evidence and choose **Queue in Agents**. Copy the request into a read-only session or let a connected adapter claim it.
3. Record the returned finding or let the adapter report it. In **Intelligence → For review**, inspect the proposal, cited features and suggested test.

[![A queued Intelligence Agent review alongside engineering and validation work in the Agent Command Center.](docs/ai-native/intelligence-agent.png)](docs/intelligence-agent.md)

**Take the improvement into your product.** Approve a skill or reviewer draft, then download one Markdown file or a Git patch. With a linked repository, you can also prepare a draft PR request for a Git-enabled harness. Everspec has read-only GitHub access. Your team controls the push and merge.

After the team puts a change into use, mark it adopted. **Impact** compares subsequent assignment results with the baseline. Use the feature's outcome measure to check whether the change helped users. [See the adoption guide](docs/intelligence.md#bring-it-into-the-product).

## Agent Command Center

Open **Agents** to follow assignments across coding tools. From a feature, select **Agent activity** to see who is working on it, what they were asked to do and which results need review.

- Start with **By release → Needs attention**. Open a task for the reason and next step.
- Choose **By agent** to compare workloads or **Board** to see work grouped by status. Save frequent searches in **Filters**.
- **Events** shows each report. A pause request stays pending until the adapter acknowledges it. **Tools → History** checks the local event journal.

Local validation runs appear automatically. Record external progress manually or [connect an adapter](docs/project-console.md#connect-a-harness). [Explore the Command Center](https://frank-grimes-jr.github.io/everspec/#agents) · [Review the audit controls](docs/project-console.md#protect-and-restore-history)

## Plan releases around product outcomes

Start with a [release goal](docs/project-console.md#plan-a-release). Choose General, MVP, Enhancement, Maintenance, Modernization or Hotfix. A feature can span releases. Each release keeps its own scope, progress and evidence.

Choose **Build** on a feature to scope the work, then **Track in Agents** to record the assignment. Run **Validate** against a local test app. Use **Update progress** to record what shipped and what users experienced.

## Turn a failed test into a team standard

A fix can protect the next feature, too. When a team registers its shared skills, Everspec can propose a change to the instructions and attach the verification evidence.

1. **Trace the failure.** In the sample project, a concurrent save can silently destroy a writer’s work. [Coverage](docs/requirements.md) connects the violated requirement, DR-3, to the [implementation](examples/ai-dlc/.everspec/sample/editor.mjs), the reviewer’s objection and the [independent test](tools/verification/conflicts.mjs) that reproduced the loss.
2. **Confirm the fix.** The team chose to preserve both versions. In a [separate demonstration](docs/follow-up.md), the same suite passed twice on the corrected build. Both results stay linked to the original failure and the engineering decision.
3. **Review the new rule.** The [proposed skill update](docs/skill-updates.md) tells future agents to test concurrent writes before changing storage. The owner signs the exact edit before anyone can apply it. [Compare first-pass results](docs/skill-attribution.md) by agent and skill version on later builds.

![Everspec shows the proposed skill change alongside the evidence and the owner approval process.](docs/ai-native/skill-updates.png)

<details>
<summary><strong>Inspect the original failure and all three test results</strong></summary>

| Requirement | Independent test | Result |
| --- | --- | --- |
| DR-1 · Restore a saved draft | [Save and reload](tools/verification/reload.mjs) | **Passed** |
| DR-3 · Keep both edits until the writer chooses | [Save from two tabs](tools/verification/conflicts.mjs) | **Failed** |
| DR-4 · Recover when comparison times out | [Offer manual recovery](tools/verification/recovery.mjs) | **Passed** |

![Everspec shows the failing requirement, independent test, implementation file and reviewer feedback together.](docs/ai-native/verification.png)

</details>

## Bring your own project

Choose **Open an existing repository** on the Projects screen. Paste the full folder path to check it. **Open repository** uses an existing project in place. **Set up and open** creates only missing Everspec files. An initial code map groups files by folder until you refine it.

From a trusted checkout you can also use the [project CLI](skills/everspec/references/project-cli.md) with any harness. No plugin is required.

```sh
node tools/everspec.mjs status /path/to/repository --json
node tools/everspec.mjs open /path/to/repository
node tools/everspec.mjs summary /path/to/repository --json
node tools/everspec.mjs help feature.update --json
```

Use `--no-open` to get a viewer URL without launching a browser. Use `--headless` for discovery and project commands with no viewer. An agent can read the installed commands and viewer build each session, then use `agent.assign`, `agent.claim` and `agent.report` for real work. A full viewer follows changes from other sessions automatically. Everspec only shows activity the harness reports.

| Start with | What you can do |
| --- | --- |
| [A specification](docs/getting-started.md#plan-something-you-havent-built-yet) | Sketch a blueprint before writing code. Use [Build](docs/using-the-map.md#build-from-a-specification) to review a starter or proposed implementation patch. |
| [An existing codebase](docs/getting-started.md#make-your-first-map) | Map components, declared infrastructure and request flows. Link [requirements](docs/requirements.md) to implementation files and reviewers. |
| [Your own agent](docs/ai-native/byoa.md) | Prepare a scoped build or QA request for Codex, Claude Code or GitHub Copilot CLI. Review the text and take it into your own session. |
| [An independent QA suite](docs/verification.md#connect-a-project) | Keep Node tests outside the mapped project. Test a snapshot of approved files and retain local evidence for each attempt. |

### Try the demo

Choose **Explore demo** for the guided example. Open **Agents** to inspect sample assignments and switch to **Events** to follow individual reports. Open **Coverage → DR-3 → Read evidence** in the viewer. To reproduce the failure, use Node.js 22.13+ and run this in a second terminal from the same checkout.

```sh
npm run verify
```

**Expect exit code 1.** The sample deliberately keeps the overwrite bug. The [verifier](docs/verification.md) runs the actual editor and recovery modules against in-memory storage. Open **Coverage → DR-3 → Run evidence** to inspect the result. Add `-- --watch` to rerun checks when approved inputs change.

<details>
<summary><strong>Launcher options and local storage</strong></summary>

The launcher uses `http://127.0.0.1:4378` or the next available port. Use `npm start -- --no-open` to print the URL without opening a browser. On Windows, use `npm.cmd start` if PowerShell blocks npm scripts. Press Ctrl+C to stop the server.

**Projects** reopens work in `.everspec-projects/` in this checkout. Git ignores that folder. Back it up before deleting the checkout. Build dialog edits last only in the current tab.

Use **⋯ → Refresh Everspec** to [refresh an open project](docs/project-console.md#refresh-an-open-project). Style changes apply automatically. The viewer offers to reload other local console updates when you’re ready.

</details>

<details>
<summary><strong>Customize the demo, map infrastructure and configure local tools</strong></summary>

## Make it yours

To customize the demo, edit [examples/ai-dlc/architecture.json](examples/ai-dlc/architecture.json). This is an editable example, with no live project data or automatic progress tracking.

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

The demo reads supported local infrastructure files alongside the workflow without running the application scanner or code checks. It needs no account, agent discovery, signup, telemetry or external requests. Fonts and layout code are bundled. The local server provides live reload and export.

The standalone mapping tools support [local code analysis](docs/development.md#try-your-working-copy), [blueprints](docs/getting-started.md#plan-something-you-havent-built-yet) and [automation](docs/unattended.md) with Node 18+. Rebuild a portable map to update its bundled page and server. The full app on Node 24+ renders existing graph data using its installed interface.

Agent integrations are optional. Running the generated server with `--engine claude` or `--engine codex` enables only that engine. The selected CLI may send questions and project context to its provider. See [Privacy and security](docs/privacy-and-security.md).

**Build** defaults to an offline Node.js starter with pending tests, six Markdown guides and a documentation policy. An enabled harness can propose implementation, tests and documentation together. Both modes stop for review. The optional [agent handoff](docs/ai-native/byoa.md) works without an enabled engine. It never launches an agent or installs a plugin.

</details>

## Documentation as code

Link components and resources to guides in `.everspec/documentation.json`. The [documentation guide](docs/documentation.md) covers setup, review, recovery drills and CI. This checkout checks its own engineering record with the following command.

```sh
node skills/everspec/scripts/build.mjs . --docs-check --all-files
```

The example under `examples/ai-dlc` deliberately contains a proposed decision and an unverified drill. An ordinary build keeps these gaps visible.

## Development

Run `npm test` for the regression suite. Explore the [interface proposal](docs/ai-native/plan.md) and [interactive preview](docs/ai-native/preview.html) for planned work. See the [map schema](skills/everspec/references/schema.md), [development guide](docs/development.md) and [documentation index](docs/README.md).

## License

Everspec is released under the [MIT License](LICENSE). Bundled libraries and fonts retain their [own licenses](skills/everspec/assets/vendor/).

## Acknowledgments

Everspec builds on [Floorplan](https://github.com/haydenschmitty/floorplan) 0.11.0 by Hayden Smith.
