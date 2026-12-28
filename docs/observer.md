# What is the Observer?

The Observer is the local, rules-based part of Everspec Intelligence. It helps a product team decide when to turn repeated work into a skill, ask an independent reviewer for help, or revisit a feature's outcome. It runs inside the project viewer. It has no model, account or ability to start an agent.

A **skill** is a reusable procedure. An **agent brief** describes a job, its limits and what the reviewer should return. The **Observer** suggests both. The team decides whether either belongs in its product repository.

## What happens when work changes?

```mermaid
flowchart TD
    A[Agent Command Center] --> D[Observer]
    B[Release and feature scope] --> D
    C[Validation and verification] --> D
    D --> E{Relevant evidence?}
    E -->|Outcome only| F[Starter ideas]
    E -->|Failure or repeated work| G[Review suggestions]
    E -->|Built without a clear result| H[Review outcome]
    F --> I[Human review]
    G --> I
    I -->|Approve| J[Product file or patch]
    I -->|Defer| K[Set aside]
    J --> L[Team confirms adoption]
    L --> M[Compare later results]
```

With the viewer open and visible, the console checks for changes every 15 seconds outside edit dialogs. The Observer reads only the selected project. It uses the latest report for each assignment, linked acceptance checks, release scope and recorded outcomes. It can look for registered skills and previously successful review assignments in that scope. It never reads private harness conversations or polls a remote repository.

Only explicit links connect an assignment to a feature in a release. A series of status updates is still one assignment. The same session name in different harnesses counts separately. Unlinked assignments with matching titles can be grouped in the project-wide view.

## A worked example

Suppose a game team is building treasure map redemption. The goal is for each map to award its treasure exactly once. Five separate sessions report work on the same feature in the same release.

| Session | Assignment | Latest report |
| --- | --- | --- |
| 1 | Implement purchases | Completed |
| 2 | Deliver the reward | Completed |
| 3 | Check a full inventory | Failed |
| 4 | Fix duplicate rewards | Completed |
| 5 | Retry redemption | Failed |

The Observer sees five sessions and two failed assignments. It recognizes inventory and reward terms in the feature or criteria. It can now suggest two different actions.

- **Create or reuse a skill.** Record inventory and balances, redeem a map, retry it and compare all credits and debits. Repeat with a full inventory.
- **Ask for independent review.** Give a separate reviewer the change and synthetic results. Ask which case violates the one-reward rule, what evidence supports the finding and what remains untested.

One failed assignment could be a test setup problem. The Observer cannot determine the root cause. Open the supporting records before deciding whether the team needs a new procedure, a reviewer or a simpler fix.

## How much evidence is there?

| Label | Rule |
| --- | --- |
| Starter | A feature outcome or acceptance criteria give the team a starting point before a failure or recurring pattern appears. |
| Early | One failed local check or a failed or review assignment can prompt action. |
| Moderate | At least two distinct sessions worked on the scope, or current independent verification failed. |
| High | At least five sessions and at least two failed or review assignments occur in scope. |
| Direct | A built feature has an unknown, missed or review outcome. Inspect its success measure. |

These labels describe the amount and type of evidence. They are heuristics. They do not predict whether a recommendation will work. A completed assignment is a report from the harness. Local checks and independent verification remain separate. Neither alone establishes that users achieved the intended outcome.

## When to ask the Intelligence Agent

If several features appear to have a common problem, you can [ask your harness for a review](intelligence-agent.md). The Observer supplies a bounded evidence summary. Your chosen harness interprets the evidence and can return a recommendation or explain what is missing. The Agent Command Center records that assignment separately. The Observer excludes these assignments from its own activity counts.

## What stays under your control?

The Observer has no model cost, tools for changing code or authority to approve work. It cannot infer an architectural cause across unrelated features, learn new rules from dismissals or watch sessions outside the project. Closing the viewer stops observation. The underlying project history remains available when you reopen it.

Use **Observer settings** to pause observation, choose a release, limit inputs or change the lookback and decision retention periods. Decisions and impact baselines are local and can be cleared. The Agent Command Center maintains its own event journal. A decision to adopt a recommendation does not change that journal or prove the change was used.

Before sharing a draft, check the product target, proposed file, criterion text and existing capabilities. A Git-enabled harness can receive a reviewed request for a draft pull request. The operator controls the handoff, the push and the review. Compare later results with the original baseline and inspect the product outcome before attributing any improvement to the change.
