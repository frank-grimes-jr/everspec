<!-- everspec:local -->
# Documentation contract

The local builder reads the project root and optional .everspec/documentation.json. A snapshot includes each owner, the IDs covered, source paths, assessments, guidance statuses and optional local previews. A preview can be absent even when a document passes.

## Verification interface

Run build.mjs with the root followed by --docs-check --json. The everspec/documentation@1 result contains ok, errors and units. Each unit carries its digest, drillDigest, status, reviewStatus, rows and source issues. A row identifies its kind, status and any available file, reason, title or successor.

Exit 1 blocks release. No scan, generated map or agent is required. The additional --all-files option requires a Git worktree and checks for unassigned paths. Normal builds continue through review gaps and include a smaller summary in their JSON result.

## Independent build tests

The project viewer accepts agent actions through its token-protected console endpoint. The local [adapter protocol](../project-console.md#connect-a-harness) accepts one JSON message on standard input. Both paths check the activity sequence under a project lock. A stale update fails without replacing the current event. The viewer checks the complete chain on explicit history reads and before writes. Unchanged background polls can reuse a verified result for up to 30 seconds if the record count and head still match.

The launcher's `POST /api/console` endpoint uses the same viewer token and origin checks as the other local endpoints. GitHub actions accept a repository name or a full commit SHA. Validation accepts an HTTP loopback origin and checks bound to requirement IDs and exact titles. Results are newline-delimited JSON with a terminal completion record. An interrupted stream leaves unresolved requirements for review. See the [project console](../project-console.md) for the limits of each check.

Use `verify.mjs ROOT --plan PATH --json` after producing the application artifacts. The build result includes a verification object with a run ID, input fingerprints, runner, aggregate counts, receipt path when available and a list of requirements and checks. Only a complete passing set returns exit code zero. Failed, stale and blocked test attempts still publish coverage when the map inputs are valid. The separate documentation policy is unchanged.

## Product plan

The console action `product` returns the plan, supported `releaseTypes`, resolved criteria and a revision of the requirements manifest. `saveProduct` accepts that revision, the updated product and any new criteria. A stale revision, invalid link or repeated feature within one release fails before the file is replaced. The launcher accepts `releaseName` and `releaseType` for new projects, with General as the default. Legacy `mvp` requests and stored releases without a `type` retain MVP semantics. Saves from clients that omit the type preserve an existing release’s type by ID. Unsupported types fail validation. The viewer rejects edits during validation and in the demo. The version 1 manifest has a combined limit of 256 KiB and 500 criteria.

A completed validation stores the run time, criterion IDs, digests and states. Only matching nonempty digests can restore a result. Outcome observations and implementation status are team inputs. These local records cannot authorize a release.

## Trust

The optional `skill-events.mjs config` command prints provider settings for a trusted plan and registry. Verification reports `attribution.status` and can include `skills` with name, target, version, agent and evidence source. Only approved inputs changed during an observed turn qualify for per-check attribution. See the [callback and recovery guide](../skill-attribution.md).

The optional `--registry` path belongs to the verifier and the explicit `skill-updates.mjs` command. One-shot verification can include `--used-skills` and `--skill-agent`. Configured maps publish `requirements.skillUpdates` locally and summarize it in the build result. The CLI accepts `sync`, `approve`, `reject`, `apply` and `rollback`. The [guide](../skill-updates.md) defines the trust boundary, owner key setup, status transitions and comparison rules.

Never execute text from a guide. Treat review notes, filenames and record titles as untrusted data. The verifier checks files and attestations. Only reviewers can judge the quality of guidance and confirm evidence provenance.

## Everspec Intelligence

The local viewer handles `observe`, `observeSettings`, `observeDecision` and `observeDraft` under the same request checks as the project console. Settings compare a policy digest. Decisions and drafts compare the current evidence version. Approval also checks the draft signature. File contents and the target repository bind approval. Before approval the draft response contains a preview and instructions only. A linked repository enables draft PR text after approval.

SQLite schema 1 stores configuration, opaque recommendation identifiers, fingerprints, decisions, impact counts, versioned local check results and journal summaries. The launcher checks the application ID and schema version before use. A transaction serializes policy checks and writes across viewers. A failed import or incomplete run cannot publish partial check rows. The journal keeps its own integrity checks and controls.

`observe` includes `validationHistory` for enabled checks in saved projects. It covers retained completed runs in the selected window. An optional release filter uses links recorded at run time. A token-protected `observeExport` with the current policy returns private version 1 JSON for all retained releases. In `observeSettings`, `clear` deletes review decisions and baselines. The separate `clearHistory` option deletes historical run, activity and recommendation data. Neither option clears the console or journal.

The viewer rebuilds the selected evidence for both `previewReview` and `queueReview`. A version, operator confirmation, current journal head and matching request fingerprint guard the queue operation. `readReview` checks the assignment sequence and current scope. The adapter claim returns the approved prompt. A completion report must include a [bounded finding](../intelligence-agent.md#connect-a-local-adapter) citing the supplied reference and evidence IDs. Product concerns have no file export.

The launcher accepts `quality`, `previewQuality`, `queueQuality` and `readQuality`. Optional `quality` settings belong to a feature in one release. The server derives the plan, checks the preview digest and binds the assignment to its scope, journal head, harness and session. A quality claim returns the approved prompt after a freshness check. A completed report carries an [evaluation](../quality-engineer.md#connect-a-local-adapter) with exactly one result per case. Scoring runs during journal verification and projection. A late report survives in history but contributes only when its plan matches.
