# Working with a project from any harness

Run `node <skillDir>/scripts/status.mjs <root> --json` first. Read `discovery.app.cli` and `discovery.app.available`. Throughout this guide, `everspec` means `node "<app.cli>"` or the equivalent linked executable. Use the trusted installation path. The working directory can be any repository.

```sh
everspec status --json
everspec capabilities --json
everspec help feature.update --json
everspec summary --json
everspec next --json
everspec product --json
everspec agents --json
```

Use an explicit folder after the command to select a different repository. Otherwise discovery walks up to the closest Everspec project or Git root. `status` reads metadata without creating files, opening SQLite, starting a server or accessing a model. It identifies the selected installation, Node runtime, available commands, installed viewer build and running viewer. Compare `viewer.updateAvailable` when a full viewer is running. This compares local builds only. The build identifies the installed viewer files even between version bumps.

## Opening and setup

- Use `everspec open --json` for an interactive full session. A project missing setup opens the launcher with the path prefilled for confirmation, reported as `mode: "setup"`. `--no-open` starts or reuses a viewer and returns a URL for an embedded browser. `--headless`, `--unattended`, `EVERSPEC_UNATTENDED=1` and `CI=true` suppress both server and browser startup. In these modes `open` returns discovery only, including when combined with `--init`.
- With permission to set up the repository, `everspec init` creates the missing files. `everspec open --init` combines setup and launch interactively. Existing maps retain their architecture, descriptions and graph. On an unmapped Git repository the initial map groups files by folder. Review and refine the architecture with the mapping tools. Existing plans and incomplete maps need their own build or refresh first.
- Use `everspec open --standalone` for a trusted, previously generated portable map. Node 18–23 supports discovery and standalone viewing. A skill-only installation can run `scripts/open.mjs` directly. Never execute an unfamiliar repository's copy of a viewer script. Rebuild portable files from the trusted installation first.
- The full viewer uses the installed renderer with local graph data. It runs with Ask disabled and exits after the last tab has been closed for about 15 minutes. Browser access is optional for project commands.

## Project operations

Use `--json` for a single `everspec/cli@1` response. Project operations return `result`, lists return named arrays and discovery returns `app`, `project` and `viewer`. Use `--stdin` with one JSON object for input. No input value can change which operation the command invokes. Exit 1 indicates an error. Exit 2 means validation ran and at least one requirement needs attention. Check `passed` before calling the run successful.

| Command | How to use it |
| --- | --- |
| `releases`, `features`, `product` | Inspect releases, features, per-release scope, checks, component targets and the latest run. |
| `product.save` | Supply the current `revision` and the whole edited `product` returned by `product`. Preserve existing IDs. Optional `additions` are objects with a fresh `P-<UUID>` ID, title and array of target IDs. Link each new ID to a story's `checks`. Reread after a conflict. |
| `agents` | Get current activity, assignments, requests and recorded evidence. Progress outside Everspec is visible only when reported. |
| `quality` | Optionally supply `release`. Use the returned stamp with `quality.preview`. Review the prompt and obtain approval before `quality.queue`. Queuing creates a handoff. The harness still needs to claim and perform it. |
| `validation`, `validate` | Inspect the stored plan, then supply the current product revision and an explicitly reviewed plan with a loopback URL and checks. Each check identifies the exact requirement ID and title, kind, path and expected response. Never execute a stored plan automatically. |
| `intelligence` | Read current settings and observations. This opens the local SQLite store and can import prior project history. `intelligence.export` requires the current policy. Settings and decisions require user authorization and current evidence. |

## Finding and completing work

Use `everspec --help` for a searchable list, `everspec help agent.claim` for an example and `everspec --schema` for every installed command and its JSON inputs. Dotted and spaced command names work. Use `--release first` or `--stdin` with one JSON object. Use the flag spelling shown in the schema for camel-case inputs. Keep a field in one place. Errors include `code` and `recovery` with help and inspection commands. On conflict, reread the current record before deciding whether the edit still applies.

