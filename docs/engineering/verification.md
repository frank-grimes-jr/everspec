<!-- everspec:local -->
# Local verification evidence

## Quality and recovery follow-up on 2027-01-01

Use Node.js 24 and Chromium with disposable projects. Run the browser workflows below plus `node --test tests/quality.test.mjs tests/compact-journal.test.mjs`. A changed file during a draft and a failed poll both produced visible warnings in the active surface. Validation returned to pending and release was blocked. The draft survived. On reconnect the warning cleared after refresh. Deliberately breaking the phone selector in an isolated copy produced an error file and one PNG before the first checkpoint. Restoring the selector passed. Hosted artifact upload has not been exercised locally.

The Quality Engineer grader agreed with 33 independent checks and 192 score combinations. It rejected the unedited response template without storing a result and identified a blocked dependency in another release. Replaying four earlier independent responses reproduced two failures, one review and one pass. This checks the grader against recorded inputs. A fresh independent reviewer must still assess any new release.

On Windows, three separate bursts on uncompacted journals each added 16 assignments to 1,003 records. [Offline compaction](../project-console.md#reduce-read-times-for-large-histories) reduced 1,000 files to 235 and 10,000 to 55. With 500 criteria at each size, 25 scoped assignments and 25 pause or report operations at concurrency 1, 8 and 16 all appeared on fresh reads. For 10,000 events the slowest scoped write took 2.40 seconds, the slowest mixed write 1.76 seconds and the concurrent read at 16 writers 0.87 seconds. The largest observed timer gap at that size was 124 ms. The earlier run below used individual files and different machine load. These observations establish no service guarantee.

The 1,000-event rollback drill verified identical activities and head after compaction, a second application with no switch, restoration from the retained backup and a successful append to 1,001. Tests also covered interrupted switches, tampered files and sealed journals. All 56 simulated publication interruptions recovered the expected event count. At 500 editors the paged peer sets matched all 249,000 expected links and excluded an unrelated editor.

An independent save retry exposed a gap in the first follow-up review. After a simulated 503, one submit on the recovered connection saved two releases. The editor now creates one record per draft. The same browser probe then stored exactly one new release. The repository journey changes the name before retrying and checks the saved list through a separate CLI process. A paired local test opened the same 10,000 events five times per format, alternating order. The median full read was 6,578 ms for individual files and 151 ms for the grouped journal. Both histories had the same head.

## Production readiness checks on 2027-01-01

On Windows with Node.js 24.17.0, `tests/documentation.test.mjs` restored a damaged guide in a disposable project, checked that removing required content blocks release, and verified the restored graph. The packaged file comparison passed for 127 files. The standalone AI-DLC example reproduced the expected DR-3 conflict and passed the other two checks. Its demonstration failure must remain visible.

With `EVERSPEC_TEST_BROWSER=1`, run `node --test --test-concurrency=1 tests/start.test.mjs tests/repository.test.mjs tests/console.test.mjs tests/readiness.test.mjs`. The local walkthrough exercised a new feature from prose and from two imported criteria, cancellation and reopening, a filtered release, validation and draft recovery. At 320 and 390 CSS pixels, each of the three workflow stages was reachable through a 44-pixel control with 16-pixel text. Escape returned focus. A file-only change withdrew a previous pass in the open viewer. Cancelling a partially passed run left the release pending. A missed outcome and a blocked cross-release dependency each prevented a review invitation.

In a temporary Git project with existing rules, status listed the requirements and ignore file and omitted private runtime data. Setup refused a tracked runtime file. A stale workspace edit preserved a saved view. The journal recovery test reopened the last committed prefix after a failed head rename, rejected an unexplained extra record and accepted subsequent writes after a clean recovery. A separate local exercise injected 56 failures around file flushes, renames and intent cleanup, including sealing and later appends. The reopened count matched the commit point each time. These simulated errors do not cover a physical power loss.

Three independent bursts at 1,003 historical events accepted 48 of 48 assignments. For each of 1,000 and 10,000 historical events with 500 criteria, disposable fixtures accepted 25 scoped assignments and then 25 mixed pause requests and progress reports at concurrency 1, 8 and 16. Fresh reads accounted for every receipt. At 10,000 events the slowest operation took 32 seconds. A 25 ms timer during mixed service reads had a maximum observed gap of 221 ms. With 500 editors sharing one feature the default result contained 5,000 peer references. Paging tests checked the exact peer set. These figures describe one local Windows run under concurrent load. Full journal checks still scale with stored history. Recheck cold reads, write latency and controls on target hardware before setting a production workload limit.

## Repository access

Run `node --test tests/repository.test.mjs tests/parity.test.mjs` on Node 24+. The fixtures exercise fresh and already mapped repositories, an isolated plugin copy, portable viewing, setup confirmation, stale product revisions, agent receipts, validation failures and SQLite history. They replace generated HTML and server code with unusable files to verify that the managed viewer only needs graph data. Run with `EVERSPEC_TEST_BROWSER=1` to follow setup in a narrow window, then watch a second process change the plan and report activity. The test checks all six phase states, draft protection and one assignment history. The parity suite checks viewer actions against the installed command catalog, parses each help example, and exercises validation controls between processes. When adding an operation, update the shared service, command catalog, input examples and workflow tests together. Only viewer refresh, change polling and personal display preferences are presentation exceptions.

## Project navigation

The live update checks in `tests/start.test.mjs` modify a disposable launcher checkout. They verify that validation blocks refresh, a broken script leaves the previous interface available, and a failed replacement leaves the original project viewer reachable. A successful replacement changes the viewer process while preserving its address and agent history. With `EVERSPEC_TEST_BROWSER=1`, the browser checks live styling, a dismissed update, canceling with a draft, a manual refresh and a return to the same agent timeline.

The Product map header kept the same position across Map, List and Tree in Chrome at 320, 390, 430, 768, 1024 and 1440 pixels. The checks compared the heading, view selector and release summary. Opening feature details left the selector in place. Browser Back and Forward returned to the selected views.

The Windows launcher walkthrough used Node.js 24.17.0, Chrome and disposable projects. It covered sidebar collapse, drawer dismissal and focus return, matching a feature and release, opening Quality Engineer, and using separate project and map searches. The product header measured 60 pixels on desktop and 56 pixels at 390 and 320 pixels wide. Additional Playwright checks covered light and dark appearances, long project names, reopening with the sidebar collapsed, and switching between Components, Infrastructure and product pages.

Run `tests/start.test.mjs` with `EVERSPEC_TEST_BROWSER=1` to exercise the navigation and existing project workflows. The standalone map check verifies that launcher navigation is absent. The recovery drill in `tests/documentation.test.mjs` detected the damaged fixture guide and passed after the guide was restored without changing implementation or approvals.

## Agent Command Center

The current walkthrough shows the launcher’s Reliable drafts demo. The browser test in `tests/start.test.mjs` uses synthetic adapter reports from 50 active agents across 10 releases. It checks release and workload grouping, keyboard navigation, selection during a background update, saved views, assignment suggestions, confirmed batch requests, archiving, tracker links and narrow screens down to 320 pixels. `tests/agent-center.test.mjs` checks the signal and workload rules. `tests/intelligence.test.mjs` checks that release-wide work stays distinct from project-wide work with the same title.

### Earlier support desk walkthrough

The support desk walkthrough uses a disposable launcher project, local HTTP checks and synthetic reports submitted through `tools/agent.mjs`. After the overdue alert failed, the browser requested a pause on the linked repair. The adapter saw a pending request while the task was running. Its paused report enabled the resume control. The site displayed both activity and event views independently of the four product walkthrough steps. Both views and their full-size links loaded at 320, 390, 768, 830, 1024 and 1400 pixels.

On 2026-12-28, Node.js 24.17.0 and Playwright Core 1.62.1 on Windows exercised the launcher with disposable projects. A second browser tab could not replace a newer activity report. Markup in a report appeared as text. The viewer rejected a foreign origin, tokens belonging to the launcher and demo, and an operator update claiming the local runner as its source. The shared map omitted the activity ID and Command Center.

A Linux CI run exposed immediate retries during contention. The regression test verifies that a transient lock triggers a timed wait, while a persistent lock blocks writes without changing the lock or history. Two adapter processes submitted different results for the same sequence. One update succeeded and the other reported a conflict. Tests also exercised handoff claims, control acknowledgements, cancellation, pause and resume during local validation, and rejection of synthetic credentials. The host prevented hard-link creation, so the link-count check used simulated metadata. The separate directory junction test was skipped.

The recovery rehearsal copied a sealed journal and its head to a private temporary directory. Pairing an older head with a newer event set blocked reads. Restoring the matching backup to a separate folder preserved the digest and read-only flags. A new update and rollback survived reopening. The backup stayed unchanged. The documentation rehearsal also rejected a damaged runbook and passed after restoration.

A local sample of 500 synthetic assignments took 811 ms for a full read and 846 ms for an append. Ten unchanged background polls averaged 4.9 ms. These timings describe one workstation and one journal size. The local harness tests use fixtures and do not establish provider behavior or tamper resistance against filesystem administrators.

## Project launcher

On 2026-12-27 the console checks ran with Node.js 24.17.0 and Playwright Core 1.62.1 on Windows. The browser filled a field, submitted a form and checked visible text. A separate disposable project exercised the setup form, validation stream, repository preview and responsive header at 320 through 1550 pixels. The sample HTTP run returned one pass, one failure and one manual review. GitHub calls used fixtures, including markup in patches. The independent documentation recovery test restored its synthetic runbook successfully.

On 2026-12-27, Windows and Node.js 24.17.0 ran the launcher against a disposable checkout. The test exercised the served form and Build scripts with simulated controls and live local HTTP requests. It checked Markdown import, exact spec transfer, planned Coverage, duplicate project names, reopening, request rejection and isolation of the opt-in demo. The tour test checked explicit demo startup and manual tours. These checks do not cover browser rendering.

The documentation recovery rehearsal passed again on this checkout. Rebuilding a disposable Library project with the documented plan and build commands produced a fresh map with two planned files and both original requirements. The spec checksum was unchanged. The focused run passed 63 tests. The host restricted directory-link creation, so that separate check was skipped.

## Recovery rehearsal

On 2026-12-24 the Node.js 24.17.0 test runner on Windows exercised a disposable project in `tests/documentation.test.mjs`. The intact policy passed. Removing the Recover and Verify instructions blocked the check. Restoring the saved guide returned the check to passing and the rebuilt graph reported current documentation. The source and policy remained byte-identical.

## Everspec rename

Both the Claude Code marketplace and plugin manifest passed local validation. The rebuilt example served the Everspec viewer over loopback. Offline Chrome checked the starter patch for `.everspec/` paths and verified that a QA handoff for DR-3 preserved the Build draft at phone width. The design preview and guide screenshots were recaptured from local fixtures.

On Windows, `npm test -- --test-concurrency=2` passed all 547 tests with no skips, including the junction test and recovery drill. At concurrency three the C# stress case took 2,045 ms against its 2,000 ms limit. It passed in isolation and on the full rerun with the original limit. The example's separate documentation check correctly blocked on EDR-001 and the outstanding recovery drill.

## Additional checks

Automatic attribution tests drove the local callback command with constructed Codex, Claude Code and GitHub Copilot CLI inputs. They exercised matched and failed reads, name bindings, direct injections, unrelated sessions, overlapping turns, repeated verification, mismatched builds, expired observations and skill drift. The provider accounts were not used.

A disposable draft-storage example replayed Codex callbacks, verified a failing build, recorded a decision and verified a correction twice. The second confirmation linked to the original receipt without duplicating credit. Two subsequent attributed variants passed after application. Watch mode waited for the stop event. Chrome displayed the source, comparison and setup selector at desktop and mobile widths. These checks used real local tests and simulated harness events.

The skill update tests in `tests/skill-updates.test.mjs` exercise the external registry, Observe mode, proposed changes, missing or wrong owner keys, tampered reviews, rejection, application, file drift, rollback and recurrence. They also check agent separation, repeat suppression and missing attribution. Desktop and narrow-screen Chrome exercised the review queue, evidence details, command templates, JSON download, registry and return to Follow-up.

In a separate disposable example a demo key signed a proposal to extend a draft-storage skill. The test suite ran on the original failure, the fix, its confirmation and two further editor variants. The attributed two-writer check showed one of two distinct inputs passing before application and two of two afterward. This exercised measurement with a synthetic agent label. No live harness or team skill was used.

The follow-up cases in `tests/improvements.test.mjs` and `tests/serve.test.mjs` exercised escalation, stale decisions, lost evidence, changed tests, repeated passes, restoration, recurrence and privacy. A local browser rehearsal submitted a decision, observed watch mode running one extra confirmation, reopened the case at release-owner priority on regression and checked optional prevention text in a QA handoff. A failed starter proposal routed to the build lead without invoking a harness. Invalid verifier options on an existing map produced a startup case.

A separate copy of the example ran the same three trusted checks before and after changing draft storage to retain conflicting text under another key. Two requirements passed at baseline and three passed in each of the two confirmation runs. The original example retains its intentional overwrite. This demonstration used the in-memory fixture and makes no production durability claim.

`tests/verifier.test.mjs` covered external approval, changed build bytes, immutable attempt filenames, missing checks, inaccessible inputs, stale snapshots and the restricted child environment. A negative control revealed that Node could count an empty test file as passed. The reporter now excludes that wrapper. Skips, pending tests, early exits, output-only success claims, timeouts and excessive output all failed to produce a pass.

On Windows with Node 24.17.0, `npm run verify` ran the three trusted test modules in `tools/verification` against the editor and recovery fixtures. DR-1 and DR-4 passed. The DR-3 test reproduced the intended overwrite and the command returned exit code 1. This exercises an in-memory adapter. It does not establish actual browser storage durability.

Chrome checked the test filters, mobile layout, per-requirement JSON download and separation from QA request text. A disposable project running watch mode and the loopback viewer went from pass to fail to pass with three distinct receipts. Coverage reopened on the selected requirement after refresh. An unsaved Build draft survived the next update.

The requirement cases in `tests/requirements.test.mjs` exercised changed criteria, card IDs, participants, results and file contents. They checked incomplete and self-reviewed records, failed checks, unknown targets, unsafe inputs, opt-in text previews and export boundaries. The AI-DLC scenario contains simulated results.

Offline Chrome exercised Coverage on the local example at 1440 and 375 pixels, including search, filtering, stage and resource navigation, reading evidence and returning from both handoff roles. The request omitted the reviewer's name, note and file paths. The existing Build draft and completed patch survived. A separate disposable code map went from a template through Unconfirmed and Recorded to Stale when the implementation changed. Its local evidence rendered as inert text. The exported HTML and artifact omitted the private reviewer and evidence markers.

The agent handoff cases in `tests/build-console.test.mjs` exercised build and QA instructions for the supported harnesses, dependency names, separation of patch content, invalid fields and oversized inputs. The sandbox regression caught a separate clipboard path in the preview. The Build UI now uses the copy helper provided by its host.

Offline Chrome opened the rebuilt AI-DLC example and the design preview. The checks covered Codex, Claude Code and GitHub Copilot CLI request text, switching roles and destinations, the duplicate reviewer warning, an explicit patch opt-in, the preserved starter result and a 375-pixel viewport. The downloaded Markdown matched the preview. A simulated clipboard accepted the exact text and selected it for manual copying on denial. The local viewer made no HTTP requests during the exercise. The Operations guide still showed Unverified. No live provider, plugin installation or external agent permissions were tested.

The legend regression in `tests/infrastructure.test.mjs` verified projection, highlighting, selection, filter changes and switching maps. Chrome exercised the rebuilt workflow, a disposable code map and its standalone export. Checks included light and dark themes, keyboard focus, phone taps, collapse across reloads, blocked storage, guided flows and preserving manual zoom. In Construction, the dashed arrow returned from review to implementation. The Operations runbook still showed Unverified after opening Docs.

The focused suite covered changed source files, evidence invalidation, an unsafe junction, incomplete decision history, missing regression guidance, unowned Git files and local-only previews. Chrome opened the Operations guide from the draft API, displayed the incident on a narrow screen and generated a starter patch with a runbook.

## Product map

A generated criterion identifier triggered a false positive during quality preview. A fixed regression fixture checks numbered criterion labels in the handoff, exact local IDs in Coverage, rejection of sensitive criterion text and preservation of a completed evaluation after recording shipment.

The launcher browser test used a 12-release fixture with 120 feature scopes. It exercised filtering, sorting, saving and recalling a view, collapsing filtered releases, following dependencies across releases, returning to the inspector through browser history and retaining the tracked release across navigation and reload. Layout checks covered widths down to 320 pixels. The guided demo covered component layers, mapped and adjacent nodes, quality findings, resource declarations, impact and access to graph search.

In a disposable project, passing validation while built moved Release to review. Recording shipment evidence completed Release while Observe remained pending. A separate observation completed Observe. Product tests covered older clients, stale edits, scope changes, clearing a shipment and validation of saved views.

The support desk walkthrough uses a disposable launcher project and a local HTTP fixture. The response includes an example request ID and owner, with escalation set to false. The first two checks passed and the escalation check failed. The study observation is synthetic. The screenshots show the actual product map, Releases view, feature view and validation results. The site walkthrough loaded all four images and their full-size links. Browser checks found no horizontal overflow at widths of 320, 390, 768, 1024 and 1400 pixels.

On Windows with Node.js 24.17.0 the browser tests used a disposable project to check feature planning, separate release scopes, build and QA controls, requirement navigation, a failed local assertion followed by a passing rerun, outcome evidence and a simulated GitHub diff. The map restored the last matching check after reload and kept the second release independent. The suite checked layout down to 320 pixels. Product tests rejected stale saves and invalid links and preserved legacy criteria.

The launcher created an Enhancement and added a second release as MVP. After changing it to Modernization, the build included the updated type, goal and only the selected release’s scope. Product tests confirmed that older plans retain MVP as their type and that saving from an older client preserves an existing classification. Invalid types were rejected.

The documentation rehearsal detected the damaged guide and passed after restoration. Six documentation checks passed. The host prevented the directory link test from running. Two parser timing tests exceeded their thresholds during the concurrent suite and passed separately.

These checks exercise the local tool. They provide no production deployment evidence or application recovery guarantee. CI reruns the disposable rehearsal on each change.

## Everspec Intelligence

On 2026-12-29 the Windows Node.js 24.17.0 tests used disposable SQLite projects. The first import recovered legacy settings, a decision and the latest available run. Reopening after clearing history did not import them again. A duplicate check rolled back the entire run. The launcher kept two completed validations after cancellation of a third. Checks sharing a release counted once, and moving a feature did not move its past results. Tests covered retention, pause, an unknown schema and a database with a second hard link.

The recovery test copied a closed database in a disposable project, corrupted the working database and verified that the Observer rejected it without changing its contents. Restoring the copy recovered the decision and policy. The foreign key check returned no errors and a new decision succeeded. Node.js 18.20.8 rejected both launcher entry points with the upgrade message.

On Windows with Node.js 24.17.0, the disposable launcher walkthrough exercised a failing local check, a linked product target, a draft PR preview, approval, patch download, adoption, dismissal, restoration and pausing. The focused Observer suite applied both a skill patch and a reviewer brief to a temporary Git repository and compared each file to its preview. It rejected stale approvals, changed repositories and corrupt inputs. No branch was pushed or live PR opened.

The Windows review tests ran the actual adapter CLI against a disposable launcher project. A matching claim returned the approved prompt. A product finding appeared without export rights. Separate tests covered stale requests, unknown references, duplicate reviews, manual rollback, control acknowledgements, abstention, sealed event replay and approval before skill export. Browser tests used synthetic results. No live provider was invoked.

## Adaptive Quality Engineering

Node 24.17.0 on Windows exercised the Quality Engineer in a disposable project. The browser opened an ordinary workflow, changed to an AI output with an exact reference, queued an independent evaluation and recorded a failed grounding trial. Quality blocked the recommendation. Layout checks covered 320, 390, 768 and 1366 pixels. A separate CLI test exercised a synthetic adapter claim, pause and resume, sealed journal replay and stale scope rejection.

The HTTP fixture intentionally matched an older record with the expected owner. The JSON check failed the new unassigned record and duplicate IDs, then passed a unique correct record. Exact grading rejected a case mismatch even when two other trials passed. A blocked dependency affected the correct release when a feature appeared in two releases. The documentation recovery test damaged and restored a disposable guide. The linked-directory check passed. The Chromium walkthrough waited for validation to finish saving before checking the agent handoff. No live model, production workload or deployment was used.
