# Learn from a failure

**Coverage → Follow-up** groups repeated failures, routes unresolved work to a person or team, and compares the original evidence with later checks. Each failed attempt retains its own receipt. The queue is local. It sends no notifications and never changes application code, test policy or approvals.

## Reproduce a case

To make a prevention step part of a reusable skill, [register the skill and its owner](skill-updates.md) before the first run. Choose **Skill updates** on an improved case to see its proposal. You can also link an existing case later. Historical runs without recorded skill use cannot serve as a version baseline.

1. Start the local viewer with `npm start` and select **Explore demo**. In a second terminal run `npm run verify -- --watch`. Use `npm.cmd` on Windows if necessary.
2. Open **Coverage → Follow-up**. Select **DR-3**. The conflict check in the sample fails when a second tab overwrites the only copy of a draft. **Recent evidence** identifies the run, build and test fingerprints.
3. Record the decision owner, observed cause, proposed change, rationale and a concrete prevention step. Explain why the evidence favors this change. Save the decision before testing it. An outdated form cannot silently overwrite a more recent decision.
4. Apply the reviewed change through your normal engineering process. The watcher observes changes to approved inputs. With a one-shot command, run the same verifier twice on the candidate build.
5. Inspect the baseline and confirmation. Choose **Save case evidence** for a private JSON copy. If the case improves, the prevention step becomes available in the requirement’s next build or QA handoff. Select the checkbox and inspect the preview before sharing.

A separate demonstration preserved the first edit and put the conflicting value under a second key. The unchanged suite went from two of three requirements passing to three of three twice. The fixture exercises an in-memory adapter. A production solution also needs atomic writes and a way for the writer to choose a version.

![Confirmed two-writer fix showing the failed baseline, two successful verifications and the decision behind the change](ai-native/follow-up.png)

## Escalation rules

Everspec groups test events by requirement ID and check name. Blocked checks, stale observations, missing checks and setup errors also enter the queue. The CLI prints the routing level and destination. The JSON result includes `followUp.escalations` with the case key, requirement, check, baseline and latest run IDs, destination and next action. A passing test verdict can coexist with unresolved follow-up.

| Trigger | Local destination |
| --- | --- |
| First unsuccessful attempt | The trusted plan's `owner`, defaulting to QA lead for tests or Build lead for proposal failures |
| Second unsuccessful attempt | The plan's `lead` or Engineering lead |
| Third or subsequent attempt, or a recurrence after confirmation | Release owner |

To route an individual check, add `"owner": "Editor team"` and `"lead": "QA manager"` to that check in the [external test plan](verification.md). Review and restart watch mode after editing the plan. Plan edits change the comparison fingerprint. Assign owners before collecting a baseline.

The local server logs failed starter and implementation proposals by mode. It keeps the mode, time, event ID and outcome. It excludes the prompt, spec, patch, raw exception and agent output. A user cancellation is separate from a failure. A standalone HTML file can show existing history and save a case as JSON. For a new offline proposal failure, save the Build log and route it manually. Use the local server to persist cases and decisions.

## Evidence rules

- **Open** means an owner needs to review the evidence and record a decision. A retry alone cannot close the case.
- **Retest needed** means a decision is linked to the baseline. A new decision starts a new comparison. Earlier decisions stay on disk.
- **Needs evidence** means a pass was insufficient. Check for unchanged implementation bytes, changed tests or environment, other failed checks, missing evidence or a decision saved after the run started.
- **Confirming** means one qualifying full run passed. Watch mode schedules one extra run after a qualifying success. It never retries failures until one passes.
- **Improved** requires a failed test, a recorded decision, changed tested files and two consecutive passing suites on the same candidate build. The comparison matches the requirement title, check identity, test code, input paths, plan, Node version, platform and test count. The evidence includes both passing run IDs. This is evidence of an observed improvement under those conditions. It cannot isolate the effect of one edit among several.
- **Restored** means a previously blocked check, setup step or proposal mode succeeded twice after a decision. A restored tool is separate from an improved application.
- **Reopened** means the problem returned. The earlier comparison remains visible and a fresh decision is required. A previously confirmed prevention step is no longer offered automatically while the case is open.

## Local records and recovery

Keep `everspec/.cache/verification/`, `everspec/.cache/build-events/` and `everspec/.cache/decisions/` together. The viewer shows the latest eight observations and five decisions for a case. The original files remain available until the map cache is removed. Back up the folders before replacing a checkout or regenerating a map in a clean workspace. In CI, retain them as private artifacts for subsequent runs of the same project.

Keep secrets out of decisions. Shared HTML exports and artifacts omit the queue. A downloaded case includes private decision notes and fingerprints. Review it before sending it anywhere. Only the selected prevention text and check name can be added to a requirement handoff. The decision owner, rationale and receipts stay local.

Missing or unreadable history, broken decision links and unsafe paths can produce **History incomplete**. The reader limits each JSON file to 4 MiB and each folder to 64 MiB. Preserve and inspect the original files before restoring a consistent backup. A writable local cache is not a tamper-proof audit store. A deleted cache cannot prove that no failures occurred. A startup error can only be recorded if an existing map folder is writable. Check the console for failures before the first map exists.