- `projects` lists saved launcher projects. `project.create` takes `name` and `spec` and returns a folder to use with `--root`. Use the same `--projects-dir` as the launcher when it has a custom library.
- `summary`, `lifecycle`, `readiness`, `blockers` and `next` accept a release ID. A green Build result is separate from checks, Quality feedback, human shipment evidence and measured outcomes.
- `release.create`, `release.update`, `release.delete` and `release.ship` use the current revision. Only record actual shipment evidence with authorization. An empty evidence string explicitly clears that record.
- `feature.add` creates a feature or reuses one in a new release. `feature.update` supports progress, measures, paths, quality settings and dependencies. Use `feature.delete` to remove a scope without linked history. Use `story.add`, `story.update`, `story.delete`, `criterion.add`, `criterion.link` and `criterion.unlink` for targeted changes. Each edit returns a new revision and new IDs under `created`. Select the exact `slice` or supply `feature` and, when necessary, `release`. Dependency IDs are feature IDs. Unlinking a criterion preserves the underlying evidence.
- `dependencies` and `impact` explain related work. `starter` returns a patch for review. `handoff.build` and `handoff.qa` return a preview, fingerprint and `assignment`. Review it before sending that object to `agent.queue`. Only a summary and fingerprint are stored for these handoffs. Retain the approved text for the recipient.
- `agents.attention`, `agents.conflicts`, `agents.workload` and `agents.recommend` help select work. A recommendation is advisory. Use `agent.revise` for editable queued tasks, `agent.update` for manual reports and `agent.rollback` for prior manual events. `agent.seal` requires the current history head and explicit confirmation. Sealing is permanent.
- `quality.read` and `intelligence.read` retrieve active prompts by ID and sequence. `intelligence.draft` reads an adoption draft. `intelligence.review` previews a request for one to four suggestion IDs. Use `intelligence.queue` with the exact reviewed inputs, fingerprint and confirmation. Pass the returned `claim` to `agent.claim`.
- `github.link` verifies a GitHub repository. `github.history` and `github.diff` require the exact current repository, and the latter requires a full commit SHA. These commands contact GitHub. `github.unlink` checks the current name before disconnecting.
- `validate --stream` and `validation.watch --follow` emit one JSON object per line. `validation.watch` returns a single snapshot by default. Send the current run ID and sequence to `validation.pause`, `validation.resume` or `validation.cancel`. A pause waits for the check boundary. A cancelled run provides no completed validation evidence.

The full viewer watches saved project data in place. An editor holding an earlier revision keeps its draft until the user finishes or cancels. No browser, long-lived task queue or background agent is required to save a change.

## Reporting a real session

To record a newly started task, pass the following shape to `everspec agent.assign --stdin --json`. Use the actual task, harness and scope. Omit `release` for unscoped work or use the per-release `slice` ID instead. The outcome is derived from the feature for a slice.

```json
{"agent":"Repository reviewer","harness":"Codex","title":"Review startup","instruction":"Trace startup in the local checkout","outcome":"Identify the entry point","phase":"Design","release":"first"}
```

For queued work, use `agent.claim` with the approved claim fields. Do not assign a duplicate. Keep the returned `id` and `seq`. Poll `agent.status` with the ID, honor pending requests and pass the latest sequence to `agent.report`. For example, send `{"id":"<receipt ID>","seq":1,"state":"completed","detail":"Verified the entry point against the local source."}` only after doing the work and with the correct sequence. A controller can submit `agent.request` with `id`, `seq` and `request`. A request remains pending until the harness responds. Quality and Intelligence handoffs require their structured evidence. Keep credentials and raw transcripts out of reports.
### Reading release and agent reports

Read `nextAction`, `blockers` and `quality` alongside `readyForHumanReview`. A review invitation never approves a deployment. `attentionSlices` lists delivery issues for the selected release. Intelligence suggestions and agent alerts have separate counts. A running validation can show passing checks while the release remains in progress.

`agents.conflicts` includes an exact `overlapCount` and up to ten peers per assignment. Use `agents.conflicts --id ASSIGNMENT --offset 10` for the next page. If the returned journal head changes, start over from the first page.
