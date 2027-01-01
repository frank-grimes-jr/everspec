<!-- everspec:local -->
# Restore a usable documentation snapshot

The change author owns the first check. Escalate unexpected coverage removals, unsafe inputs or conflicting evidence to the repository maintainer. The viewer is local. Stop it with Ctrl+C before switching checkouts.

## Journal compaction and rollback

Follow the [offline procedure](../project-console.md#reduce-read-times-for-large-histories) on a stopped project. If the switch is interrupted, preserve the entire metadata folder. After confirming that no writer remains, resolve any stale lease and reopen with a compatible reader. If the switch marker exists and the active directory is missing, recovery restores the original event directory. Never promote a staging directory manually. Compare the verified count and digest with the preflight record before allowing writes.

To undo a completed switch, stop all clients again and preserve the current project separately. Compare the active head with the matching head in the reported backup. If newer records exist, stop here. Replacing that history with the older backup would discard them. Continue using a compatible reader while reconciling the newer history. If the heads match, restore the backup's event directory and head together into a separate copy with the original file permissions. Check the count, digest and assignments there before switching back. A backup from a later compaction may already contain blocks. Use the first uncompacted snapshot if you need an older reader.

## Interrupted agent writes

Use a stopped copy of the project for diagnosis. Preserve the whole `.everspec` folder, including `agent-pending.json`, the event directory, the head, SQLite sidecars and any `agent-interrupted-*.json` files. Do not mix files from different backups. On the next journal read Everspec checks the pending intent against the committed head. It retains committed events and moves a matching unpublished tail into a private interrupted file. A failed write has no acknowledgement. Inspect the affected assignment and its latest sequence before retrying. Never import the quarantined file as a successful report.

For a missing or mismatched committed record, follow the trusted backup procedure below. Verify the expected count and head digest with Agents history or the CLI on the restored copy. Exercise a new assignment and reopen the copy. Check the latest validation against the linked inputs and confirm that Intelligence history opens. Preserve the original until recovery is verified.

If Git protection blocks setup, review tracked local state with `git ls-files -- .everspec`. Remove private paths from tracking through the team's normal review process and assess any previous publication. Run `everspec init` to extend the local exclusions and retry. A tracked ignore file can have a reviewable diff.

## Diagnose

If a quality evaluation disappears from the recommendation, compare the approved plan in **Agents** with the current feature, release type, risk settings and independent evidence. Inspect the latest validation and refresh **Quality Engineer**. Retain older findings for audit. For a changed plan, close the obsolete assignment and use a fresh reviewer session. Restore the agent journal with its matching head as described below.

If the product map fails to load, preserve the full project directory before changing files. Inspect `.everspec/requirements.json` for valid JSON, unique IDs and story references to existing criteria. Restore the plan and criteria together from the same backup. After a revision conflict, preserve pending edits, reload and compare with the latest map before saving. Reopen a feature, inspect its criteria and confirm the expected release is selected in Build. If an older project shows MVP, use **Releases** and **Edit** to reclassify it without recreating the feature.

For a missing GitHub link or validation plan, verify that you opened the project through the launcher. Check the project's `.everspec/console.json` and preserve a copy before restoring a known working version. For amber checks, confirm the local app is running and inspect the [browser prerequisites](../project-console.md). Rerun on disposable test data. Never put a token in the plan.

If a project is absent from **Projects**, check the checkout and the folder printed on the launcher page. Each project needs `spec.md`, `everspec/architecture.json`, `everspec/graph.json` and `everspec/index.html`. Check the terminal for errors and preserve the folder before rebuilding. The default `.everspec-projects/` directory is ignored by Git.

For missing skill attribution, compare the harness project root, plan, profile and registry with the verification command. Inspect the status in Run evidence. Keep the map's `.cache/skill-events` claim files with verification receipts. See [local callback recovery](../skill-attribution.md) before clearing a stale lock or starting a new session.

For missing or inconsistent skill evidence preserve `.cache/skill-updates` alongside the folders below. Stop concurrent writers and compare the registered file with both hashes shown in the proposal. Verify the external registry and owner identity separately. Restore a consistent backup if interrupted during application. Use [owner-signed rollback](../skill-updates.md) only on the exact applied version. Refresh the registry, rebuild the map and verify attribution before comparing outcomes again.

If **Follow-up** reports incomplete history, stop the watcher and preserve the map’s `.cache/verification`, `.cache/build-events` and `.cache/decisions` folders together. Compare the case baseline, decision and run identifiers with a known backup. Do not remove a failing receipt or refresh a decision fingerprint to clear an alert.

For a missing test result, first confirm the map was built with `verify.mjs`. Inspect **Coverage → Run evidence** and compare the build hash, timestamps and check IDs with the receipt in `everspec/.cache/verification/`. A normal build only loads the project record. Stop an active watcher with Ctrl+C before investigating a changed plan.

From the repository root run node skills/everspec/scripts/build.mjs . --docs-check --all-files. Inspect the first failing unit, its source paths and rows. Compare tracked changes and new files with the reviewed revision. A stale browser tab may show an older snapshot.

## Recover

For a journal integrity error, stop the launcher and all agent adapters. Preserve the project folder for diagnosis. Check for a stale `.everspec/agent-events.lock` only after confirming all writers have stopped. Restore `.everspec/agent-events/` and `.everspec/agent-head.json` from one trusted snapshot, retaining read-only permissions. Reopen **Agents** and select **History**. Compare the count and digest with the independent record for that snapshot. Stop on any mismatch. A rollback appends a new event and cannot repair a broken chain.

After a launcher restart, open the new startup URL and reselect the project. Viewer ports can change. For a damaged blueprint, back up the project first. From the checkout, run `node skills/everspec/scripts/plan.mjs PROJECT` and then `node skills/everspec/scripts/build.mjs PROJECT --agent none`, replacing PROJECT with the saved project directory. If the inputs are missing, restore them from backup or import the saved spec as a separate project.

Preserve failed receipts and any unsaved Build draft. Review the plan outside the mapped project, confirm the intended build files and check the failing test in isolation. Rebuild the application before running the [verification command](../verification.md) again. Stop on unexpected code, missing inputs or a stale snapshot. Never copy a passing receipt into place to clear a failure.

For an accidental document change, preserve the working copy. Compare the affected guide with the last reviewed version and restore only the damaged content. If the implementation changed intentionally, update the guide and repeat review. Never paste a new digest to clear an unexplained failure.

If the build regressed, use a separate checkout of the last reviewed revision with its matching policy and guides. Run npm run build there and open the resulting local map. Do not overwrite unrelated working files or promote a failed revision.

## Verify

Run node --test tests/documentation.test.mjs in a disposable environment. The recovery test corrupts a synthetic runbook, requires the check to fail, restores the byte-for-byte snapshot and checks for a passing report without changing policy or source. Stop if the failed control passes or restoration fails.

Record the outcome in verification.md. Recheck the policy, run npm run build, then open Docs and inspect the affected guide. The training project should still show its deliberately unverified recovery scenario.

## Everspec Intelligence

Use Node.js 24+ for the launcher. If observation fails, check that **Agents** can verify the journal. Stop all launchers and adapters and preserve the entire project, including SQLite sidecars, before repairs. Check that `.everspec/intelligence.db` is a regular file with one link and the folder is writable. Before first import, inspect the original `intelligence.json`, `console.json` and any legacy writer lock. Resolve stale locks only after confirming all writers have stopped. Never run old and new launchers against the same project.

Restore a trusted, stopped project backup into a separate folder. Reopen it with a compatible launcher, check the Observer settings, decisions and local run counts, and compare **Agents → History** with the backed-up head. Stop on a mismatch or an unknown schema. Do not delete the database to repair an error. Recreating it could reimport outdated approvals from the original JSON and lose subsequent history. An analytics download cannot restore the database.

For a rejected Intelligence Agent result, check the activity, latest sequence, reporting source and pending controls in Agents. Compare the reference with the reviewed prompt. Ask the harness to correct malformed JSON. If the target feature or evidence scope changed, retain the original history and start a fresh review. Never edit a sealed event to attach a response.
