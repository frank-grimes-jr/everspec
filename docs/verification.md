# Run independent requirement tests

Use the verifier **after your application build**. It copies the exact local files you approve, runs separate Node tests and publishes an updated map, including failures. This lets a QA team maintain tests outside the builder's checkout. No AI engine, plugin or credentials are required.

For a quick check against a running app, use [Validate in the launcher](project-console.md#validate-a-running-app). That stream updates feature cards. The independent verifier described here tests an approved file snapshot and saves separate evidence. Neither path measures the user outcome automatically.

## Try the included build

Use a recent Node.js LTS release with the permission model, version 22.13 or later. From the Everspec checkout, run the following command.

```sh
npm run verify
```

Open `examples/ai-dlc/everspec/index.html` and choose **Coverage → DR-3 → Run evidence**. The example contains a deliberate defect. The single-writer reload and manual recovery tests pass. The second writer overwrites the first edit, so DR-3 fails and the process exits with code 1. The tests use the [actual sample modules](../examples/ai-dlc/.everspec/sample/editor.mjs) and an in-memory storage fixture. They do not drive a browser or a production storage service.

![Independent tests and the separate project record for DR-3](ai-native/verification.png)

For live updates, run `npm start` and select **Explore demo**. In a second terminal run `npm run verify -- --watch`. On Windows use `npm.cmd` if needed. The watcher runs once, then checks for changed build inputs or requirement records every two seconds. It reruns the entire approved suite serially. Stop with Ctrl+C. Review test and plan edits and restart the watcher to accept them.

The served viewer reopens Coverage at the selected requirement after a rebuild. It defers automatic reload if a Build draft, handoff or proposal could be lost. Save that work before refreshing. A standalone file needs a manual refresh. An ordinary `npm run build` or the first launch of **Explore demo** creates a record-only map, so start the viewer before starting the watcher.

## Connect a project

1. Define [requirements](requirements.md) in the mapped project. Each needs an ID, title, target card, implementation files and one or more named checks. A new check can use `"result": "not-run"`. A pre-existing pass claim cannot satisfy independent verification.
2. Build the application using your normal tools. Select the actual outputs to test. The test runner never applies a proposed patch, installs packages or compiles the application. For a code map, prepare the scan and architecture as usual.
3. Put a trusted plan and its self-contained `.mjs` tests **outside the mapped project**. Review the test code and the build inputs before running them. The project path resolves relative to the plan. A check matches by exact requirement ID, title and check name.

For example, keep `app/` and `qa/` side by side. Save this as `qa/plan.json`. In `app/.everspec/requirements.json`, the matching requirement must link its implementation to `dist/editor.mjs`.

```json
{
  "version": 1,
  "project": "../app",
  "checks": [
    {
      "id": "DR-1",
      "title": "Restore the saved draft after a reload.",
      "check": "Save and reload in the same browser",
      "test": "reload.mjs",
      "files": ["dist/editor.mjs"],
      "timeoutMs": 10000
    }
  ]
}
```

Save this example as `qa/reload.mjs`. The verifier places the approved files under `./build/`, preserving project-relative paths. Include every implementation file for the requirement and any additional runtime inputs the case needs. The runner exposes no other application files in the snapshot.

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import { save, restore } from './build/dist/editor.mjs'

test('a new editor can read the saved value', () => {
  const values = new Map()
  save({ setItem: values.set.bind(values) }, 'First edit')
  assert.equal(restore({ getItem: values.get.bind(values) }), 'First edit')
})
```

Run the verifier in your post-build step. Supply the normal map build options, including `--workflow --arch PATH` if appropriate. A blueprint has no running implementation and cannot pass verification.

```sh
node path/to/everspec/skills/everspec/scripts/verify.mjs app --plan qa/plan.json --agent none --json
```

Use `--watch` instead of `--json` for repeated local checks. Watch mode reacts to the approved files and the requirement manifest. It does not run your compiler, rescan the project or replay Git commits. Use a single writer for each map output directory.

## Understand the evidence

For [skill effectiveness](skill-updates.md), add `--registry qa/skills.json`. After [one-time harness setup](skill-attribution.md), one-shot and watch runs can populate `verification.skills` and `verification.attribution` from local events. An explicit one-shot `--used-skills draft-storage --skill-agent codex/editor` remains a fallback. The optional `skillUpdates` JSON summary reports review status and observed pass-rate changes. It has no authority to grant verification or edit skills.

Failures, blocked checks, stale results and missing checks enter [**Coverage → Follow-up**](follow-up.md). The local queue and the CLI report identify the next owner. A recorded decision must precede two qualifying passes. In watch mode the first qualifying pass triggers one extra full suite run on unchanged files. An ordinary one-shot invocation still runs exactly once. The test verdict is independent of open follow-up.

| Test status | Meaning |
| --- | --- |
| Passed | Every required check completed successfully with at least one test and no pending or skipped cases. |
| Failed | A test failed. Inspect the case file, starting line when available and counts. |
| Blocked | Missing approval, missing input, empty or unfinished tests, timeout, excess output or unavailable runner. |
| Stale | Inputs changed during execution. The result belongs to the earlier snapshot. A failure remains visible with a stale warning. |

A one-shot invocation exits nonzero for any incomplete verification, including a plan with checks missing from the project, a missing receipt or invalid configuration. The JSON result contains `verification.ok`, per-requirement outcomes and individual check records. A passed test does not resolve reviewer objections, certify the test design or authorize a release. **Needs work** includes incomplete project records as well as incomplete or failing runs.

Each attempt writes a new `everspec/.cache/verification/<run-id>.json` in the map directory. **Run evidence → Save evidence** downloads the selected requirement and its run metadata. Receipts include timestamps, runner, platform, counts, exit codes, test and build fingerprints, input paths and bounded failure categories. They omit raw output, assertion values, stacks and credentials. Treat paths and titles as private. The viewer does not import old receipts or infer a current pass from cached results. Shared HTML and artifacts omit these records.

## Execution boundary

Only run tests and application code you trust. Each check starts the current Node executable directly with a fresh temporary directory, read-only file permissions for that directory, a minimal environment and a 128 MiB old-space limit. The default check timeout is 10 seconds, configurable from 250 ms to 30 seconds. The suite has a two-minute execution budget and each process has a 64 KiB output limit. Plans support up to 100 checks and 50 named files per check. Inputs must be regular nonempty files, at most 16 MiB each with a 128 MiB read budget per input set. Links and traversal are rejected.

The [Node permission model](https://nodejs.org/api/permissions.html) limits accidental access. It cannot contain hostile code or guarantee network isolation. Use an isolated, network-restricted CI environment without secrets for untrusted builds. Production services, package-manager commands and test frameworks other than `node:test` are outside this adapter. The map builder, agent handoffs, shared exports and viewer cannot start an independent verification plan. The [project console](project-console.md) runs separate HTTP and browser checks against a local test app.
