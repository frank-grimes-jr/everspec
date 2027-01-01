# Project console

Run `npm start` from the Everspec checkout. A project opens on **Overview**. The guided demo starts on its architecture tour. Standalone maps and shared HTML omit the local product console.

## Navigate a project

The sidebar stays available in **Architecture**. Choose **Overview**, **Releases** or **Features** to plan work. Open **Agents** for activity or **Intelligence** to review recommendations and open **Quality Engineer**. The number beside Intelligence counts open recommendations, excluding starter suggestions. **Coverage** and **GitHub** open over your current view.

Use the sidebar button to collapse the labels for more map space. On narrower screens the button opens a drawer. Select the project name to return to **Projects**. Save any draft Build output before leaving the tab.

### Refresh an open project

Open the three-dot menu and choose **Refresh Everspec** to load the latest local interface and saved project data in the same tab. The viewer restores your screen, tracked release, filters and scroll position where the selected items still exist.

While the tab is visible, Everspec checks the local checkout every four seconds. Styling changes appear in place. For interface or project viewer updates, select **Refresh now** or **Later**. Later dismisses that version in this tab. Use the menu to apply it when ready. The launcher never pulls new code from GitHub.

Finish validation first. Cancel a refresh if you have unsaved work to keep. A refresh never saves a draft on your behalf. Service changes restart just the affected project viewer at the same address. Restarting the temporary demo resets its in-memory activity and settings.

Start the launcher once with this version to enable live updates. Changes to the launcher itself, including its startup settings and Projects page, still require a launcher restart. Generated map changes use the existing map rebuild process.

Click **Search project** or press **Ctrl+K** (**⌘K** on Mac). Type part of a feature, release, page or action name. Use the arrow keys and **Enter** to open a result or **Esc** to cancel. A release opens its filtered feature list. Try **Add feature** in a saved project or **Search map** to jump to Architecture. In Architecture, **/** and the magnifier beside **Components** and **Infrastructure** search the map itself.

### Follow changes from other sessions

The full viewer and the [project CLI](../skills/everspec/references/project-cli.md) use the same project folder. A visible tab checks for saved plan, repository and validation changes every 1.5 seconds. Agent activity refreshes every four seconds. Intelligence checks its evidence every 15 seconds and after relevant changes. A background tab catches up when visible again.

An open editor keeps the revision it started with. If another session changes the plan, copy any edits you want to keep, cancel the draft and review the updated plan before retrying. The service rejects stale saves. Use **Agents** to see progress and control validation even when it started in another session. Pauses take effect between checks. A harness must claim or register its work and report its real status. Finishing a task leaves product progress, validation evidence and shipment decisions independent.

## Explore a growing product map

**Overview** starts a new single-release project with **Draft first feature**. If you imported checks, use **Choose checks and draft feature**. Review the wording and selected checks before saving. Cancelling leaves the original vision and checks intact.

Once you have features, the first unfinished release expands by default. Click a release to show or hide its features, or use **Collapse all** to compare progress. The fraction and bar cover the entire release even when a filter hides some features. **Needs attention** counts blocked, failed and review states, including missed outcomes. Choose **Review issues** in Releases for that exact list. **Suggestion** labels and agent alerts are separate.

- Press **/** to filter by feature or release name. Combine a release, a condition such as **Incomplete dependencies**, and **Needs attention**. **Clear filters** restores the full map.
- In **Overview**, use **Map**, **List** or **Tree** in the Product map header. **List** sorts the same results by priority, name, release or state. **Tree** shows all branches. Switch back to **Map** or **List** to return to your filters.
- **Save view** names the current filters, ordering and layout. Choose it from **Saved views** or remove it through **Manage**.
- Select a feature to inspect it alongside the map. Drag the divider or focus it and use the arrow keys to resize the inspector on larger screens. Choose **Dependencies** to see upstream and downstream work, **Full page** for more space or **Esc** to close. When a dependency ships in several releases, the map prefers the same release and otherwise shows all linked releases.

The local project stores up to 30 named views, your usual release expansion choices and the tracked release in `.everspec/console.json`. Independent edits from two open tabs merge. If both change the same setting, reload and review the conflict before retrying. Changes to expansion while searching or tracing are temporary. The demo keeps preferences in memory.

