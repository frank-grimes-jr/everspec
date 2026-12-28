# Requirement coverage

A passing reload check tells us little about what happens when two tabs save different edits. **Coverage** lets you follow each expected behavior from the map to its builder, reviewer and evidence.

The ordinary builder shows project records. Use [independent verification](verification.md) to test a local build, automatically rerun checks on changes and save evidence from a real run. After verification, the list shows test outcomes and the detail view keeps the original project record visible.

## Link a feature

Open a feature on the [product map](project-console.md#plan-a-release). Use **Add story** or **Edit** beside a story to link existing criteria or enter a new criterion per line. Expand **Architecture for new criteria** to review targets. Selecting a saved criterion opens Coverage. Removing its link from one story keeps the criterion available elsewhere.

The launcher keeps its optional `product` field alongside the requirements in the version 1 manifest. Preserve this field and referenced IDs when editing the file. The file size limit includes the plan. A local validation result on the product map remains separate from independent verification in Coverage.

## Try the walkthrough

After a failed or blocked run, open [**Follow-up**](follow-up.md) to see the local escalation and compare the results of a decision. A successful test can still have open follow-up. Confirmed prevention steps are available for explicit inclusion in the next request.

1. Open **Coverage** (the checklist icon). The AI-DLC example contains three simulated requirements. The first view prioritizes a failure.
2. Select **DR-3** and expand **Read evidence**. Compare the second writer’s result with **DR-1**, which covers only a single writer.
3. Select **Implement** or **draft-store** to open the linked card. Its **Requirement coverage** section lists the number of related requirements. A stage includes its children and counts shared requirements once.
4. Open that section and choose **Show all cards** to return to project scope. Search by ID, title, card, participant or check. **Needs work** shows everything except matching, complete records.
5. Choose **Prepare QA handoff** or **Prepare build handoff**. The only project context automatically supplied is the selected ID and requirement text. The [manual agent handoff](using-the-map.md#use-your-own-agent) lets you choose a specialist and preview the request. A QA reviewer can opt into a separate pasted diff. Returning leaves any existing build draft or proposal intact.

![Coverage showing DR-3, a simulated failure, the reviewer’s finding and a local evidence file](ai-native/coverage.png)

## Add it to your project

Select a component or infrastructure card and open **Requirement coverage → Map requirements**. Use **Copy template** to start with that card’s exact ID. Save the edited JSON in `.everspec/requirements.json` under your project root. The viewer never writes this file. Run your usual map build and reload. The **Coverage** button appears when the project has a manifest.

```json
{
  "version": 1,
  "requirements": [
    {
      "id": "DR-3",
      "title": "Keep both edits until the writer chooses a version.",
      "targets": ["n:editor", "n:storage"],
      "checks": [{ "name": "Two writers", "result": "not-run" }]
    }
  ]
}
```

Choose your own stable ID and observable acceptance criterion. Replace the target IDs with values from **Set up → Map IDs**. Use an empty array for work still awaiting assignment. A single requirement can apply to many cards and a card can have many requirements. If a card moves or disappears, check the mapping. Unknown IDs stay visible.

When the work exists, add the following fields to the entry, replacing the initial `checks` list. Use actual people or specialist names and include the harness if useful. The values here illustrate a review with an open finding.

```json
{
  "implementation": {
    "by": "editor-builder · Codex",
    "files": ["src/editor.js", "tests/conflicts.test.js"]
  },
  "review": {
    "by": "regression-reviewer · Claude Code",
    "outcome": "changes-requested",
    "note": "The second save replaces the first draft without asking."
  },
  "checks": [
    {
      "name": "Two writers",
      "result": "failed",
      "evidence": "docs/conflicts.md"
    }
  ]
}
```

### Review a record

1. Review the actual implementation and reproduce each check. Record `reviewed` or `changes-requested` and a short finding. For checks use `passed`, `failed` or `not-run`. Point each completed check at a local evidence file. Include all relevant test, configuration and implementation files in `implementation.files` so changes to them invalidate the record.
2. Rebuild. Open **Record details**. Confirm the right requirements, owners, files, reviewer and results were captured before copying **Current digest** into the requirement’s `digest` field. Rebuild once more.
3. After a change, review the affected work and repeat the relevant checks before refreshing the digest. A saved digest can also preserve a failure. Saving one never clears a failed check or reviewer objection.

| Status | What to inspect |
| --- | --- |
| Failed or Changes requested | Read the finding and evidence. A stale failure retains both warnings. |
| Unmapped or Missing files | Fix missing card IDs, invalid paths or unreadable files. |
| Stale | The recorded inputs have changed since review. |
| Planned or Needs review | Supply implementation files and a reviewer. Matching builder and reviewer names need a second review. |
| Needs evidence | At least one check is missing, unrun or lacks a supporting file. |
| Unconfirmed | Complete records are available for inspection. No digest has been saved. |
| Recorded | The listed checks report passes, the review is complete, evidence files exist and the saved digest matches. |

**Recorded** describes what the project reports. An imported claim cannot establish the agent's identity or prove a test ran. Undeclared files, dependencies and requirements are outside the count. A repository edit can change a claim and its digest together. Check the separate **Independent tests** section and use your normal release process to judge the change.

## File limits and privacy

- Use version 1 with at most 500 entries in a 256 KiB JSON file. IDs are unique, up to 64 characters, using letters A–Z, digits, underscores, dots and hyphens. Start with a letter, digit or underscore. Use unique check names per requirement. Each list within an entry accepts up to 50 values.
- Use nonempty, project-relative files with forward slashes. Directory links, traversal, absolute paths, empty files and files over 16 MiB cannot supply evidence. The reader has a 128 MiB total read budget. Text fingerprints normalize CRLF to LF.
- The local map includes names, notes, titles, paths, results and fingerprints. Add `<!-- everspec:local -->` only to a Markdown report under `docs/` that is safe to preview. Reports up to 128 KiB may appear as plain text within the 1 MiB preview budget. Leave the marker out to display only the path.
- Shared HTML exports and artifacts omit the coverage report. The normal scanner can still include independently mapped files and their descriptions. Review the exported copy before sharing. The example’s `sample: true` flag labels simulated data.

See the [walkthrough manifest](../examples/ai-dlc/.everspec/requirements.json) for the complete example.
