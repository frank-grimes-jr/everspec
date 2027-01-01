<!-- everspec:local -->
# How documentation reaches the map

## Current project state

The launcher and CLI use the delivery model in `tools/console/delivery.js`. A live check is provisional. Only completed, matching results can contribute a local pass. An outcome dispute, failed quality assessment, unresolved objection or changed shipment scope supersedes an invitation to review. Shipment remains a record of a past deployment. The viewer polls safe file metadata for implementation and evidence paths, then rechecks content through the requirements reader. While a draft is open the saved revision stays fixed and a warning identifies stale evidence.

The project service merges named views and expansion state by key under the settings lease. A tab sends its previous snapshot so edits to the same preference can conflict without deleting changes in another tab. The overlap model groups active editors by feature scope and counts competing identities. The inspector and CLI read ten peers at a time.

Journal clients verify the committed prefix before taking the publication lease. Under that lease they reconcile any pending intent, verify the suffix and head, check the expected activity sequence, and publish the new head last. Head publication commits a write. An exact matching intent with no published head permits quarantine of the unpublished tail. Unexplained mismatches still block history.

Writes publish one JSON file per event. An offline command can group 256 consecutive events in a JSONL file named for the first sequence. A block changes the physical file count while preserving event order, individual digests, the chain and head. The reader checks the expected files and verifies every record in each block. Compaction verifies a staged directory before swapping it under the writer lease. A marker allows recovery between the two directory renames.

For long journals the viewer verifies up to 16 individual files or one 256-event block before yielding to the event loop. It takes the publication lease after this preparation. It accepts up to four concurrent preparations per project service. A busy response asks the caller to retry. The full verification cost still grows with history length. A process can commit a record and lose its response. Inspect the sequence and current assignment before resubmitting a request.

## Starting a project

The full application reads repository graphs as data. The browser and CLI share `tools/console/service.mjs`. The harness adapter keeps its own event source and sequence checks. The runtime command list in `tools/console/capabilities.json` drives both CLI routing and discovery. The plugin can inspect the catalog and compare viewer fingerprints without running code from the repository. A saved product revision and a per-project lock protect concurrent edits during validation.

`npm start` runs `tools/start.mjs` on loopback. The launcher serves `tools/home.html` and lists complete projects under `.everspec-projects/`. Creating a project saves the specification, planned requirements and blueprint inputs in a unique directory. The standard planner and builder produce a map for the offline starter's feature and acceptance test files. New and reopened projects open on the product map. Architecture opens the technical blueprint. The optional demo starts its tour separately.

The shared `delivery.js` and `agent-index.js` modules calculate lifecycle evidence, component impact and agent signals in the viewer and CLI reports. The same Build module produces starter patches and handoff text. `mutations.mjs` converts focused edits into one revision-checked product save. Both clients must preserve links to task history.

`coordination.mjs` publishes validation progress for other processes. Only the owner runs checks. Controls carry the assignment ID and last observed sequence. Visible tabs compare project changes, refresh current data and preserve drafts at their original revision. This mechanism is separate from the viewer software update check.

The launcher reads the product plan from `.everspec/requirements.json`. A feature can belong to several releases. Each feature and release pair has its own scope, stories and progress. A story links to criteria by ID. The viewer indexes those links against mapped components and matches repository paths against GitHub diffs. Opening a feature limits Build to that scope. Overview offers a release or the original spec.

The viewer, validation runner and local adapter CLI share a per-project journal through `tools/console/fleet.mjs`. The journal records assignments and reports in sequence. The Activities view derives each current state from those events. The Event viewer shows the assignment as it stood at the selected event. A feature scope ID links an assignment to its release. The demo keeps events in memory. Standalone exports omit the journal.

The project console reads the latest matching local validation results from `.everspec/console.json`. It combines them with implementation status and outcome observations on the map. It does not infer production impact from a successful test.

Each open project has its own local viewer process and port. The launcher starts the server from this checkout and supplies the map directory as its working directory. The local server adds the Projects link and saved Build input to the served page. Those fields stay out of standalone exports. The example uses a separate directory and starts only through **Explore demo**. Closing the launcher disconnects its viewers.

## Inputs

The checkout entry point in `tools/console/viewer.mjs` attaches one script and a token-protected POST handler to the served map. The standalone server has no handler registered. The launcher stores the repository identifier, test plan and most recent completed result summary outside the served directory. It reads GitHub data on demand and streams check results to the requesting tab. The optional browser adapter resolves from the checkout. Validation does not write independent verification receipts.

The project owns Markdown and the review policy. The plugin owns the validation rules. A unit uses its map ID to connect guides to components, workflow steps or infrastructure. Multiple IDs can share one owner.

## Data flow

The reader in scripts/lib/documentation.mjs computes the report once per build. The standalone release check uses the same reader without previews. The map builder embeds the local report in graph.json and index.html. The UI extension 46-documentation.js reads that snapshot and registers overview, item and infrastructure panels.

The offline starter in 45-build.js emits proposed guides and policy in a patch. A configured read-only engine receives documentation obligations in serve.mjs. Both paths end at human review. Shared exports and artifacts omit the report.

## Viewer legend

In `assets/viewer.html`, `renderMapKey` groups the cards and connections actually drawn after projection and filtering. The key shares icon, color and line definitions with the map. A pinned highlight uses separate SVG classes so the current selection and guided flow survive a preview. Only the open or collapsed preference is saved. The key requires no server, new graph fields or release evidence from the mapped project.