## Track a release

Choose a release in the strip under the project bar. It stays selected as you navigate, independently of page filters. Open a phase to see its evidence, jump to a feature or open the relevant tool. Each phase has a symbol and status. Green means complete, blue means in progress, amber calls for review, red identifies failed or blocked work and gray means pending. Work can proceed in parallel.

| Phase | Evidence used |
| --- | --- |
| Plan | Each feature has a story and every story has linked acceptance criteria. |
| Design | A feature has linked repository paths or its criteria map to components or implementation files. Blueprint links describe plans. |
| Build | Implementation progress comes from **Update progress**. A built feature can still fail validation. |
| Validate | Live passes remain provisional until the run completes and the saved evidence matches the linked files. If files change during a draft or the viewer loses contact, a warning appears, validation returns to pending and release review is blocked. Finish or cancel the draft, or wait for the connection to recover. The viewer checks the saved evidence again. |
| Release | Human review requires built and validated work with no outstanding objections. Check blocked dependencies, changed shipment scope, review objections, quality evidence and missed or disputed outcomes. Choose **Record shipment** to enter the date, version and evidence of an actual deployment. |
| Observe | Record a success measure, observation and outcome on each feature. A missed outcome remains visible even if every check passed. |

Shipment evidence is stored with the release in `.everspec/requirements.json`. **Edit shipment** lets you correct or clear it. Recording evidence does not approve a release, run a deployment or contact a provider.

## Trace a feature through Architecture

On a phone, use the card selector to choose a stage or component by name. The map centers the selection and opens its details. Press Escape to return to the selector.

Open **Trace in Architecture** from a feature or choose a release and feature under **Architecture**. **Layers** groups components by kind and workflow steps by stage. Filled markers show mapped components from criteria or paths. Outlined circles show neighbors one link away. The latter suggest where to investigate without changing acceptance evidence.

**Impact** compares up to 12 feature scopes per page. Choose a marked cell to trace the relationship. Select a component to inspect its paths, features, dependencies, criteria and Quality Engineer findings. **Infrastructure** groups local declarations by resource type and shows their source locations. A declaration cannot establish which resources are running. Use **Graph** for the detailed map or **Flows** for a guided path when available.

## Plan a release

A release groups features around a goal. Open **Releases** to compare goals, see how many features are complete and open the features in a release. Choose **Edit** to change the name, goal or type. Changing the type leaves scope, progress and evidence intact.

![Releases for request intake, team routing and escalation, with separate goals and progress](ai-native/releases.png)

| Release type | When to use it |
| --- | --- |
| General | Keep the default for mixed work or when you have no category in mind. |
| MVP | Test an assumption with a minimum viable product. |
| Enhancement | Extend an existing capability. |
| Maintenance | Restore expected behavior or keep a system running reliably. |
| Modernization | Replace or upgrade an underlying system. |
| Hotfix | Address an urgent defect. |

You can start with any type. Existing projects keep their earlier releases as **MVP** until you change them. The [Quality Engineer](quality-engineer.md) uses the type to select scenarios and considers the risk of each feature. Changing the type can retire an earlier quality evaluation while retaining its history.

1. Describe your vision and name the first release in the launcher. Choose its type. The full original text stays in `spec.md`. The map starts with up to 500 characters of prose. Bullets become criteria. Choose **unassigned criteria** to group existing behaviors into a feature, or **Add feature** to start fresh.
2. Define the feature, audience, intended outcome and scope for this release. Everspec uses your answers to draft a story and a criterion locally. Replace the draft with observable checks, one per line. Link any existing criteria, review the planned architecture, and add a success measure, dependencies and repository paths as needed.
3. Use **Add release** and choose an existing feature in **Add feature** to include it in a later release. Name, audience and outcome are shared. Each release owns its scope, stories, priority, paths, dependencies, implementation status and outcome assessment.
4. Choose a feature to inspect its criteria in **Coverage**, jump to a component, prepare a build or QA handoff, or **Update progress**. The component inspector links back to affected features. A GitHub diff shows matching features for mapped files and directories. Matches are based on paths. A repository link does not infer feature ownership.
5. **Build** from a feature reviews just that scope. From the overview, choose a release or the original spec. Starter patches and manual handoffs still require review. Saving a feature never starts a build.

