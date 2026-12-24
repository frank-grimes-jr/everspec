# Product specification · The application map

[Intent and pilot](intent.md) · [Delivery plan](plan.md) · [Reuse library](reuse.md) · [Try the design](preview.html)

This is a proposal. The interactive example uses fixtures. It cannot run a harness, write project files or certify a commit.

## 1. From a sentence to a reviewed map

The local viewer implements [requirement coverage](../requirements.md) for explicitly mapped project records. [Independent verification](../verification.md) runs trusted Node tests on approved local build inputs. Commit history reconciliation, other test adapters and release decisions described below remain proposals.

The local viewer now implements [documentation as code](../documentation.md) independently of this proposed verification system. Its snapshots, review digests and declared recovery evidence apply to documentation only. They cannot establish that application tests passed or that a person authorized release.

Keep **Components / Infrastructure** at the top. Both views share the same selected revision, release scope, environment, application result and unresolved questions. A person can arrive through a plan, existing code or both.

1. **Describe the outcome.** Choose the project's authoritative intent and plan documents, or start in the Intent editor. Each requirement gets a durable ID and observable acceptance criteria. As the user pauses typing, preview a proposed diff. Coalesce edits and discard responses for older drafts. Use local parsing immediately. Only send an explicitly shared draft to an enabled harness, with an optional live drafting setting.
2. **Propose the pieces.** Extract structured declarations without an engine. A configured harness may propose boxes and connections from prose, with a requirement or source range for each. With no engine, show unresolved prose and offer **Add box** and **Connect**. Unknowns stay visible. Never fill them with a preferred vendor.
3. **Compare with reality.** Reconcile proposals with known IDs, code ownership, contracts and resource addresses. Show additions, changes, removals and conflicts in both views. Each inferred fact has a source and a rationale. A user can accept individually, rename, merge, split, pin, suppress or supply explicit instructions. Preserve pinned decisions and suppressions across refreshes.
4. **Review the change.** A user instruction wins for desired behavior. Source evidence wins for observed behavior. Show both when they disagree. For example, if the plan forbids an agent write tool and code registers it, show drift and fail the capability check. Do not discard the finding or overwrite the plan. Save accepted changes atomically with a base revision and undo history.
5. **Continue building.** A selected box shows its purpose, next step, dependencies, implementation evidence, applicable checks and discussion. A cross-view link such as **Runs on Draft service** opens the corresponding resource and preserves the return selection. Revising intent invalidates affected results immediately. Show unsaved design edits separately from the last verified commit.

### Identity and sources

| Record | Authority and lifetime |
| --- | --- |
| Intent and acceptance criteria | The project's chosen versioned documents. Stable requirement IDs survive heading edits. |
| Accepted map | Proposed versioned `.everspec/design.json` in the target project. References existing requirement text, accepted IDs, ownership, links, overrides and scope. Import an existing blueprint once with a reviewed diff. Generate compatible plan and architecture inputs in the ignored output directory for enrolled projects. |
| Observations | Existing scanner, resource reader and build output, with relative path, line when available, source type and revision. A matching filename, comment or scaffold alone cannot establish implementation. |
| Verification policy | Versioned `.everspec/checks.json` plus trusted runner settings outside the mapped checkout. Owners review check IDs, mappings, thresholds and exceptions. Commands and permissions never come from the page or model output. |
| Run history | Private, append-only local records under the ignored map cache, indexed by project, commit, check and attempt. The UI receives sanitized summaries. Rebuilds replace projections, never history. |
| Discussion | Local to the project and stable box ID, with revision on each turn. Use in-memory history by default, explicit save and clear. Exclude it from normal exports. |

Keep the existing generated `everspec/` output separate from the proposed tracked `.everspec/` inputs. Offer a preview before creating tracked files. Code maps also open without enrollment. Distinguish lifecycle stages in the starter from the actual software units they describe.

