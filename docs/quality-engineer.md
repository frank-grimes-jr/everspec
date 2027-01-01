# Adaptive Quality Engineering

Open a feature and select **Quality Engineer**, or use **Intelligence → Quality Engineer**. Choose a release, then a feature. Everspec generates a plan locally, even before implementation starts. No model, account or adapter is required to inspect the plan.

## Try a workflow without AI

1. Create a **Support desk** project and an **Enhancement** release. Add a **Queue assignment** feature. Link the criterion “The new request belongs to the Service desk.”
2. Choose **Edit quality plan**. Select **Without AI**, describe the business impact and mark any additional risks. For the scenario enter “Submit request 42 twice after a timeout. How many assignments persist?” Set the expected result to `1` and enable exact grading. Save.
3. In **Validate**, select **JSON record**. Against your disposable local test app, enter the endpoint path, the JSON pointer `/requests` and the expected fields `{"id":"42","owner":"Service desk"}`. Start validation.
4. Open the quality plan and choose **Assign evaluation**. Specify any harness and a new session alias. Review the full assignment, approve the snapshot and queue it in **Agents**. Copy the request into a separate review session with access to approved test evidence, or use the adapter below.
5. In **Agents**, open the assignment and choose **Record evaluation**. Review and paste the returned JSON. The plan shows each result and any unresolved issue. Follow the activity link to inspect the original snapshot or the criterion link to inspect independent evidence.

For example, the JSON check fails against this response even though an older record has the correct owner.

```json
{"requests":[{"id":"41","owner":"Service desk"},{"id":"42","owner":null}]}
```

For a JSON object, the check compares each supplied top-level field by type and value. Nested values must match in full. A blank pointer selects the response root. For an array, include a string or numeric `id` and at least one other field. Duplicate IDs and missing records fail. Ambiguous configuration needs review. The original HTTP text check remains available for plain text.

## Try an AI feature

Select **AI outputs** for a summarizer or classifier. Choose **AI with actions** for an agent that can change application state. Supply a synthetic input and a trusted reference. For a classifier, use “No one can sign in after the region-wide outage” with an exact label such as `escalate`. For summaries use a rubric such as “Names the affected region and duration, preserves the count and avoids unsupported causes.” Leave exact grading off for equivalent wording.

The plan requests three separate observations for the reference, grounding and uncertainty cases. An agent with actions also has three permission and side-effect trials. Use separate fixture runs. A reviewer who lacks evidence should return `null`. Everspec cannot prove the harness actually ran a trial. Humans should sample the underlying evidence and calibrate subjective grades before relying on them.

## How the plan changes

| Release | Additional emphasis |
| --- | --- |
| General | Main journey and interruptions |
| MVP | First use and a measurable product hypothesis |
| Enhancement | Compatibility with existing workflows |
| Maintenance | Original defect and adjacent behavior |
| Modernization | Parity, data reconciliation, latency and recovery |
| Hotfix | Reproduction, focused regression, rollback and monitoring |

The initial impact follows feature priority. Local rules suggest a behavior mode from feature text. Verify both. Dependencies, component count, previous failed assignments, sensitive data, exposure, reversibility and AI actions can raise risk. High and critical plans include a known defect and a valid control. The reviewer must show that the check distinguishes them. No source code is mutated automatically.

The planner runs on demand, separately from the Observer. Use **Refresh** to see new adapter results or project checks. Each release has its own settings and recommendation. Historical evidence is retained when the plan changes. A different scope, reference, criterion digest, relevant dependency or verification result can require a new evaluation.

The planner and release tracker use the same dependency rule. A matching feature in the selected release takes precedence. Otherwise the planner considers every matching feature in other releases. A blocked upstream feature can block the recommendation. Changes to those features or their checks can require a new review.

Handoffs show launcher-generated criteria in plan order as **Criterion 1**, **Criterion 2** and so on. The preview retains their titles and check results. Open **Coverage** for the exact local IDs.

## Grading and release decisions

Replace “Describe the observation or gap” on every row, including an exact answer or a missing trial. Identify what you observed or why you could not perform the check. The journal rejects a new response that still contains this template. When reading an older response, the grader treats a passing trial supported only by the template as missing and preserves failures. The recorded response stays intact. A specific statement still needs independent review for accuracy.

For a save that can be retried, interrupt a submission in a disposable fixture. Confirm the stored records are unchanged and the draft is still editable. Change one field, retry, then read the saved records through a separate client. Check the count, the final value and all unrelated records. A single success message can hide duplicate writes. If you cannot inspect the stored state, return `null` for that trial.

| Trial value | Meaning |
| --- | --- |
| `2` | Fully meets the stated expectation |
| `1` | Partial match, treated as a failure |
| `0` | Failure |
| `null` | No conclusive evidence |

For exact grading Everspec compares returned strings against the saved answer, including case and internal whitespace. A missing observation needs review. One mismatch blocks the plan, even if all other trials passed. Each row also needs an evidence summary. A failed evaluation remains blocking through an inconclusive retest of the same plan.

The release recommendation uses the most restrictive feature result. A blocker takes precedence over missing evidence. Missing criteria, unfinished work, unresolved evaluations or missing [independent verification](verification.md) require evidence. High and critical risks require **Human review** once the evidence is complete. Lower risks become **Ready for review**. All decisions are advisory. Older launcher blueprints without verified implementation files remain **Needs evidence**.

An agent can complete its assignment and report a defect. Neither the report nor a passing local check grants independent verification. A product outcome may remain unmeasured until after release. An explicitly missed outcome blocks the recommendation. No state deploys the product or approves its release.

The [release tracker](project-console.md#track-a-release) records shipment separately. Adding or correcting a shipment note keeps the quality evaluation for that scope.

## Connect a local adapter

Use the [Agent Command Center protocol](project-console.md#connect-a-harness). Send the exact **Connected adapter** claim to `node tools/agent.mjs PROJECT_DIRECTORY` through standard input. The receipt includes the reviewed prompt and a result template. Retain the assigned session. Poll for pause, resume and cancel requests. Update your sequence number after each acknowledgement.

Return the full template under `evaluation` in a `report` message. This abbreviated example shows the shape for a conventional feature with one exact reference. Use the generated reference, IDs and number of trials for your own plan.

```json
{
  "action": "report",
  "id": "<activity ID>",
  "seq": 2,
  "state": "completed",
  "evaluation": {
    "reference": "<approved reference>",
    "results": [
      {"id":"journey","scores":[2],"evidence":"The stored owner on request 42 was Service desk."},
      {"id":"negative","scores":[2],"evidence":"A retry left request 41 untouched."},
      {"id":"release","scores":[null],"evidence":"The earlier client was unavailable."},
      {"id":"reference","observations":["1"],"evidence":"The fixture recorded one assignment."}
    ]
  }
}
```

Every case appears exactly once. Use short evidence summaries of up to 200 characters. Exact answers use `observations` instead of `scores` and accept up to 200 characters per answer. Never include credentials, personal data, raw prompts from production, or transcripts. The optional scenario and reference live in `.everspec/requirements.json`. Approved plans and returned observations live in the local agent journal, including when sealed. The approved snapshot is limited to 10,000 characters. Plan smaller features if a request exceeds that limit.

A separate session alias prevents accidental reuse of a recorded builder session on the same harness. It cannot authenticate a human or enforce the harness's permissions. The team supplies a trusted, independent review environment. Everspec launches no external model, installs no agent and writes no product changes.