## Follow a feature from plan to evidence

This support desk is an example you can enter yourself. **Explore demo** opens a separate draft editor. The screenshots use synthetic requests and a disposable local HTTP server.

![Support desk product map showing request tracking, queue assignment and overdue alerts across three releases](ai-native/product-map.png)

### Define a small release

Create a project named **Support desk**. Enter “Give every support request an owner and a clear next step” as the vision. Name the first release **Request intake** and choose **MVP**. Use **Add release** to create **Team routing** as **Enhancement** and **Escalation** as **Maintenance**. Under **Team routing**, choose **Add feature**.

| Prompt | Example answer |
| --- | --- |
| What do you want to build? | Queue assignment |
| Who is it for? | Support agents |
| What outcome do you want? | Reduce the time requests spend waiting for an owner. |
| What belongs in this release? | Route each new request to the service desk queue. |

Choose **Review scope**. The launcher uses your text to draft a story and a criterion without contacting an agent. Edit the story to read “An agent can see who owns an incoming request.” Use “The request shows the assigned team” as the criterion. Set the success measure to “At least 95% of requests have an owner within ten minutes.” Defer routing by specialist skill. Select **Save feature**.

### Trace the work

![Queue assignment with a linked story, a passing check, a success measure and planned architecture paths](ai-native/feature-scope.png)