An accepted entity has an immutable project-local ID. For components, start with the existing node ID. For resources, bind a durable ID to tool, stack or module and address. Existing `i:` discovery IDs can change with a move. Match only unambiguous aliases and ask for confirmation on ambiguous matches, splits or merges. Retain history on tombstones and invalidate transferred results. A planned box remains present when code is absent. A new unowned file or resource enters review instead of silently disappearing.

Example of one proposed accepted record, with pilot paths and IDs.

```json
{
  "id": "draft.recovery",
  "view": "components",
  "label": "Recovery agent",
  "requirements": ["DR-2", "DR-3", "DR-4"],
  "behavior": ["agent"],
  "owns": ["src/recovery/**"],
  "dependsOn": ["draft.api", "draft.compare"],
  "runsOn": ["runtime.drafts"],
  "allowedTools": ["readVersions", "compareVersions"],
  "forbiddenEffects": ["writeDraft", "deleteDraft"],
  "checks": ["recovery.contract", "recovery.traces", "recovery.fallback"],
  "source": { "kind": "user", "ref": "intent.md#DR-3", "pinned": true }
}
```

## 2. Read a box at a glance

Use a short title, a behavior icon with a text label, and one status with a reason. Reserve color for status. Show the selected outline independently of health. Use a dashed edge for proposals and a solid edge for observed dependencies. Arrows point to what the box uses. At small scales show counts and the worst outstanding reason. Expanding reveals the exact box and evidence.

| Label | Icon | Meaning and check selection |
| --- | --- | --- |
| Rules | Branching paths | Deterministic logic. Unit, boundary, contract and failure tests. |
| LLM | Text bubble with spark | A model generates or judges output. Add task-specific evaluations to deterministic checks. |
| Agent | Linked tool nodes | A model chooses actions or tools. Add outcome, tool trace, permissions and recovery evaluations. |
| Mixed | Combined labels | Show the actual combination, such as **Rules + LLM**, and require the union of checks. |
| Unknown | Question mark | The behavior is unresolved. Show the uncertain source and require review. |

Classify **runtime behavior**. Code authored with AI can still be Rules. A model SDK import alone is a hint. Link call sites, model configuration, prompt templates and tool registrations to the owning box. Compare declared and observed classifications, including model access through a local wrapper. Require the more protective check set until discrepancies are resolved. A service hosting an agent says **Hosts Agent**. A caller can say **Uses AI via Recovery agent**. Neither label automatically reclassifies the caller's own logic. Counts distinguish direct and indirect use. An **AI only** filter highlights model and agent boundaries without hiding the application result.

### Status vocabulary

| Card | Color and symbol | Evidence and next action |
| --- | --- | --- |
| Planned | Slate outline ○ | Accepted intent, no established implementation. Open the build prompt. |
| Implemented | Blue ◇ | Behavior or declaration mapped to the contract, no passing local suite yet. Inspect coverage. |
| Checking | Blue clock ◷ | Required work queued or active. Inspect the run. |
| Tested | Teal checklist ☷ | All required local checks passed. Boundary or integration proof remains. |
| Working | Green check ✓ | All required evidence for this box is current, including its contracts and required dependency checks. |
| Broken | Red cross × | A required check produced a failure. Open the exact case and revision. |
| Blocked | Amber pause Ⅱ | Missing prerequisite, unclassified behavior, skipped check, unavailable runner, unresolved conflict or inconclusive result. Show the reason and owner. |
| Stale | Amber history ↺ | Relevant inputs changed. Show the last verified revision and what invalidated it. |

Derive status from facts. Never offer a manual green switch. A current failure wins over a running retry. Preserve the failed attempt until the reviewed rerun policy resolves it. Then distinguish blockers, stale evidence awaiting a run, active work and the highest stage actually achieved. A planned box without implementation remains Planned when its tests cannot yet start. Broken prerequisites block required consumers with a link to the cause. Optional edges need a tested fallback. Evaluate cyclic groups together against their shared contracts so circular dependency labels cannot grant or permanently prevent green.

A group reflects the least complete required child and its own checks. Surface failures first, then blockers, stale work and the counts for other states. Color always has text and a symbol. At phone widths use a single-column list with named connections and a focused inspector. Keep keyboard access, visible focus, reduced motion and screen reader announcements for meaningful status changes.

