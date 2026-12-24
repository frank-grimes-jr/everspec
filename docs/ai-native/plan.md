# Everspec as an AI-native development interface

**Design proposal** · [User intent](intent.md) · [Product specification](spec.md) · [Reuse library](reuse.md) · [Interactive preview](preview.html)

Open `preview.html` from this checkout. Select **Recovery agent**, inspect its failed evaluation and try the sample discussion. Switch to **Infrastructure**, then change the example revision to **Journey failed** and **Verified**. Open **Reuse library** to inspect and save sample code. The project, checks and recommendations are simulated.

**Build** is functional in the preview and the local viewer. Review the written specification, choose **Accept spec and build** and follow its [build console](../using-the-map.md#build-from-a-specification). The preview creates an offline starter patch. A configured local viewer can also request an implementation proposal from the selected read-only harness. Applying a patch and verifying its behavior remain separate steps.

Teams with existing build and QA specialists can [prepare a manual handoff](byoa.md) in either viewer. The external specialist is part of the development team. The Recovery agent in the example is a component of the application under review.

[![Design preview with the Recovery agent marked Broken after a denied write and the Draft editor marked Blocked](preview.png)](preview.html)

## Product decision

Make the application map the place where a builder describes an outcome, reviews the proposed design, directs a local harness and verifies the result. Keep the lifecycle walkthrough as a learning example. In an enrolled project the main boxes represent software and infrastructure.

**Start with one complete journey.** Use the two-tab draft conflict from the existing walkthrough. Keep both saved versions, let a model explain the differences and let an agent retrieve only the permitted versions. A deterministic rule requires the writer to choose. That one journey exercises planning, model quality, tool permissions, infrastructure and end-to-end verification.

| Moment | What the builder sees | What Everspec records |
| --- | --- | --- |
| Write intent | Proposed boxes and arrows update alongside the draft. | Requirement IDs, inferred sources and unresolved decisions |
| Correct the design | “Only I can authorize a replacement” pins a rule. | Reviewed constraints, scoped entity IDs and a reversible diff |
| Accept the spec | Build opens a console with live activity, decisions, files and next checks. | Frozen input, timestamped log and a reviewable patch for this run |
| Select a box | Evidence, an editable next prompt and a scoped conversation | Context boundaries, proposed change and linked checks |
| Commit | Each box shows progress for that revision. | Exact inputs, per-check results, failures and blocked work |
| Reuse | Review a generic scaffold or harness helper and decide whether to save it. | Approved, independently tested version in the private library |
| Review the application | Green requires every box **and** the user journey to pass. | A reproducible verification snapshot with scope, commit and environment |
| Learn from a failure | A missed case becomes a regression test or eval. | The failing example, fix, owner and rerun result |

## Build order and proof

Each slice is independently demonstrable. Paths below are relative to `skills/everspec/` unless prefixed with a repository path. New filenames describe proposed work. Keep runtime dependencies at zero and exercise both workflow and code maps.

### 1 · Keep the same box from plan to code

- Add `scripts/lib/design.mjs` and a versioned input contract. Join accepted entities to separate observations from `scripts/plan.mjs`, `scripts/scan.mjs` and `scripts/lib/infrastructure.mjs`. Update `scripts/build.mjs` and `scripts/refresh.mjs` to retain both sets of facts. Add cross-view bindings and source links.
- Use a fixture with partial implementation. Preserve existing component and resource IDs where possible. Resolve moves by an explicit alias. Keep unbuilt, deleted and unassigned work visible.
- **Exit** — Rename the recovery agent, move its files and add a resource with the same name in a different stack. Demonstrate stable identity, no false merge and no fabricated completion. Rebuild an Everspec map before and after enrollment.

### 2 · Give each status a testable meaning

- Add `scripts/lib/verification.mjs` as a pure reducer over expected checks, observations, scope and receipts. Start with fixture receipts. Use it in the builder and expose the same results through `assets/graph-query.js` and `assets/query-cli.mjs`.
- Extend `assets/viewer.html` and a new `assets/ui/15-verification.js` for behavior icons, labeled status, application summary, evidence details, dependency jumps and keyboard navigation. Make the existing infrastructure inspector available to extensions. Keep Health findings and Recent highlights distinct from current verification.
- **Exit** — Every status in the [state table](spec.md#status-vocabulary) has a positive and negative case. Switching views, hiding a failure or replaying a late receipt cannot turn the application green. Test a small screen, keyboard navigation and a monochrome rendering.

### 3 · Author the design in the map

- Add an Intent editor, structured box and link controls, preview diff and conflict review. Reuse blueprint validation and undo in `assets/serve.mjs`. Extend `assets/graph-query.js` for structured proposals with requirement references. Save only accepted design changes at a matching base revision.
- Extract the useful parts of `assets/ui/06-blueprint.js` into a shared prompt builder for components and resources. Support build, repair, verify and unblock prompts. Keep the explicit offline path.
- **Exit** — From the pilot sentence and explicit instructions, preview both views, reject a proposed write capability, accept a read-only alternative and copy the next prompt. Reload and undo. Check for stale drafts, malformed proposals, missing dependencies and an absent harness.

### 4 · Verify every commit locally

- Add a local verification command, a durable queue and a trusted result importer. Update `scripts/lib/common.mjs` only for bounded Git discovery. Add an opt-in hook installer with uninstall, catch-up and duplicate detection. Never install a hook on launch. Update `assets/serve.mjs` to publish sanitized results, including a disconnected state.
- Start with the entire applicable suite on isolated revisions. Support existing test reports through declared adapters. Add deterministic, contract, infrastructure and journey checks before optimizing selection. Extend `tests/supply-chain.test.mjs` in the repository alongside any new execution boundary. Document the exact commands and permissions.
- **Exit** — Make three rapid commits in a disposable test repository, including a rename and a failing contract. Stop the runner, recover the missed revision and deliver results out of order. Show one run per commit, clean worktree isolation, preserved failure evidence and no false green.

### 5 · Evaluate model calls and agent actions

- Add an evaluation adapter, versioned cases, trace assertions and budget controls. Bind prompts, model configuration, tools, retrieval inputs, datasets and scoring rules to their owners. Use deterministic test doubles for runner tests and explicitly labeled real-model trials for behavioral evidence.
- Compare a reviewed baseline and candidate on the same cases. Start in reporting mode with verification still incomplete. Enable blocking thresholds after the project owner reviews the corpus, failure severity and budget.
- **Exit** — A fluent answer with a forbidden tool attempt fails. A timeout exercises manual recovery. A prompt-only change invalidates the right evidence. A missing model blocks the run. A stub result cannot satisfy a required live-model check. Prove the app-level journey can independently fail.

### 6 · Discuss and safely update a selected box

- Extend the explicit engine adapters in `assets/serve.mjs` and the inspector in `assets/viewer.html`. Start with read-only context preview, conversation and an editable handoff. Reuse the repository's `tests/fixtures/fake-cli/` to verify data boundaries. Keep the selected engine optional.
- Add separately authorized change proposals in an isolated worktree only after the verification path works. Show affected components, resources, changed paths, tests and a reviewable diff. Apply only the approved scope and allow discard. Make exports inert and remove session context.
- **Exit** — Ask about one agent without including another box's private discussion. Reject a stale or expanded patch, a request to edit checks and a proposal to provision resources. Apply a reviewed test change in a disposable project, rerun checks, discard it and verify restoration.

### 7 · Build a separate, opt-in reuse library

- Start manual nominations alongside slice 3. Add `scripts/lib/reuse.mjs` for evidence-backed ranking and catalog lookup. Reuse change facts from `scripts/recent.mjs` and accept bounded helper submissions directly from the harness. Add `assets/ui/35-library.js` for review, search and reuse. Never harvest unrelated harness files.
- After slice 4, verify each candidate in isolation and implement reviewed version writes in a dedicated library service with a single approved root. Add automatic recommendations after slice 6. Keep this permission separate from project edits. Include approved versions in new prompts and test adoption like any other change.
- **Exit** — Extract a retry scaffold and a trace helper into a separate temporary root. Use both in a second clean fixture, keep the domain agent local, reject a secret-bearing candidate, detect duplicates, restore a previous version and prove that no harness tool registered itself. Follow the [rubric and storage tests](reuse.md).

## First engineering milestone

Deliver slices 1 and 2 together behind project enrollment. The first demonstration should take a checked-in example from **Planned** through **Broken** to **Working**, using labeled sample receipts. Deliberately break only the end-to-end journey. The application must remain red while every local box is green. This proves the meaning of the UI before it can direct a harness.

## Review, rollout and recovery

| Risk | Control and proof |
| --- | --- |
| False green is the highest risk. | An independent reviewer challenges the reducer with empty scope, missing mapping, changed policy, disabled evals, forged model text, mismatched commit, duplicate attempts and filtered failures. Require zero false greens in these controls. |
| Inference silently changes intent. | Test proposed and accepted versions side by side. Preserve explicit instructions. Reject stale revisions and retain a reversible design history. |
| Execution or disclosure through an untrusted project | Separate the verifier, harness and viewer. Scope credentials and paths, validate input on the server, test hostile fixtures and keep raw conversations, eval inputs and trace payloads out of exports. |
| Cost or feedback time grows | Measure queue time, elapsed verification time, blocked runs, rerun rate and per-commit evaluation cost. Set project budgets. Keep incomplete work visible. |
| Existing maps break | Enroll one example first. Check the Everspec input formats. Run targeted tests and `npm test`, verify standalone exports and rebuild release checksums when packaged files change. |

**Rollout.** Demonstrate on fixtures, pilot one opt-in repository, then compare automated results to independent manual review on the same commit set. Record false passes, escaped defects, time to first useful prompt and rework after acceptance. Capture the baseline before claiming an improvement. A project owner approves broader use and any release separately.

**Rollback.** Disable enrollment and the optional worker, remove only the hook entry it installed, restore the prior accepted design and rebuild the original views. Retain revision history for audit. Exercise recovery on a temporary project before enabling writes.

**Feedback loop.** For every material miss, record the requirement, failed observation, accountable owner, corrective test or evaluation and evidence after the fix. Review recurring failures and unnecessary checks before increasing automation. Update the project guidance, workflow and tests together when the process changes.

## Decisions before the pilot

- **Project owner** chooses the authoritative intent documents and required user journeys. Default to the four draft-recovery criteria for the example.
- **Engineering owner** selects the harness, approved execution environment and allowed paths. Default to offline planning and copyable prompts.
- **QA owner** accepts the model baseline, critical cases, budget, rerun policy and evidence lifetime. Until approval the AI checks remain unverified.

## Preview verification

The standalone example was tested offline in headless Chrome at 320, 768, 1024 and 1440 pixels. Checks covered all six example revisions, keyboard navigation, the application result across both views, prompt edits, scripted discussion, save and removal of examples, browser persistence and downloads. Each downloaded module passed its three Node tests in a fresh directory. The examples demonstrate the design. A live project, model evaluations, automatic extraction and commit processing still need the implementation and pilot above.
