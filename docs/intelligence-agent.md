# Run an Intelligence Agent review

Use the Intelligence Agent when you want a second opinion on evidence from one to four features. Your chosen AI tool does the reasoning. Everspec prepares the request, records the assignment and keeps the answer linked to the evidence.

For example, a game might award a player twice when they retry collecting a reward. Trading might also fail on retries. A reviewer can suggest a shared test for duplicate credits and explain what would distinguish two separate bugs from a common cause.

## Start from Agents or Intelligence

1. In **Agents**, open **Tools → Ask Intelligence Agent**. In **Intelligence**, select **Ask Intelligence Agent** directly. Name the AI tool or agent runtime you plan to use. Everspec calls this your *harness*. The name is a label and gives Everspec no access to the tool.
2. Choose a primary feature and up to three others. To compare releases, select all releases in **Observer settings** first.
3. Choose **Preview request**. Read the exact text your harness will receive. Cancel and narrow the scope if it includes material you cannot share or retain.
4. Confirm the evidence and select **Queue in Agents**. The evidence is now in local agent history. **Queued** means the request is ready. Choose [manual handoff](#use-any-chat-or-coding-harness) or [a local adapter](#connect-a-local-adapter) to start the review.
5. Once the finding is recorded, open **Intelligence → For review** and select the harness name to inspect the original assignment.

| What came back | What to do next |
| --- | --- |
| Skill or reviewer | Inspect the proposed test and [review the draft](intelligence.md#bring-it-into-the-product) before exporting it. |
| Product concern | Open the feature, check the evidence and decide whether to change the design. |
| Insufficient evidence | Open the result in **Agents** to see what is missing. No recommendation is added. |

![A queued Intelligence Agent review, its harness and the controls for viewing a request and recording a finding.](ai-native/intelligence-agent.png)

## Use any chat or coding harness

Choose **Copy request**, then paste it into a fresh read-only session. Use a harness profile that disables tools and writes. Everspec cannot enforce another application's permissions. The selected provider's data handling and charges apply when you send the request.

Return to the assignment in **Agents**. Choose **Record update** to log confirmed progress. When the review finishes, select **Record finding**, paste the returned JSON object and review it for sensitive information before saving. The response must use the reference from the request. Ask the harness to correct malformed JSON instead of inventing missing evidence.

## Connect a local adapter

For a saved project, expand **Connected adapter** in the handoff. Use the exact claim JSON shown there with the [local adapter protocol](project-console.md#connect-a-harness). Each invocation of `node tools/agent.mjs <project-directory>` reads one JSON message on standard input. The adapter must be trusted to access the project folder. The digest correlates a claim with the request. It is not an access token.

1. Submit the claim only when starting execution. A successful claim returns the approved `prompt` alongside `id`, `seq`, `state` and `request`. Pass the prompt to the user's configured harness. The operator controls how the adapter invokes that harness.
2. Poll `status` and acknowledge any pause, resume or cancel request through `report`. Always use the latest sequence number. A paused review or pending control blocks submission of a finding.
3. Report completion using the full harness result as `finding`. The values below illustrate the shape. Substitute the actual activity ID, latest sequence, review reference and supported evidence IDs.

```json
{
  "action": "report",
  "id": "<activity-id>",
  "seq": 12,
  "state": "completed",
  "finding": {
    "reference": "<review-reference>",
    "kind": "skill",
    "evidence": ["E1", "E2"],
    "title": "Retry an inventory transfer",
    "reason": "Both features handle item transfers. Their failures may have different causes.",
    "trial": "Replay a completed transfer. Check that the receiver has exactly one new item."
  }
}
```

Use `skill`, `agent`, `product` or `none`. Cite the primary feature `E1` first. Cite additional IDs only if supplied and relevant. The title is limited to 80 characters. The reason and trial allow 400 characters each. For `none`, describe what evidence would change the conclusion. Use plain text with no secrets or extra fields. Everspec checks the structure and references. The reviewer remains responsible for factual accuracy.

## What gets recorded

- The preview includes feature and release names, a short goal, assignment and session counts, failed and review counts, reuse indicators and up to three short acceptance targets with available check states per feature. Long labels are shortened. Check the original feature before acting.
- Everspec excludes raw transcripts, original assignment instructions, report details, repository files and credentials from the intended input. Screening may miss private information. Review the preview and returned text.
- The approved evidence and submitted finding become part of [agent history](project-console.md#protect-and-restore-history). Immutable mode and manual rollback follow the same rules as other assignments. Rolling back the local record leaves external work unchanged. Demo history is temporary.
- Pausing observation blocks new requests. It cannot recall a shared prompt or stop a running harness. Use the adapter's controls or manage the external session directly. Observer retention and clearing decisions leave the agent journal intact.
- Intelligence Agent assignments never count as evidence of recurring work. Findings outside the current time window or no longer matching the cited scope stay in the journal. Recheck the evidence if activity changed since the request.
- A finding cannot run a tool, approve a change, modify your product or open a pull request. Treat returned text as untrusted. Inspect each product draft and confirm a proposed push separately in a Git-enabled harness.