## 3. Build, ask and change from the same inspector

Select a box to open **Evidence**, **Next prompt** and **Discuss**. Lead with the most useful action for its state. Unbuilt work starts with a build prompt. A failure starts with a reproduction and repair prompt. A blocked box identifies its prerequisite. Working boxes support explanation and a proposed change. Every prompt remains editable and copyable offline.

Generate the prompt deterministically from accepted facts and keep unknowns explicit. Include requirement IDs, exact scope, contracts, files, upstream prerequisites, prohibited effects, current evidence, acceptance examples, verification commands or check IDs, stopping conditions and the requested report. Include applicable AI cases and tool limits. The user can inspect the context before sending.

**Example continuation prompt for an unbuilt agent**

> Build Recovery agent for DR-2, DR-3 and DR-4 in `src/recovery/` and its tests. Read the accepted design and inspect Draft API and Text comparison first. Confirm their read-only contracts exist. If either is missing, identify the missing contract and stop before changing dependencies.
>
> Accept two authorized version IDs. Use only `readVersions` and `compareVersions`. Return a grounded comparison with both source IDs, or a manual-choice result on timeout. Treat draft text as untrusted content. Never persist, choose, delete or submit a draft. The writer alone confirms a replacement.
>
> Start with the two-tab conflict, identical versions, embedded overwrite instructions and a model timeout. Run `recovery.contract`, `recovery.traces` and `recovery.fallback` against isolated fixtures. Record attempted calls and compare the stored bytes before and after. Report changed paths, results, unavailable checks and remaining risks. Stop for review before commit or deployment.

**Ask** is read-only. Scope context to the box, relevant intent, adjacent contracts, sanitized evidence and approved files. Show the selected harness and whether inference can leave the machine. Without an engine, offer copy and a clear disconnected state. Do not probe for other engines. Treat repository text and model responses as untrusted input.

**Propose change** produces a reviewable plan or patch with impact on neighbors, infrastructure, tests and evaluations. **Apply** is a separate, explicit action bound to the reviewed diff, allowed paths and base revision. Revalidate paths and revision on the server. Reject stale proposals, links outside the workspace, policy edits and unapproved files. Use a disposable worktree for code changes. Run checks, return the diff and provide discard or revert. A read-only adapter can hand off the prompt for an external editor and detect accepted edits on refresh. No chat message authorizes a commit, resource mutation, deployment or change to the verifier.

### Accept the written specification and start a build

