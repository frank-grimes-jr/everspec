# Everspec

[![Everspec, your command center for AI-native product development](docs/site/everspec.svg)](https://frank-grimes-jr.github.io/everspec/)

**Everspec is an open-source command center for AI-native product development.** Plan releases around user outcomes. See which agents are working on each feature, trace the work through code and tests, and record what changed for users.

[View the walkthrough](https://frank-grimes-jr.github.io/everspec/#example) · [Quick start](#quick-start) · [Agent Command Center](#agent-command-center) · [Product map guide](docs/project-console.md) · [Documentation](docs/README.md)

## Plan releases around product outcomes

Open **[Releases](docs/project-console.md#plan-a-release)** to compare goals and progress. Start with **General** or choose **MVP**, **Enhancement**, **Maintenance**, **Modernization** or **Hotfix**. A feature can span several releases. Each release keeps its own scope and evidence, so you can improve a feature without losing the history of what worked.

## Read the product map at a glance

In this example, a support team wants every request to have an owner and a clear next step. All three features have been built. Only one has met its goal.

[![Support desk example. Request tracking is complete, queue assignment awaits measurement, and overdue alerts failed validation.](docs/ai-native/product-map.png)](docs/ai-native/product-map.png)

| Feature | What the team knows | What to do next |
| --- | --- | --- |
| Request tracking | The check passed and 19 of 20 participants found their request in the example study. | Keep the observation with the feature. |
| Queue assignment | The right team appears on a request. Time to assignment is still unknown. | Measure how many requests get an owner within ten minutes. |
| Overdue alerts | The test found an overdue request without an escalation flag. | Open the failed criterion, inspect the linked code and prepare a fix. |

The map shows **Build**, **Validation** and **Outcome** separately. A feature turns green when the team marks it built, its linked checks pass and the team records evidence that the outcome was met. The example uses synthetic data.

## Agent Command Center

The overdue alert failed its check. Who’s investigating, what were they asked to fix, and what’s waiting on a decision? Open **Agents** for the project or select **Agent activity** on a feature to see its assignments across coding tools.

[![Agent Command Center showing a failed validation run, an active fix and a request for review.](docs/ai-native/agent-command-center.png)](https://frank-grimes-jr.github.io/everspec/#agents)

- **Activities** shows the latest report for each assignment. Filter by state, harness or feature and open a session to see related work.
- **Event viewer** shows the most recent changes first. When a team requests a pause, the assignment stays **Running** until the adapter confirms the change.
- **History** checks the local event journal. Optional immutable mode makes event files read-only. Rolling back a manual record adds a new event and leaves code and external jobs unchanged.

Local validation runs appear automatically. For external agents, record updates manually or [connect a local adapter](docs/project-console.md#connect-a-harness). Tracking a handoff saves the assignment locally. You still send the request to the agent. [Explore the example](https://frank-grimes-jr.github.io/everspec/#agents) or [review the history controls](docs/project-console.md#protect-and-restore-history).

## Everspec Intelligence

Open **Intelligence** to see what you could reuse or improve. The [local Observer](docs/observer.md) suggests skills and independent reviewers from feature criteria, validation results and work across sessions. Inspect the evidence, try a proposed check and decide whether to adopt it.

Take one reviewed file into **your product repository**. Download a Git patch or copy a draft PR request for a Git-enabled harness. Everspec keeps read-only GitHub access.

[Try the Observer and bring a recommendation into your product](docs/intelligence.md)

## Quick start

Use Node.js 18+ with npm. The local app needs no package installation, agent, account or API key.

```sh
git clone https://github.com/frank-grimes-jr/everspec.git
cd everspec
npm start
```

1. **Create a project.** Describe the product vision and name your first release. Choose a release type. You can also import Markdown or plain text. Bullets become acceptance criteria.
2. **Add a feature.** Describe the audience, the change you want for them and the scope for this release. Review the local draft and link existing criteria or write your own.
3. **Choose a build scope.** Open the feature and select **Build** for that feature alone. From **Overview**, select **Build** to review a release or the original spec. Review the patch or prepare a handoff for [Codex](docs/codex.md#install), [Claude Code](docs/getting-started.md#install) or [GitHub Copilot CLI](docs/ai-native/byoa.md).
4. **Track the assignment.** Select **Track in Agents** from a feature handoff or open **Agents** to see the [Agent Command Center](docs/project-console.md#agent-command-center). Review activity by harness, session and feature. Local adapters can report progress and acknowledge control requests.
5. **Check the result.** Run **Validate** against a local test app. Choose **View product map** to watch progress. Use **Update progress** to record implementation status and a measured outcome.
6. **Review recommendations.** Open **Intelligence** for evidence from current work or **Starter ideas** for a new feature.

[Walk through the support desk example](docs/project-console.md#follow-a-feature-from-plan-to-evidence) or [link GitHub](docs/project-console.md#inspect-a-commit) for read-only commits, diffs and links to affected features.

**Projects** reopens work stored in `.everspec-projects/` in this checkout. Git ignores this folder. [Back it up](docs/project-files.md#launcher-projects) before removing the checkout. Build dialog edits last only in the current tab.

### Try the demo

Choose **Explore demo** for the guided example. Open **Agents** to inspect sample assignments and switch to **Event viewer** to follow individual reports. Open **Coverage → DR-3 → Read evidence** in the viewer. To reproduce the failure, use Node.js 22.13+ and run this in a second terminal from the same checkout.

```sh
npm run verify
```

**Expect exit code 1.** The sample deliberately keeps the overwrite bug. The [verifier](docs/verification.md) runs the actual editor and recovery modules against in-memory storage. Open **Coverage → DR-3 → Run evidence** to inspect the result. Add `-- --watch` to rerun checks when approved inputs change.

<details>
<summary><strong>Viewer controls, Windows tips and more things to try</strong></summary>

`npm start` opens the project launcher at `http://127.0.0.1:4378` or the next free port. Press Ctrl+C to stop it. On Windows, use `npm.cmd start` if PowerShell blocks npm scripts. Use `npm start -- --no-open` to print the URL without opening a browser.

- Double-click a stage to open it. Select a step to see who makes the decision and what moves forward.
- Use the [Legend](docs/using-the-map.md#legend) at the bottom to highlight a card or line type. In **Construction**, select **Decisions and feedback** to see where a failed check sends the work.
- Open **More → Docs** for coverage, runbooks, playbooks, decisions and incidents. Try **Runbooks → Operations** to see why recovery still needs a rehearsal.
- Open [**Coverage**](docs/requirements.md) and select **DR-3 → Read evidence**. Find out why two writers can lose a draft even when the reload check passes. Follow the linked cards or prepare a QA request for that requirement.
- Choose [**Coverage → Follow-up**](docs/follow-up.md) after a failed run. Inspect the local escalation, record a decision and compare the failing baseline with two successful retests. Confirmed prevention steps can travel with a later build or QA request.
- In [**Coverage → Skills**](docs/skill-updates.md), review proposed additions to registered skills. Recommend is the default. Each change requires a signed owner decision and a separate application step. Compare first-pass outcomes on future builds by skill version and agent.
- [Connect your harness once](docs/skill-attribution.md) to record skill usage during builds. Codex, Claude Code and GitHub Copilot CLI can supply local events. The verifier matches observed skills to the files it tests and labels the evidence source.
- Choose **Build**, review or load your written spec, then choose **Accept spec and build**. Follow the [build console](docs/using-the-map.md#build-from-a-specification), save the log and inspect the proposed patch.
- Already have a specialist? Choose **Build → My agent · manual handoff** to [prepare a build or QA request](docs/using-the-map.md#use-your-own-agent) for Codex, Claude Code or GitHub Copilot CLI. Copy or save the preview and use it in your own session.
- Switch from **Components** to **Infrastructure** at the top. Select a resource to see its source, dependencies and the resources that use it. Switch back to return to your previous selection.
- Choose **Flows → Keep a draft after reload** to walk through a sample request. Use the arrow keys to step through it.
- Press **/** to search or **F** to fit the view. **More → Export** saves a standalone HTML copy.

</details>

## Turn a failed test into a team standard

The next coding agent may never see today’s code review. Everspec turns a verified fix into a proposed change to your team’s shared instructions, with the evidence attached.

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

| Start with | What you can do |
| --- | --- |
| [A specification](docs/getting-started.md#plan-something-you-havent-built-yet) | Sketch a blueprint before writing code. Use [Build](docs/using-the-map.md#build-from-a-specification) to review a starter or proposed implementation patch. |
| [An existing codebase](docs/getting-started.md#make-your-first-map) | Map components, declared infrastructure and request flows. Link [requirements](docs/requirements.md) to implementation files and reviewers. |
| [Your own agent](docs/ai-native/byoa.md) | Prepare a scoped build or QA request for Codex, Claude Code or GitHub Copilot CLI. Review the text and take it into your own session. |
| [An independent QA suite](docs/verification.md#connect-a-project) | Keep Node tests outside the mapped project. Test a snapshot of approved files and retain local evidence for each attempt. |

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

## License

Everspec is released under the [MIT License](LICENSE). Bundled libraries and fonts retain their [own licenses](skills/everspec/assets/vendor/).

## Acknowledgments

Everspec builds on [Floorplan](https://github.com/haydenschmitty/floorplan) 0.11.0 by Hayden Smith.
