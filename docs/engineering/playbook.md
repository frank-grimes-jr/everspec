<!-- everspec:local -->
# Changing documentation checks

## Development sequence

For a change to lifecycle or agent state, run the [browser workflows and recovery checks](verification.md) and compare the viewer with the CLI using the same saved criteria and releases. Inspect stale evidence and workspace conflicts with two clients. Verify the package with `node tools/checksums.mjs --check .`. The browser job runs on Node 24 with Chromium.

Use disposable fixtures with `EVERSPEC_TEST_SHOTS` pointing to a private directory. On a browser test failure, look for the test's error text and a screenshot of each available page. A failure before a page opens may only have text. The CI test step also writes `tests.log` and preserves the failing exit code. Inspect the `browser-evidence` artifact before retrying.

Run `node --test tests/start.test.mjs tests/product.test.mjs tests/console.test.mjs` to verify project isolation, release scopes, stale saves, local HTTP checks and GitHub response handling. After [installing the optional browser adapter](../project-console.md), set `EVERSPEC_TEST_BROWSER=1` for the same command to exercise Chromium. The browser tests use disposable projects and simulated GitHub data. Set `EVERSPEC_TEST_SHOTS` to a temporary directory to review desktop and phone layouts.

The initial tests reproduced three gaps. A changed source tree could escape review, an incomplete runbook had no release consequence, and a shared map needed a privacy boundary. The implementation started with the read-only verifier, then connected map generation, both Build modes and CI. A synthetic draft example exercises the user journey.

## Extend a rule

Start with a passing disposable project in tests/documentation.test.mjs. Change one input and assert the specific failure. Keep build.mjs and the viewer on the same status calculation. For a new guide type, update the validator, starter templates, viewer labels, example policy and documentation guide together.

Exercise the map from a component and a resource on desktop and mobile. Check a shared export for local text. Rehearse recovery using the runbook and include the result alongside any changed instructions.

## Handoff

Review the whole source diff before changing an assessment. Capture significant choices under docs/decisions. Keep accepted decisions available and link their replacements. Explain any changes to coverage in the pull request.

## Everspec Intelligence

Use Node.js 24+ for `node --test tests/intelligence.test.mjs tests/start.test.mjs`. Exercise migration, retention, interrupted validation, stale tabs and closed-database recovery in a disposable project. With the browser flag enabled, check the private JSON download, clear the analytics and compare the remaining console summary. Under Node.js 18, run the mapping tests and check that both launcher entry points explain the runtime requirement.

Add a criterion, follow a starter suggestion and record a failed check. Verify its evidence links before approval. Apply the patch in a disposable product checkout. Review a linked repository handoff without sending it. Mark the change adopted after a trial and check that only newly started, finished assignments contribute to the comparison. See the [product walkthrough](../intelligence.md).

Preview a review for two related features. Confirm that the request includes no session references, then claim it with the selected harness. Test a pause and acknowledgement before returning a finding. Compare the result with the original event in Agents. Verify that an approval for an earlier suggestion cannot unlock the new draft.

Run `node --test tests/quality.test.mjs tests/console.test.mjs tests/start.test.mjs` with the optional browser flag above. Include a wrong-record fixture, duplicate IDs and a missing observation. Check an exact AI answer across three separate trials. Change the scope and confirm the original evaluation remains in history while the current assessment asks for new evidence.