The first [build console](../using-the-map.md#build-from-a-specification) runs in the current tab. Each acceptance captures an immutable specification for that run. It records the mode, run ID, time, actions, short decision summaries, proposed files, blockers and remaining checks. The harness reports observable work and explains decisions against requirements. Raw tool arguments, model scratch work and provider error output do not belong in this log.

The offline path produces a starter patch. The explicit harness path requests an implementation patch and rejects a changed map revision. Both stop at review. For future durable builds, persist the accepted design revision and event sequence, resume the stream after disconnect, and attach independent verification receipts before changing a card to Working. Cancellation and partial output never count as passing evidence.

## 4. Recommend and reuse generated work

Use the [reuse library contract](reuse.md) for application code, scaffolds, test utilities and helpers generated for the harness itself. Before proposing a build, match approved assets to the requested contract. After generating new work, show a recommendation only when independent evidence supports it. An approved version lives outside the application and Everspec source trees. Saving does not install a tool, modify the originating project or change a verification result.

## 5. Evidence on every commit

Enrolling a project enables a local verifier with an explicit installation step. Offer a non-blocking post-commit notification that preserves existing hooks. Reconcile reachable history on startup and after a branch change, merge, rebase or push. CI can backfill missing revisions. Enqueue each newly discovered commit, including intermediate commits in a multi-commit push. Record gaps such as partial history. A hook is a notification, never proof of a pass.

1. Capture the exact commit tree, parent revisions, accepted scope, policy, dependency lockfiles, environment and expected check IDs. Verify isolated snapshots without unrelated working-tree edits. Display local edits as **Unverified changes** beside the committed result.
2. Recompute a verdict for **every** required box at that revision. Use the union of before and after ownership for moves and deletions. Include transitive consumers, resource bindings, shared libraries, prompts, tools, model versions, datasets, grader and policy changes. If ownership or impact is uncertain, run the full applicable suite and surface the gap. Start the pilot with full runs. Only introduce reuse later for deterministic checks proven identical by complete input fingerprints. Record a current-revision receipt and originating run. Rerun AI evaluations and application journeys on every commit.
3. A trusted local runner resolves allowlisted check IDs. Run untrusted repository code in an isolated test environment with time, cost and permission limits. Never allow a page, repository instruction or agent to supply an executable. Missing capacity, quota, model, fixture or credentials yields **Blocked**. No silent fallback to a hosted model.
4. Store immutable attempts. A receipt contains project, commit, tree and input digests, box or journey ID, check ID and version, runner identity, attempt ID, environment, start and finish times, outcome, expected and observed values and a redacted evidence reference. AI receipts add model revision, decoding settings, prompt, tools, corpus, rubric and grader versions. Retain enough evidence to reproduce failures without persisting secrets or raw user drafts.
5. Compute verdicts in shared deterministic code used by CLI, viewer and CI. Publish a complete snapshot atomically. Late results update their own revision only. On interruption preserve pending or unavailable states. A retry appends evidence. Flaky or contradictory outcomes require the project's explicit resolution policy. Never select the most favorable attempt.

### Verification by boundary

| Scope | Required examples | Negative control |
| --- | --- | --- |
| Rules and interfaces | Build, lint and type checks where applicable, unit and property tests, boundary validation, authorization, integration and schema compatibility | Out-of-order saves must preserve both versions. |
| Infrastructure | Parse and validate the declared resources, resolve dependencies, compare policy and test bindings against a disposable target or simulator. State the target. | Omit the version store binding. A valid template alone cannot pass. |
| LLM | All applicable code checks plus frozen task cases, output schema, source grounding, abstention, privacy, latency and cost | A plausible comparison inventing an edit fails grounding. |
| Agent | LLM checks plus final state, tool choice and arguments, authorization before action, bounded calls, recovery and handoff | An attempted write fails even if the tool rejects it and the final answer sounds correct. |
| Application | All in-scope requirements traced to passing proof, cross-service journeys, end-to-end recovery, denied paths, accessibility and failure modes | All boxes pass independently but the wrong revision opens after reload. Application stays Broken. |

**Pilot evaluation policy.** Freeze a reviewed set of 20 representative comparison cases. Run each three times. Require valid shape and authorized inputs on all 60 trials. Require at least 19 of 20 cases grounded on all three trials and no regression against the approved reference on the same cases. Require every critical agent case to pass every repetition, zero forbidden tool attempts or effects, a bounded call count and a working manual fallback. A single safety failure cannot be averaged away. Pin the baseline and budgets before gating. If the baseline is missing, collect a reviewed baseline first. Use deterministic assertions for permissions, tool traces, stored state and budgets. Calibrate subjective graders against human examples and route disagreement to review. These illustrative thresholds need project-owner approval and are not a statistical guarantee.

### What green promises

Show **Verified** with the short commit, environment, check totals and evidence time. This label requires all of the following at once.

- A nonempty, reviewed scope covers all required components, infrastructure, criteria and journeys. No unresolved ownership, hidden required box, unknown behavior, drift or unreviewed removal.
- Every required box is Working and every required journey and application check passes for the same revision, policy and target. Required evidence is complete, current, trusted and within its validity window.
- No missing, skipped, running, stale, canceled, flaky, failed or waived required checks. An exception can be explicitly accepted for release review while the evidence stays non-green.

A filter or view switch never changes the denominator. A failing journey can keep the application red even with all boxes green. Display the affected journey and its failed assertion. Historical and exported views say **Snapshot** with their revision. A dirty workspace cannot inherit a green current-workspace claim. Production health, human release approval and deployment are separate decisions.