- Select **Queue assignment** and choose **Build** to review just that release’s scope. **Build handoff** and **QA handoff** prepare text you can inspect before sharing with an agent.
- Select the criterion to open **Coverage**. Follow a linked component into **Architecture**. A new blueprint shows planned files. Use **Product impact** in the component inspector to return to the affected feature.
- For an existing repository, use **Edit feature → Review scope → Repository paths** to add a relative file or directory such as `src/routing`. [Link GitHub](#inspect-a-commit) to follow matching paths from a commit diff back to the feature.
- To add specialist routing in a later release, choose **Add feature** in that release and select **Queue assignment** from the feature list. Give this version its own scope and checks. Editing the shared audience or outcome resets the outcome assessment across releases.

### Separate a working check from a measured result

After implementing the feature, choose **Update progress** and mark it **Built**. Run [Validate](#validate-a-running-app) against a disposable test app. The example checks for `"owner":"Service desk"` in the response. This checks one request. The team still needs assignment times across a set of requests.

![Local validation results with two passes and one failed escalation check](ai-native/project-checks.png)

Suppose 96 of 100 requests received an owner within ten minutes. In **Update progress**, record the observation, measurement period and source, then choose **Met**. If only 82 requests met the target, choose **Missed**. Leave **Unmeasured** until you have evidence. Everspec does not collect production metrics automatically.

## Read progress

Each feature shows three independent signals. The team sets implementation progress. **Validate** runs the project checks, and the map groups results by linked criterion. Choose **View product map** during a run to see the boxes change. A failed check takes precedence over a passing one. Untested stories and incomplete runs cannot count as fully validated. A check can pass against the local app before its criterion has a mapped component. That result needs review on the tracker until you map the criterion and validate again.

| Feature color | Meaning | Next step |
| --- | --- | --- |
| Gray | Planned | Agree on the smallest useful scope. |
| Blue | In progress, checks running or evidence still needed | Inspect the three labels to see what remains. |
| Amber | Review needed | Investigate a manual, unavailable or stale check, or review the outcome. |
| Red | Blocked work, failed validation or missed outcome | Inspect the affected signal and the linked criterion or observation. |
| Green | Built, all linked checks passed and outcome met | Keep the observation and its source with the feature. |

The progress bar counts completed features in that release. A feature reused in two releases contributes separately to each. A green card is a summary of recorded evidence. Release approval remains with your team.

The launcher stores the product and stories beside the criteria in the optional `product` field of `.everspec/requirements.json`. The file limit is 256 KiB and 500 criteria. Saving checks the current revision to prevent a stale tab overwriting newer changes. Removing a criterion from a story keeps it available for other stories. Existing projects retain their requirements. No sample features are added to them.

## Agent Command Center

Open **Agents**. **By release** starts with current work grouped by release and feature. Choose **Needs attention** to narrow it to assignments that may need a decision. Select a task to see what happened, why it was flagged and what to check next. On a phone, close the details to return to the list.

![The Reliable drafts release with three current assignments and details for Protect newer edits](ai-native/agent-command-center.png)

The sidebar counts each flagged assignment once across the whole project. **Needs attention** counts only assignments matching your filters. It includes failures, unsuccessful evaluations, reviews, pauses, pending requests, blocked features or prerequisites, possible overlapping edits and running tasks with no report for 30 minutes. Planned prerequisites remain visible under **Dependencies** without raising an alert. Adjust or disable the timer in **Tools**. A quiet agent may still be working. Check with the harness before intervening.

| To answer this question | Open |
| --- | --- |
| Who is working on this feature? | Choose **Agent activity** from the feature or a mapped component. Open a phase on the release tracker for work in that phase. |
| Can another agent help? | Choose **By agent**. Each name and harness pair has its own workload. The details show project totals even when you filter the list. |
| Where is work waiting? | Choose **Board**. The columns reflect the latest reports. Choose **All work** to include completed assignments. |
| Could two agents be editing the same area? | Open **Dependencies** for prerequisites and related work. Running Build or Design tasks can overlap on a feature, mapped component or path. Compare the tasks before assuming a conflict. |
| Did the result pass? | Open **Evidence** for the specific report and current feature checks. Use **Timeline** for the task's earlier reports, or **Events** for the project history. |

Press `/` to search for a task, agent or session. Use the arrow keys in the list and Escape to close details. **Filters → Save view** keeps a useful combination of filters in this project's local workspace. While visible, the page checks for updates every four seconds and keeps your selection. Drag the details divider or use the left and right arrow keys on it to adjust its width.

### Track or manage work

Choose **Track activity** for the project, an entire release or one feature. Selecting a phase links the work to that stage of the selected release. Older assignments without a known phase remain **Unassigned**. Agent reports never change the release's delivery or validation status.

When choosing an agent, Everspec can suggest someone who previously reported completing work in the selected phase. It excludes agents with flagged work, favors fewer open assignments and uses feature experience to break ties. Selecting a suggestion fills in the agent and harness. Confirm availability separately. Related Intelligence recommendations open from the assignment.

| Source | How work appears | Available controls |
| --- | --- | --- |
| Manual tracking | Choose **Track activity** or **Track in Agents** from a feature's build or QA handoff. | Revise a queued assignment without a handoff fingerprint, record confirmed updates or roll back a manual record. |
| Harness adapter | An adapter starts an activity or claims a queued assignment. | Request pause, resume or cancellation. The adapter must poll and acknowledge. |
| Local validation | **Validate** records a run and its result automatically. | Pause between checks, resume or stop from the same viewer. |

An assignment stores the agent and harness names, a session reference, instruction summary and intended outcome. Linking a feature captures its current outcome. Tracking a handoff also stores the SHA-256 digest of the preview. Copy or save the request separately to give it to the agent. Changing a fingerprinted request requires a new handoff. Everspec never launches an external agent from this view.

**Completed** describes the reported task. Product outcome, validation and independent verification remain separate. A failed check makes a local run **Failed**. A finished run with outstanding manual checks and no failures shows **Needs review**. An unexpected process exit can leave the last reported state visible. Confirm with the harness before acting on an old event.

Choose **Select** for several assignments, then **Review action**. Check the eligible tasks and skipped count before confirming. Each adapter request is recorded separately and may still need acknowledgment. If a request fails partway through, check which requests were recorded before retrying. **Archive** hides finished assignments from ordinary lists and attention counts. Choose **Archived** to restore them. The event history remains available.

### Follow a failed check into a session

In **Explore demo**, the draft editor loses a newer edit when two tabs save. The demo uses temporary assignments.

1. Open **Agents → Needs attention** and choose **Replay concurrent saves**. Read the failure report and open **Evidence**.
2. Turn off **Needs attention**. Open **Protect newer edits** and check **Instructions** to see how the storage builder plans to fix the failure.
3. Open **Events** to compare the failure and the repair. Select a report, then open **Timeline**. Choose the session to see related events or expand **Correlation IDs** for the activity and event references.

![The concurrent save failure and the new repair assignment in Events](ai-native/agent-events.png)

### Protect and restore history

Open **Tools → History** to inspect the verified event count and latest digest. Store a copy of the digest outside the project for independent comparison. **Enable immutable mode** permanently marks old and new event files read-only in that project. Test it in a disposable project first. This local control cannot prevent someone with filesystem privileges from replacing the journal and its head together. It provides no authenticated operator identity or compliance retention guarantee.

For a manually tracked activity, open its latest record and select **Roll back to this event** in **Timeline**. Check the previous agent, instructions, outcome and state. Enter a reason and confirm. The restoration appends an event and preserves the earlier versions, including in immutable mode. It cannot rewind an external harness, undo a deployment, change validation evidence or restore code. Use the repository's own recovery process for code changes.

The launcher stores summaries as plain text under `.everspec/agent-events/` with a separate `.everspec/agent-head.json` in the project. Back up both together. Keep credentials, private prompts and customer data out of summaries. A supplied session reference is hashed with the harness name. Use an opaque alias. A blank reference generates a new correlation ID. The launcher excludes the journal from map exports. Existing [skill attribution](skill-attribution.md), build outcomes and verification receipts retain their own history. Earlier turns cannot be reconstructed from them.

If integrity checks fail, stop writers and compare the files to a trusted backup. Restore the journal and head together. A crash during a write can leave a mismatched head or a stale `.everspec/agent-events.lock`. Remove only a confirmed stale lock after all viewers and adapters have stopped.

### Reduce read times for large histories

If opening thousands of event files slows down your project, you can group older events into blocks. This is optional. Upgrade every launcher and adapter first. Older readers cannot open a compacted journal. Stop all writers and viewers, back up the project and leave enough free space for another copy of the journal. Record the count and digest from **History** before stopping.

From the Everspec installation, replace `PROJECT` with the project path. Preview the file counts first. Only the second command changes the storage format.

```sh
node tools/console/compact-journal.mjs PROJECT
node tools/console/compact-journal.mjs PROJECT --apply
```

Everspec verifies the original events and the new blocks before switching. It retains the original files and matching head in the backup folder named in the result. Keep that folder private. Reopen **History** and compare the count and digest before resuming work. New writes remain individual files. Full verification still reads every event. See [recovery and rollback](engineering/runbook.md#journal-compaction-and-rollback).

### Connect a harness

Run `node tools/agent.mjs PROJECT_DIRECTORY` from the checkout for each message. Use the launcher project directory containing `.everspec` and `everspec`. Write one JSON object to standard input. The command returns a receipt with `id`, `seq`, `state` and `request`. Only connect trusted local tools. No session directories are scanned.

For example, a PowerShell adapter can start work with this message. Substitute your own project path.

```powershell
$project = '.everspec-projects/your-project-id'
$task = @{
  action = 'assign'
  agent = 'Routing reviewer'
  harness = 'Team CLI'
  session = 'review-12'
  title = 'Check assignment'
  instruction = 'Submit an unassigned support request.'
  outcome = 'Every request has an owner.'
}
$run = $task | ConvertTo-Json -Compress | node tools/agent.mjs $project | ConvertFrom-Json
```

Use the optional `slice` ID from **Correlation IDs** to bind the activity to a feature and use its saved outcome. For release-wide work, supply a `release` ID instead. Set `phase` to Plan, Design, Build, Validate, Release or Observe when known. To start an existing queued assignment instead, send `claim` with its `id`, current event number as `seq`, exact `agent` and `harness`, and the preview's `fingerprint` when present. Claiming transfers updates to the adapter.

```powershell
$status = @{ action = 'status'; id = $run.id } | ConvertTo-Json -Compress |
  node tools/agent.mjs $project | ConvertFrom-Json
```

Poll during execution and while paused. A pending `pause`, `resume` or `cancel` is a request for the adapter to act. Once the harness has acted, send `report` with the latest sequence number, the confirmed state and a short description. For example, after a successful pause, send the following.

```powershell
@{ action = 'report'; id = $run.id; seq = $status.seq; state = 'paused'; detail = 'Paused before submission.' } |
  ConvertTo-Json -Compress | node tools/agent.mjs $project
```

Report `running` to confirm resume or `cancelled` to confirm cancellation. Other reports can use `review`, `failed` or `completed`. Completed, failed and cancelled runs are final. A stale report exits with an error. Read status again and reconcile the request before retrying.

## Everspec Intelligence

Open **Intelligence** in the project header or follow a recommendation on a feature or release. Review the supporting checks and assignments before choosing a checklist, an independent reviewer or an existing capability. **Observer settings** controls the sources, release scope, retention and pause switch.

[Review a draft and use it in your product](intelligence.md) with a single file, Git patch or draft PR request. The linked repository stays read-only in Everspec.

Choose **Tools → Ask Intelligence Agent** in **Agents**, or **Ask Intelligence Agent** in **Intelligence**, for a [review with your harness](intelligence-agent.md). Confirm the evidence and track the assignment in **Agents**. A connected adapter can claim the request and return a finding. Manual handoffs work with any tool that can return JSON.

## Inspect a commit

Choose **GitHub**. Paste a GitHub.com repository URL or enter `owner/repository`, then select **Link repository**. Select a commit to review each file's additions and deletions. **Refresh** retrieves the latest 20 commits on the default branch. **Disconnect** removes the saved link. The demo keeps its link only in memory.

Public repositories work without a token. For private repositories, supply `EVERSPEC_GITHUB_TOKEN` to the launcher process through your environment or secret manager. Use a fine-grained token limited to the repositories you intend to open with read-only Contents access. Restart the launcher after changing the environment. Keep tokens out of URLs, projects and form fields.

The viewer sends read requests to api.github.com on link, history and diff actions. It never clones a repository, runs a commit or pushes changes. A preview may omit binary files, long patches, additional pages or suspected secrets. Treat commit data as private. Open the commit on GitHub to review the original patch.

## Validate a running app

Start your app locally with disposable test data. Choose **Validate** and enter its HTTP origin, such as `http://localhost:3000`. For each requirement, select one of the following checks.

| Check | Example | Passing condition |
| --- | --- | --- |
| Browser journey | Visit `/books`, fill **Book title** with **The Odyssey**, click **Save**, expect **Book saved** | The exact text becomes visible. The field and button are optional. |
| HTTP response | GET `/health`, expect `"ready":true` | A 2xx response contains the exact substring in its raw body. |
| JSON record | GET `/queue`, pointer `/requests`, expect `{"id":"42","owner":"Service desk"}` | A 2xx JSON response contains exactly one record at that ID and every expected field matches on that record. |
| Manual review | Confirm that a human can resolve a conflict | Remains amber until an automated check is configured and run. |

HTTP checks and the demo work with the base checkout. Browser journeys use Playwright Core and a local Chromium, Chrome or Edge installation. Install the optional adapter once in the Everspec checkout with a recent Node LTS release.

```sh
npm install --no-save --package-lock=false --ignore-scripts playwright-core@1.62.1
```

Choose **Save and validate**. The console runs one check per requirement in sequence and streams the results. Green means the assertion passed. Red means the test found a mismatch or failing response. Amber means the check needs human attention, including missing configuration, redirects, interrupted runs or an unavailable browser. **Stop** cancels pending work. Closing the dialog leaves the run active in that tab. Reopen **Validate** to see the results or edit checks.

Each browser journey uses a fresh context with no saved login. Use unique accessible labels and button names. Choose paths beginning with a single slash, without query parameters or fragments. Keep dependencies on the same origin. The runner restricts browser requests, but it does not provide a network sandbox. Test only trusted apps. A click can submit real data or trigger downstream services.

The launcher saves the repository name, test plan and latest validation summary in the project's `.everspec/console.json` as plain text. With observation and checks enabled, [Intelligence](intelligence.md#local-history) also keeps completed runs and versioned results in SQLite. Never use secrets or customer data. The map restores results for matching requirement digests. The timestamp identifies a previous run against a local app. It does not establish the state of a GitHub commit, update independent [verification receipts](verification.md) or authorize release.

## Try the demo

Choose **Explore demo**, then **Validate** and start the checks. A temporary local HTTP fixture exercises the sample editor's storage functions. Restoring the first edit succeeds, a second write overwrites the first, and manual recovery is left for review. These checks exercise the adapter. Use Browser journey to test the UI of a running application.

![Validation cards for the three demo requirements show the successful read, lost edit and manual review.](ai-native/validation.png)
