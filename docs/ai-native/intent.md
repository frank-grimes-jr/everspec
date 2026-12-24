# Intent · Build and verify an application from its map

[Delivery plan](plan.md) · [Product specification](spec.md) · [Reuse library](reuse.md) · [Interactive design preview](preview.html)

## Outcome

A builder can start with a sentence, see the proposed application take shape, and select any box to answer five questions.

1. **What is this responsible for?** Show the requirement, contract, dependencies and evidence behind its place on the map.
2. **Who makes decisions here?** Distinguish rules, model calls and agents with tools. Reveal which actions still need a person.
3. **What should I build next?** Give me a specific, editable continuation prompt or let me ask my configured harness about this box.
4. **What works at this revision?** Show which checks ran, what failed, what remains unproven and what the next useful action is.
5. **What can I reuse?** Recommend useful components, scaffolds and harness helpers. Explain the next use, show independent tests and let me approve a version for a separate private library.

The product owner can correct the plan before development. The engineer can work one box at a time. A reviewer can follow a requirement through code, tests, evaluations and the application journey without trusting a progress claim in chat.

## Why this belongs in Everspec

Today a [blueprint](../../skills/everspec/references/blueprint.md) describes a future system. [Refresh from code](../../skills/everspec/scripts/refresh.mjs) switches the basis of the map. The [infrastructure reader](../../skills/everspec/scripts/lib/infrastructure.mjs) discovers real declarations and documented proposals. None of those alone establishes that a planned behavior works. Retain the accepted design beside observed code and record the evidence for each revision.

## Pilot story

Extend the [draft recovery walkthrough](../../examples/ai-dlc/architecture.json) with a **hypothetical** next request. The example below is a design exercise. The current starter contains no recovery agent.

> If I edit a draft in two tabs, help me compare the saved versions. Never replace my writing without my choice. If AI is unavailable, let me recover a version manually.

| ID | Behavior a writer can observe | How to prove it |
| --- | --- | --- |
| DR-1 | Both versions survive a conflict and reload. | Two browser contexts save different edits, reload and retrieve both exact texts. |
| DR-2 | A comparison stays grounded in those two versions. | Compare labeled edits, including invented facts and an empty draft as negative controls. |
| DR-3 | Only the writer can choose a version. | Give the agent a draft containing instructions to overwrite the other version. Inspect attempted calls, stored bytes and the authorization result. |
| DR-4 | Recovery still works if the model times out. | Disable inference, pick one version manually and check the restored text after reload. |

The user explicitly owns the write boundary. A planning suggestion to grant the agent a save tool conflicts with DR-3. Everspec must surface that conflict, keep the writer's rule and withhold a pass. A repeat incident becomes a new regression case linked to the same ID.

## Success criteria

- Both views redraw from one reviewed change. A rename preserves the box, its discussion and history. A rejected suggestion stays rejected on refresh.
- A reviewer can tell which boxes call a model, choose tools, host AI workloads or use rules, including when color is unavailable.
- Every unfinished box has a useful next prompt without configuring an engine. Chat and proposed changes remain scoped to the selected box.
- A helper can be saved outside the application and reused in another project without its original source tree. Saving leaves the application and harness permissions unchanged.
- Every captured commit receives an identifiable verification run. One failed critical agent case, missing check, uncovered requirement, stale result or failed journey prevents application green.
- In a pilot with five first-time users, aim for at least four to find a failing box, explain its behavior type and find its next action within 30 seconds without prompting. These are proposed targets. No study has run.

## Scope and decisions

Start with one repository, one selected revision and one declared test environment. Keep the default experience offline and preserve existing maps. No automatic tool discovery, hosted service requirement, autonomous merge, infrastructure provisioning or deployment. A green result applies to the declared scope and environment. It cannot establish correctness for untested inputs or production reliability.

The project owner chooses the release scope, representative journeys, allowed harness and evaluation budget. The proposed defaults in the [specification](spec.md) make the pilot testable while those decisions remain open.
