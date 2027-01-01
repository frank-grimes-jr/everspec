# Using the map

## Product map

When you open a project through `npm start`, expand a release in **Overview** to inspect a feature. Press **/** to filter the map. Switch to **List** to sort results or **Tree** to see the original layout. Open **Releases** to compare goals, edit a release type or filter **Features** to one release. [Explore the product map](project-console.md#explore-a-growing-product-map) or [walk through an example](project-console.md#follow-a-feature-from-plan-to-evidence).

The [release tracker](project-console.md#track-a-release) stays under the project bar. Choose a release and click any phase to investigate its status. **Build**, **Validate**, **Release** and **Observe** each use separate evidence.

Choose **Agents** to open the [Agent Command Center](project-console.md#agent-command-center). The sidebar count shows assignments that need attention across the project. Open **Agent activity** from a feature, component or release phase to narrow the list. Follow an assignment back to its feature by selecting the name in **Overview**.

Choose **Architecture** to [trace feature impact](project-console.md#trace-a-feature-through-architecture) in **Layers**, **Impact** or **Infrastructure**. Choose **Graph** for the technical viewer or press **/** to search it. Use **Overview** in the [project sidebar](project-console.md#navigate-a-project) to return to the product map. **Ctrl+K** (**⌘K** on Mac) searches the project. **More** holds additional tools such as Docs and Export. Standalone maps open directly in the technical viewer.

The [optional demo](../README.md#try-the-demo) opens on a board of stages. Double-click a stage to see the steps inside. Select a card for details or use **Flows** for a narrated example. Use Filters to toggle handoffs or decisions and feedback.

## Legend

The **Legend** at the bottom shows only the types of cards and lines on this board. It updates as you open a stage, switch to Infrastructure or change a filter. The same key travels with an offline export.

- **Cards** match the colors and icons on the map. In a workflow, purple marks a stage, blue a work step and amber a review step (a step with `kind` set to `test`). These colors describe roles. Health findings appear separately under **Health** on code maps.
- **Lines** point toward the destination. In **Construction**, follow the solid teal arrow from **Implement** to **Verify and review**. The dashed pink arrow shows how a failed check sends the work back. On Infrastructure, the arrow points to the resource that the first resource depends on.
- **Hover or focus** a legend item to preview it. **Click, tap or press Enter** to keep it highlighted. Select it again or press **Esc** to return to the previous selection. A highlight leaves the layout and filters intact. To hide a line type, use **Filters**.
- **Select Legend** to collapse or expand it. The browser remembers this choice when storage is available. On a phone the legend moves out of the way while details are open.

![Construction with a teal handoff to review, a dashed pink return for a failed check, and the matching legend below](images/legend.png)

## Documentation

Open **Docs** in the top bar or use **Read guides** on a component or resource. **Coverage** lists documentation owners. Choose a guide to read its status and the available local text. Choose **Runbooks**, **Playbooks**, **Decisions** or **Incidents** to filter across the application. The useful next step for an unverified runbook is a recovery rehearsal.

**Propose update** prepares an editable request for a coding agent. Copying the request sends nothing. Review its contents and any proposed changes before applying them. Rebuild after edits to refresh the snapshot. See [Documentation as code](documentation.md).

## Requirement coverage

Open **Coverage** (the checklist) for the whole project or choose **Requirement coverage** on a component, stage or resource. Search for a requirement, filter to **Needs work** and inspect the builder, reviewer, check results and evidence. Select a linked card to return to the map. Prepare a build or QA handoff for just that criterion.

**Recorded** means the saved project record matches the listed inputs. For an unconfigured project use **Map requirements** on a card. See [setting up coverage and reviewing evidence](requirements.md).

After [independent verification](verification.md), the list shows measured outcomes. Filter by **Passed**, **Failed**, **Blocked** or **Stale**. Open **Run evidence** for the check file, counts, exit code, test duration and exact input fingerprints. Choose **Save evidence** for a local JSON copy. A passing run leaves any open review findings intact.

## Build from a specification

In a launcher project with features, **Build** on a feature uses that feature’s scope for the selected release. From **Overview**, choose a release or **Original project spec**, then **Review build**. The following controls also work in the standalone technical viewer.

With the local server running, a failed proposal enters [**Coverage → Follow-up**](follow-up.md). The queue keeps the mode and outcome. Save the detailed log separately if you need it. A cancelled run does not count as a failure.

1. Select **Build** in the top bar. Review the prefilled project summary or replace it with your written specification. You can open a Markdown or plain text file up to 64,000 characters. Put one acceptance criterion on each bullet or numbered line.
2. Choose **Offline starter** or an enabled **Implementation** mode and select **Accept spec and build**. This freezes the text for this run. For a separate team agent, follow [Use your own agent](#use-your-own-agent) instead.
3. Watch the **Build console** for the timestamped events, decisions and proposed files. Uncheck **Follow log** to read earlier entries. Recheck it to catch up. **Minimize** keeps the run active. Select **Build** again to reopen it. **Stop** aborts the current request.
4. Expand **Accepted specification** and **Review proposed patch**. Save the log and patch before reloading or starting another run. They can contain project details. **Review spec again** lets you correct the text and start a new run.

| Build mode | What happens |
| --- | --- |
| Offline starter | The patch under `everspec-starter/` includes the spec, a Node.js stub, pending tests, six draft guides and a documentation policy. Each list item becomes one `test.todo`. Without a list, each non-heading line becomes a case. No network or CLI is needed. |
| Implementation | With an available `--engine codex` or `--engine claude`, request implementation, tests and an assessment of affected documentation. The selected CLI has read-only access. The server streams activity, decisions, proposed files and suggested checks. |
| My agent · manual handoff | Prepare a request for a specialist in Codex, Claude Code or GitHub Copilot CLI. No connected engine or plugin is required. |

**Ready for review** means the output has diff headers. Everspec does not apply the patch, install dependencies, run tests, commit or deploy. Inspect the proposed paths and content, then use `git apply --check <downloaded-file.patch>` in the intended checkout to check whether it applies cleanly. Verification remains separate. The run lives in this browser tab. Shared HTML exports omit the Build control.

![The build console showing a draft recovery starter patch, pending tests, and a downloadable log](ai-native/build-console.png)

## Use your own agent

1. Open **Build**, review the specification and choose **My agent · manual handoff** under **Build mode**. Select **Prepare handoff**. This opens a preview without starting a run.
2. Choose **Build proposal** for a suggested diff or **QA review** for gaps and reproducible tests. Pick a harness and enter the specialist's name or ID. Use a fresh session for QA. Everspec warns if you select the same agent and harness for both tasks.
3. Expand **Skills and plugins** only if the agent requires them. List names separated by commas. Everspec includes the names in the request. It cannot check that the dependencies are installed.
4. QA can review the spec alone. To include a builder's diff, check **Paste a proposed patch for review** and paste it. After an Everspec build you can instead select **Prepare QA handoff** and check **Include this run’s proposed patch**. Review the full text again when changing the destination.
5. Choose **Copy request** or **Save request**. Verify the intended agent in the external session and paste the text there. Codex receives a request to delegate. In Claude Code or Copilot CLI, first select the specialist in that tool. See [provider details and limitations](ai-native/byoa.md#native-integration-proposal).

Agent choices stay in this tab until reload. Saved requests and clipboard contents may include private text. Remove secrets before sharing. The external harness controls data sharing and permissions. Everspec cannot verify external activity or mark tests passed from a handoff.

## Infrastructure

Use the switch at the top to move between **Components** and **Infrastructure**. Search within Infrastructure by resource, type, tool or file path. Connections run from the resource to its dependency. Selecting a resource shows where it was declared, with a line number when available. The **Depends on** and **Used by** lists let you follow a connection in either direction. Both views travel with an offline export.

For a workflow, rebuild after changing files in the project directory. For a code map, scan again and rebuild or use `refresh.mjs`. The map respects the architecture's `ignore` patterns. A document or manifest can supply resources even if its file category is hidden from Components.

| Source | What the map reads |
| --- | --- |
| Terraform | Resources, data sources, modules and direct references in `.tf` and `.tf.json` files in the same directory |
| Bicep | Symbolic resource and module declarations and references in a `.bicep` file |
| CDK | TypeScript, JavaScript and Python stack files importing CDK, with literal IDs and direct construct references |
| Docker Compose | Services and `depends_on` in Compose YAML files |
| Kubernetes | Named objects in YAML manifests |
| CloudFormation | Logical IDs, resource types, dependencies and common references in YAML, `*.template.json` and `*.cfn.json` |
| Documentation | Inventory rows, bullets and fenced code examples under an Infrastructure heading in Markdown, MDX or text |

For example, add a section like this to a project's README.

```md
## Infrastructure

| Resource | Type | Depends on |
| --- | --- | --- |
| api | Application service | queue, store |
| queue | Event queue | |
| store | Database | |
```

You can also use one bullet per resource, such as `- api (Application service) -> queue, store`. Use short identifiers without spaces. List each dependency in the same document. For snippets, label fenced blocks with a language such as `terraform`, `bicep`, `typescript` or `python`. Documentation is labeled separately so you can distinguish a proposal from code.

Inference is static. It skips tests, fixtures, generated CDK output, Terraform caches and files over the size limit (2 MiB by default). It does not execute stacks, expand generated names, query deployment state or guess resources from passing mentions. When there is no supported evidence, the view stays empty.

## Code maps

Code maps also have file, endpoint and Health views.

The map is a board of cards connected by lines. Each card is a part of your app: a big area like "Main server", a group of files, a single file, or an endpoint (a request the server can receive). Lines show what uses what.

## Getting around

| To… | Do this |
|---|---|
| go inside a card | double-click it, or select it and press **Enter** |
| go back up | **Backspace**, the back arrow, or the breadcrumbs at the top |
| pan | drag the background |
| zoom | scroll, or **+** / **−** |
| fit everything on screen | **F**, or the frame button bottom-left |
| find a mapped item | **/**, then type a name, file or URL. On standalone maps **Ctrl/⌘ K** also opens map search. |
| find a project page, action, release or feature | **Ctrl/⌘ K** in the launcher |
| see details | click a card; the panel on the right fills in |
| show or hide the panel | **P**, or the panel button top-right |
| close a menu, stop a flow, clear a selection | **Esc** |

The details on cards simplify as you zoom out: descriptions drop away and titles get bigger, so the map stays readable from far away.

### On a phone or tablet

- **Drag** with one finger to pan, and **pinch** with two to zoom.
- **Tap a card** to see its details in a sheet at the bottom. **Open** in the sheet goes inside the card. Tapping empty space, going in or up, or **Esc** puts the sheet away.
- The top bar wraps onto two rows and its buttons show only their icons. On a phone the zoom buttons sit in the top row, and the description under the title folds to one line, with **More** to read the rest.

Nothing changes with a mouse in a window 1000 px wide or wider. Phone and tablet support was built by [@menachem-kurkus](https://github.com/menachem-kurkus).

## Cards

- **Title and description:** a plain-English name, and one line on what it does.
- **Footer:** how much is inside (modules, files or endpoints) on the left. On the right, a green tag when it's part of recent work.
- **Endpoint cards** show the method and address (`POST /api/orders`) above their name.
- **A small amber dot** after a title means there's a note pinned to that file.
- **Pill-shaped cards at the edges** of a view are things outside it. The brackets above each column say which side is which:
  - **Used by:** outside parts that use or call into this one.
  - **Inside ‹name›:** what this part is made of.
  - **Uses:** outside parts it relies on, like a database or Stripe.

  Double-click an outside card to jump there.

<img src="images/inside.png" alt="Inside a part of the server: what uses it on the left, its files in the middle, outside services on the right">

Hover over a card for a moment to see what kind of thing it is, where it lives, and how big it is. Hover over a line to see what it carries, for example which endpoints a screen calls.

## The side panel

Click anything to see it in the panel: its full description, what it's part of, what's inside it, what it's **used by** and what it **depends on**, its endpoints, and buttons to open it or ask about it. With nothing selected, the panel describes the current view, or the whole app at the top level.

Drag the panel's left edge to resize it.

## Header buttons

### Health
A count of important issues, and a plain-language list of problems the scan found:
- passwords and keys written into the code, or into a committed `.env` file;
- secret keys in settings the browser gets, like an OpenAI key in a `VITE_` or `NEXT_PUBLIC_` variable;
- Supabase tables with row-level security switched off, and database rules that let anyone change a table (row-level security switched on in a loop over a list of tables counts for those tables; when a migration switches it on for tables it doesn't name, the tables it may cover are reported as "can't tell" instead);
- Firebase rules that let anyone read or change your data or files, including "test mode" rules and when they run out;
- Stripe webhooks that act on payments without checking Stripe's signature, so anyone could fake one;
- servers that let any website call them, flagged as worth fixing when login cookies go along too;
- endpoints that let anyone change or read data without signing in, ASP.NET Core apps included;
- files nothing uses;
- files over about 1,000 lines, which AI struggles to edit safely.

Below the count, **What was checked** says what each check had to look at: how many endpoints, Supabase tables, Firebase rules files, Stripe webhooks and files it read, or that it found none. A check with nothing to look at can't find a problem, so a short list isn't always a clean bill of health. The line stands out when it matters, for example when the code looks like it runs a server (a `createServer` call, `Deno.serve`, a Supabase Edge Function, PHP that reads `$_POST` or declares `#[Route]`s) but no endpoints were found, which usually means they're set up in a way Everspec doesn't recognise yet.

Each issue has **Show on map**, which highlights the affected files and endpoints with notes, and **Fix with AI** (or the explicitly selected engine), which copies a ready-made prompt naming the exact files and lines and the safe fix. It's a quick automatic check, not a security audit. On a blueprint this button is **Review** instead (see [Blueprints](#blueprints)).

Health leaves password hashes and encrypted values alone (bcrypt, argon2, dotenvx, sops, Ansible Vault and similar), and goes by the value, so a backup with one value left unencrypted is still flagged. It can only recognise encryption that marks itself, and it can't read a `.env` file that git ignores. It also doesn't judge sign-in on endpoints in a route table (`"GET /api/orders": listOrders`) or on Django endpoints, because the check isn't where it can read it for each route, so no report there doesn't mean those endpoints are protected.

It also leaves alone what's public on purpose, as long as it only reads: feeds and files for crawlers and AI tools (`rss.xml`, `llms.txt` and similar), addresses your project lists in its `llms.txt` or allows in its `robots.txt`, responses marked `Cache-Control: public`, and Next.js `GET` routes that read no database, session or server secret, even through what they import. Endpoints that change data are always checked. Payload CMS's own API routes count as checked, because Payload applies its access rules, so check those rules yourself. A token passed to a browser tracker's script is left alone too, since every visitor already has it, and so are publishable keys made to go in web pages (`pk_…` from Stripe, Clerk and others, Supabase's `sb_publishable_…`); their secret partners (`sk_…`, `sb_secret_…`) are still flagged.

For passwords and keys, Health goes by what's written, not just the name: a variable a script or pipeline fills in (`"$DB_PASSWORD"`, `${{ secrets.TOKEN }}`, `$(dbPassword)`, a psql `:'app_password'`), the browser's autofill words (`new-password`), placeholders such as `your-key-here` or `troque-esta-chave` (in English, Portuguese, Spanish, French and German), SQL comments and made-up keys with a run of the alphabet in them are left alone, while a password written in next to them is still flagged. For files nothing uses, it leaves alone Expo Router screens (every file in the `app/` folder of an app that uses `expo-router`) and files whose name another file mentions, such as `users.service` in a NestJS module.

A login check that runs before every request, like Express's `app.use(requireAuth)` or Hono's `app.use('/api/*', auth)` for everything under a path, counts for the endpoints behind it, and so does a NestJS guard for the whole app (`{ provide: APP_GUARD, useClass: JwtAuthGuard }` or `app.useGlobalGuards(new JwtAuthGuard())`) for that app's controllers, except routes marked `@Public()`. Only middleware whose name says what it checks counts: `cors()`, `helmet()`, a session being loaded or a word in its options (a header named `X-Refreshed-Token`) doesn't. When such a check is all that protects some endpoints, the Health panel names it and where it is, so you can see what a clean result rests on.

In ASP.NET Core, `[Authorize]` and `.RequireAuthorization()` count wherever they are: on the action or endpoint, its controller or route group, or a base controller. `[AllowAnonymous]` and `.AllowAnonymous()` mark an endpoint public on purpose, so it isn't reported. An app-wide fallback policy, an `AuthorizeFilter` on every controller or `MapControllers().RequireAuthorization()` counts only for the endpoints of its own project (the folder of its `.csproj`), so in a repo with several services one service's policy doesn't hide another's open endpoints.

If an issue is wrong, press **Not a problem** and add a reason if you like. It moves to the bottom of the list and out of the count, and stays that way when the map is rebuilt. Editing elsewhere in the file won't bring it back, but it does show again if the same check finds something new in that file or the issue changes severity. **Show again** undoes it. Exported copies keep the issue set apart but leave your reason out.

### Recent work
Appears when Claude or Codex has just changed things. It lays the changed cards out on one board, with what you asked for, a summary of what was done, and a note on every card. Elsewhere on the map, changed cards have a green ring and a **Changed** or **New** tag, and the parts that contain them show **N changed**, so you can follow the green down from the top level.

### Screens
Every page of your app that Everspec detected. Pick one to see everything behind it: its components, the requests it makes, the server code that answers them, the data they touch, and outside services.

### Export
Saves a copy of the map to send to anyone, such as a teammate, a client, or someone without Claude or Codex. It's one HTML file that opens in any browser with nothing to install. The copy has the whole map, search, screens, the tour and flows, but no Ask bar, no **Fix with Claude** or **Build this** requests, no editor links, and nothing about your computer, like its folder path. An **Exported** label beside the title shows the date, and a small **Made with Everspec** link at the bottom leads here.

You choose what goes in:
- **Flows and the tour**, and **notes pinned to files**, on by default;
- **Recent work**, off by default;
- **Health check** (or the **design review** on a blueprint), off by default. Health lists the endpoints anyone can use and where secrets sit in the code (never their values), so only include it for people you trust.

Every copy shows how the app fits together (each part, file and endpoint, with names and descriptions), but not your source code. Export needs the map's server; on a map opened straight from its file, the button shows the command to run instead. You can also ask Claude or Codex to "export the map".

### Start here
Choose this button to start or replay the one-minute tour. The launcher also starts the tour when you select **Explore demo**.

### Flows
Guided walkthroughs of the app's main jobs, like "Checkout" or "Sign up". A flow moves across the board step by step, with a narration at each stop. Use **←** / **→** or the flow bar's buttons to step through, and **Esc** to stop.

With an enabled engine, **Request a new flow** lets you describe one in plain words ("how does a refund get back to the customer's card?"), and Claude or Codex traces it through the code. Flows you request are saved with the map.

### Filters
- **Show connections:** turn kinds of lines on or off (Uses, Web requests, Background jobs and so on).
- **Show technical detail:** switch to developer terms (Imports, HTTP, Queues), and show each file's exports.
- **Highlight recent work:** turn the green highlights off for a clean map.

## Asking questions

The [optional Ask controls](troubleshooting.md#optional-ask-controls) and related right-click actions appear only when an engine is active.

<img src="images/ask.png" alt="An answer board with numbered cards and a written walkthrough">

Type into the Ask bar at the bottom and press **Enter**. Claude or Codex answers in a few sentences and shows an **answer board**: just the cards involved, how they connect, a short note on each, and a numbered walkthrough when the answer is a sequence. Follow-up suggestions appear under the answer. **Back to map** returns to where you were.

- **Right-click → Ask about this** on any card or line adds it to your question as context.
- The label in the bar shows what's answering. **Claude Code** means the Claude Code CLI and **Codex** means Codex, both running on your computer and able to read your source code. **Claude** means the map was opened in the Claude app, which answers from the map alone.

## Blueprints

Everything above describes a map of existing code, which is what most maps are. A blueprint is the other kind: a map planned from a PRD or a spec before the code exists (see [Getting started](getting-started.md#plan-something-you-havent-built-yet)). It works the same way, with a few differences:

- **Dashed cards and a Blueprint label** beside the board's title show it's a plan. With nothing selected, the panel says which document it was planned from, the stack and the assumptions made.
- **Review** replaces Health. It's a design review of the plan: endpoints anyone could use to change data, endpoints with no decision on who may use them, questions the PRD leaves open, and pieces nothing connects to. Use **Show on map** to locate an item. **Resolve with AI** copies a request. With Change enabled, **Resolve on the map** fills in the request instead.
- **Who may use it:** an endpoint's panel says whether anyone, signed-in people (and which ones), your own team, or another service may use it.
- **Build it:** every part and file has **Build this with AI**, which shows a request to build just that piece the way the plan describes (its files, endpoints, what it relies on and any open questions), ready to copy into Claude Code or Codex.
- **Optional Ask and Change:** the Ask bar has a switch. **Ask** answers questions from the plan and the PRD. **Change** takes requests like "also plan out refunds" or "drop the admin page". It takes a few minutes; then the map redraws, the new and changed cards are highlighted as recent work, and a summary offers **Show N changes**, **Undo** and suggested next changes.

## Right-click menus

| On | You get |
|---|---|
| a card | Open · Show on the map · Ask about this · Show details · Copy name · Copy path (or endpoint) · Open in editor |
| a line | Ask about this connection · Show details |
| the background | Ask about this view · Up one level · Back to overview · Fit to screen · Search |

**Open in editor** opens the file at the right line, in VS Code unless you choose another editor.

### Choosing the editor

**Open in editor**, **Open handler** and the right-click **Open in editor** all use the same setting. Set it in `everspec/architecture.json` (or ask Claude or Codex to: "open files from the map in Cursor"):

```json
{ "editor": "cursor" }
```

or for one run of the map's server, for every map it shows, which wins over `architecture.json`:

```bash
node everspec/serve.mjs --editor zed
```

`open.mjs` passes `--editor` on (and restarts a running server that uses a different one), and `EVERSPEC_EDITOR=cursor` (in PowerShell, `$env:EVERSPEC_EDITOR = "cursor"`) sets it for every server you start.

The setting is an editor's name or a link of your own:

| Name | Opens |
|---|---|
| `vscode` (the default) | `vscode://file/{path}:{line}` |
| `vscode-insiders`, `vscodium`, `cursor`, `windsurf`, `zed` | the same link in that editor's scheme, e.g. `cursor://file/{path}:{line}` |
| `idea`, `phpstorm` | `idea://open?file={path}&line={line}` (and `phpstorm://…`), where the IDE registers its links (macOS, or with JetBrains Toolbox) |

A link of your own uses `{path}` (the file's full path, required), `{line}` and `{column}` (always 1, since the map knows lines only), for example `"zed://file/{path}:{line}:{column}"` or `"pycharm://open?file={path}&line={line}"`. It must use an editor's own scheme: `vscode`, `vscode-insiders`, `vscodium`, `cursor`, `windsurf`, `zed`, `idea`, `phpstorm`, `pycharm`, `webstorm`, `goland`, `rubymine`, `clion`, `rider`, `txmt`, `mvim` or `subl`. Web addresses, `file:`, `javascript:` and `data:` links aren't allowed, so nothing written into `architecture.json` can turn the button into something else; the build names a setting it can't use, and the map's server won't start with one. Open an issue to add an editor's scheme. Exported copies have no editor links.

## Links to a place on the map

The address in the browser follows you around the map, so you can bookmark or share a link to any view. The part after `#` says where:

| Address ends with | Opens |
|---|---|
| *(nothing)* | the overview |
| `#v=<view>` | inside a card, for example `#v=n%3Aapi` |
| `#v=<view>&s=<item>` | inside a card, with one item selected and its details in the panel |
| `#s=<item>` | the overview, with one card selected |

The easiest way to get one is to go there on the map and copy the address. **Back** and **Forward** in the browser move between the places you've been. An address that names something the map no longer has opens the overview instead.

## Embedding the map and locked-down browsers

A map is one HTML file, so you can show it inside another page with an `<iframe>`, including a sandboxed one such as `<iframe sandbox="allow-scripts" src="everspec/index.html">`. A sandboxed frame, a private window or strict browser settings can stop the map from saving anything, using the clipboard or opening new windows. The map still works:

- **Settings** (panel width, panel open or closed, connection filters, technical detail, recent-work highlights, the folded description, Health issues marked "Not a problem") hold while the page is open, and start fresh next time.
- **Start here** works even when storage is unavailable.
- **Copy buttons** say "Copied" only when the text really was copied. If the browser blocks copying, the text is selected for you to copy yourself.
- **Links that open a new window** show the address to copy when the browser blocks the window.

Existing embedded links with `tour=0` continue to work.

```
everspec/index.html#tour=0
everspec/index.html#tour=0&v=n%3Aapi
```

`tour=0` stays in the address as people move around the map. **Start here** still works.

### Handing "Ask about this" to the page around the map

An exported copy has no Ask bar. If the page you embed it in has its own way to ask questions, it can take over **Ask about this**: add `ask=host` to the address.

```
map.html#ask=host
map.html#ask=host&tour=0&v=n%3Aapi
```

Then right-clicking a card, a line or the background shows **Ask about this**, and choosing it sends the page around the map a message:

```js
{ type: 'everspec:ask', items: [{ id: 'f:api/app/auth.py', name: 'Sign-in check' }] }
```

`items` holds the card, both ends of a line, or the part being viewed (empty at the top level). Ids are the map's own (`n:` part, `f:` file, `r:` endpoint), the same ones `#v=` and `#s=` take. Nothing else is sent, and only when someone chooses it. The page listens with `window.addEventListener('message', …)`; check that `event.source` is the map's frame, since the message is posted to whatever page holds the map. Without `ask=host`, or when the map isn't inside another page, an exported copy sends nothing and shows no Ask items, as before.
