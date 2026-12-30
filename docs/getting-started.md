# Getting started

Run `npm start` in the checkout with Node.js 24+ to open **Projects**. No plugins or accounts are needed. The standalone mapping tools below still support Node.js 18+.

1. Name the application. Type a description or import a Markdown or text file of up to 64,000 characters.
2. Describe the product vision in prose. Add optional bullets for testable requirements and name the first release. Leave the type as **General** or choose a [release type](project-console.md#plan-a-release).
3. Choose **Create project**, then **Add feature**. Review the draft user story and criteria or link existing requirements. Use **Save feature** to add it to the map.
4. Open a feature to inspect stories, update progress or prepare a scoped handoff. Choose **Build** from the overview to review a release or the original spec. **Architecture** opens the technical map.
5. Open **[Agents](project-console.md#agent-command-center)** to see validation runs and tracked assignments. To try it without an agent, open **Explore demo** and choose **Agents** in the product view.
6. Select the project name in the [top bar](project-console.md#navigate-a-project) to return to **Projects**. Each project lives in its own Git-ignored folder under `.everspec-projects/`. Save any Build output before leaving the tab.

[Follow the support desk walkthrough](project-console.md#follow-a-feature-from-plan-to-evidence) to try the product map with example answers, a success measure and a testable requirement.

For a guided example, choose [**Explore demo**](../README.md#try-the-demo). Edit the example JSON and run `npm run build` to redraw it.

## Install

For optional code maps, follow the [Codex installation guide](codex.md#install) or run these commands for Claude Code.

```sh
claude plugin marketplace add frank-grimes-jr/everspec
claude plugin install everspec@everspec
```

Start a new session to load the skill. You can also [run the scripts directly](development.md#try-your-working-copy) or try your working copy in [Codex](codex.md#trying-a-working-copy) or [Claude Code](development.md#try-your-working-copy).

## Make your first map

1. **Open your project.** In the Claude desktop app's Code tab, choose your project's folder in the row under the prompt box before sending your first message. In the Codex app, open the project's folder. In a terminal, run `claude` or `codex` from the project folder.

   If your app is split across several repos (say `web/` and `api/` side by side), open the folder that contains them all. Everspec maps them together and connects the requests between them.

2. **Ask for it:**

   > Make me a map of this app.

   In Claude Code you can also pick **everspec** from the **/** menu, or type `/everspec:everspec`. In Codex, type `$everspec`.

3. **Let it work.** This is what happens:
   - A scan lists every file, import, endpoint and web request. This takes seconds and costs no tokens.
   - Claude or Codex reads your READMEs, setup files and entry points, then decides the main parts of your app and what each one is for.
   - It writes a plain-English name and a one-line description for every file and endpoint. In Claude Code, projects with more than about 150 files are split across parallel helpers.
   - The map is built and checked: connections, Health issues and screens.

   A small app takes a few minutes, a large one longer. You may be asked to let it run Everspec's scripts (`node …`); allow them.

4. **Look around.** The map opens by itself, in the app's browser pane or your web browser. Choose **Start here** for a one-minute tour. The reply sums up how your app fits together and points out anything serious the Health check found.

See [Using the map](using-the-map.md) for everything you can do on it.

## Keep it up to date

After you, or your AI, have worked on the code:

> Update the map.

Everspec re-scans and compares with the last map. Moved files keep their descriptions, deleted ones disappear, and only what's new or what changed in purpose is rewritten. A map already open in your browser reloads itself, and the cards that just changed light up green under **Recent work**.

## Plan something you haven't built yet

Everything above is about Everspec's main job: mapping code that already exists. It has a second use, for when there's no code yet: drawing a **blueprint** of an app from a PRD, a spec or a description of what you want to build. Open the folder you'll build it in (an empty one is fine), share the document, and ask:

> Here's my PRD. Make me a map of what we'd need to build.

You get a **blueprint**: the same map, with every part, file, endpoint and screen the app would need, how they connect, and the outside services they rely on. Its cards have dashed outlines so you can tell it's a plan. The reply names the stack Claude or Codex chose, what it assumed, and the questions your PRD leaves open.

On the map:
- **Review** lists what the plan still has to decide, like endpoints anyone could use or open questions. Use the copyable prompt to address an issue or edit the plan directly.
- With an enabled agent, switch the Ask bar to **Change** to shape the plan ("also plan out refunds"). The map redraws with what changed highlighted, and **Undo** puts it back.
- Each part has **Build this with AI**, a ready request to build just that part.

Once the code exists, ask Claude or Codex to "map the real code now", and the blueprint becomes a normal map. See [Blueprints](how-it-works.md#blueprints) for how it works.

## Open the map yourself

Open `everspec/index.html` directly for offline viewing or run `node everspec/serve.mjs` from your project folder for local export and live reload. The server prints the loopback URL. Ask and Change are hidden unless you [enable an engine](troubleshooting.md#optional-ask-controls).

When the map is opened for you, the server runs in the background and stops by itself two hours after you close the last tab. To stop it sooner:

```bash
node everspec/serve.mjs --stop
```

## Update the plugin

Rebuild generated maps after updating the checkout. For a copied plugin, reinstall it from your working copy before rebuilding.

## Remove it

```bash
claude plugin uninstall everspec@everspec
```

In Codex, see [Update or remove it](codex.md#update-or-remove-it). Then delete the `everspec/` folder (and, if you used Claude Code, the Everspec section of `CLAUDE.local.md`) from any project you used it in.