## Agent handoff

`assets/ui/45-build.js` builds a plain text request from the visible specification, the chosen specialist and optional dependencies. QA can include a proposed diff with separate consent. A completed build supplies its frozen specification and a copy of the proposal. Changing the review text leaves the original result intact. The form has no tool discovery, process launch, agent response ingestion or server call. Shared HTML exports omit Build. Direct execution and independent verification are separate proposals in [Bring your own agent](../ai-native/byoa.md).

## Requirement coverage

During an ordinary map build, `scripts/lib/requirements.mjs` reads the optional `.everspec/requirements.json`. The project reader shared with documentation rejects unsafe paths, directory links and oversized inputs. Each criterion binds its ID, text, target IDs, declared participants, review, checks and file digests to a snapshot. Only an exact, complete record qualifies as Recorded. A reported failure takes precedence even when its inputs are stale. A missing card is never silently reassigned.

The local extension `assets/ui/47-requirements.js` groups IDs by map card and ancestor, previews opted-in evidence as text and passes a selected criterion to the manual handoff in `45-build.js`. The build and export paths omit the report from artifacts and shared HTML. These records are separate from documentation checks and do not grant release approval. See [Requirement coverage](../requirements.md) for the data format and limits.

## Independent verification

Only `scripts/verify.mjs` supplies a test executor to `publishMap`. The ordinary builder and server have no command for executing a check. The external plan binds one project and an explicit set of requirement IDs, titles, check names, test modules and build files. `scripts/lib/verifier.mjs` copies the approved bytes into fresh temporary directories. The Node reporter sends counts and failure categories on a dedicated pipe. Raw output and assertion data never enter the graph.

The verifier checks its input fingerprint again after execution and flags changed runs. It creates a new JSON receipt under `everspec/.cache/verification/` and returns a result for the current map. The Coverage panel keeps reviewer findings separate from observed results. Only the opted-in watcher repeats verification, one process at a time. The viewer defers refresh while Build work needs saving. See [Independent verification](../verification.md) for the plan and runner limits.

## Boundaries

The opt-in [harness bridge](../skill-attribution.md) reads bounded callback input through `scripts/skill-events.mjs`. It compares approved inputs at turn boundaries and retains a single completed observation beside the external registry. The verifier alone claims matching events for a map, using an exclusive per-event file. Test outcomes remain independent. The watcher may wait briefly for the end of a turn and responds to a new observation even when the last polled bytes match.

The [skill update workflow](../skill-updates.md) separates observation, recommendation, owner review and application. The verifier reads the optional external registry and records declared skill versions. The builder replays cached proposals against independent receipts. Only `scripts/skill-updates.mjs` handles private keys or replaces a skill. The application command resolves targets and public keys from the explicit registry and reconstructs the proposed addition before accepting a signature. The browser only displays the local projection and copies command templates.

The build and local server share `assets/improvements.mjs`. It reconstructs [failure follow-up](../follow-up.md) from verification receipts, build outcomes and decision files. The projection never grants a test pass. Cases use requirement ID and check name, with separate groups for setup and proposal modes. The token-protected API checks the latest version before accepting a decision. The server chooses the file path and timestamp. A confirmed improvement requires a changed input, comparable evidence and two complete passing suites on the same build. A later failure reopens the case. The viewer can add a confirmed prevention step to a reviewed request.

There is no installed hook or persistent worker. Review digests cover declared inputs, independent of generated maps. See ADR-001 for the release boundary and EDR-001 for the review and rehearsal fingerprints.

## Everspec Intelligence

The checkout launcher and project viewer require Node.js 24+. The standalone skill and portable viewer run on Node.js 18+ without importing the launcher. `tools/console/intelligence-store.mjs` opens a private SQLite database under each saved project's `.everspec` folder. The database has no network service. A first-use transaction imports validated legacy decisions and the available local summary. The demo bypasses disk storage.

The launcher records completed runs and their criterion digests, with scope links from the starting snapshot. The console keeps the latest result separately for the product map and Quality Engineer. The Observer indexes pseudonymous assignment and finding metadata from verified activity and records changed recommendations with aggregate evidence. Adoption metrics link to a specific decision and observation. Repeated polling of identical evidence creates no new snapshots. The local database cannot attest to independent verification or replace a damaged journal.

The launcher projects a verified agent journal, current product snapshot, linked skill registry and latest validation into release and feature recommendations. The Observer runs local rules on demand. The browser polls while visible. No daemon, provider integration or repository write access is required. The [product handoff](../intelligence.md) is a separate export after human review.

A user initiates a review from Agents or Intelligence. The viewer builds a small evidence snapshot from linked Observer cards. A queued Intelligence Agent activity owns the approved snapshot. A trusted adapter or manual handoff supplies the external reasoning step. Current findings feed the recommendation view. Review assignments never contribute to recurring work counts.

The [Quality Engineer](../quality-engineer.md) reads release scope, dependencies, current criterion digests and project activity on demand. It produces local, advisory assessments. The agent journal stores approved assignments and reported trials. Quality activities are excluded from the Observer's recurrence counts. Only the independent verifier can produce an independent pass. The JSON record check runs through the existing local validation adapter.
