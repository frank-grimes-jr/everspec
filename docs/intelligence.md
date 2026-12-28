# Everspec Intelligence

Open **Intelligence** to see what the team could reuse or improve. A **skill** gives someone a repeatable procedure. An **agent brief** gives an independent reviewer a job, limits and a result to return. Start with either one.

![A failed check for conflicting edits, the proposed two-tab procedure and the assignments that led to it.](ai-native/intelligence.png)

[How the Observer works](observer.md) explains the evidence rules, their limits and a five-session example.

## Ask your harness for a second opinion

Select **Ask Intelligence Agent** to compare up to four features. You preview the evidence and choose which tool receives it. Follow the [review walkthrough](intelligence-agent.md) to record a finding in the Agent Command Center.

## Try the first recommendation

1. Describe the outcome of a new feature. **Starter ideas** offers a skill and an agent brief immediately. Until you link criteria, each draft asks the team to agree on an observable check and a counterexample.
2. Run **Validate** or track a feature assignment in **Agents**. A failed check, failed assignment or request for review brings suggestions into **For review**. Two different sessions on the same scope also qualify. The dot on **Intelligence** signals new work to review.
3. Select a card. Follow its assignment and check links, compare the proposed trial to the actual failure and inspect any suggested reuse. A team can adopt just one of the proposals. **Snooze 7 days** and **Dismiss** move suggestions to **Set aside**. Use **Return to review** to reverse a decision.
4. Choose **Review skill**, **Review agent brief** or **Review reuse plan**. Confirm the destination and full file contents before choosing **Approve draft**. Review the file again if the target or proposed contents change. Approval unlocks export locally.
5. After trying the change in your product, select **Approved** and **Mark adopted**. **Impact** compares failed and finished assignments for the same scope. New work must have started after adoption. Counts depend on the current window and available reports. Verify actual use and inspect the feature outcome before drawing conclusions.

## Bring it into the product

The simplest integration is one Markdown file in the repository that owns the feature. The application needs no Everspec dependency, service or credentials.

| Recommendation | Product change | How to use it |
| --- | --- | --- |
| Skill | `.agents/skills/<name>/SKILL.md` | Ask a harness that supports this location to use the skill. Otherwise attach the file to the next task. |
| Agent | `docs/agents/<name>.md` | Give the brief and candidate diff to a fresh read-only review session. Request evidence and findings. The brief installs no process and grants no permissions. |
| Reuse | `docs/workflows/<name>.md` | Confirm the existing skill or reviewer is available and appropriate. Record when to use it. Skip the file if the workflow already covers it. |

For example, suppose a player can redeem a treasure map twice. The product team can use the inventory checklist to capture the starting balance, redeem the map, retry the same request and compare inventory. Give a separate reviewer the diff and two synthetic results, one with a duplicate reward and one without. Ask which violates the rule and why. If this catches the defect, reference the checklist from the product's normal review instructions for reward changes. The team still owns the code fix and regression test.

### Apply a file or patch

Use **Get product files**. Save **Download file** at the displayed path, or download the patch outside the checkout. From the root of a clean product branch, run the following with the actual patch path.

```sh
git apply --check ../proposal.patch
git apply ../proposal.patch
```

Stop if the first check fails or the path already exists. Inspect the new file, run the repository's trusted checks and rehearse the trial with synthetic data. Review the change like any other contribution. To undo it, revert the adoption commit and remove any references you added. Returning a card to review affects only the local decision.

### Ask a harness for a draft PR

[Link the product repository](project-console.md#inspect-a-commit) before approval. In **Get product files**, choose **Prepare PR handoff**, verify the owner, repository, path and text, then **Copy request**. Paste it into an authorized harness in the product checkout.

The request asks the harness to check the remote, existing capabilities, branch and permissions, add one reviewed file on a new branch, run trusted checks and show the diff. Confirm the push separately. Opening a draft PR requires permission to push a branch and create a pull request. If either is missing, use the patch and proposed PR text. Everspec never sends the request, writes to GitHub or merges a PR.

## How the Observer decides

The Observer checks for changes every 15 seconds while the viewer is visible and no editor is open. **Refresh** requests a fresh analysis. There is no background agent or model call. The Observer only sees work recorded in this project.

- Each assignment contributes its latest state once. Separate sessions are counted by harness and session reference. Only explicit feature links join activity to a release. Matching task titles can group unlinked work in the project-wide view.
- Local results come from the last saved validation run inside the selected window and must match the current criterion digest. Current independent verification is shown separately. Stale results are excluded. A completion report never verifies a check.
- **Early** marks limited evidence. Two sessions or an independent failure give **Moderate** evidence. Five sessions with at least two failed or review assignments give **High** evidence. These are rules of thumb. A built feature with an unknown, missed or disputed outcome also gets a direct prompt to review the measure.
- A registered skill linked to a criterion or a reviewer identified by role name with a completion and no recorded issue in scope can be suggested for reuse. Check fit, independence and access yourself. The Observer does not scan remote repositories for installed capabilities.
- Drafts include up to twelve linked acceptance targets, prioritizing failures. For a feature without criteria, the draft can include its intended outcome. Drafts exclude agent instructions, session references and report details. Review labels and criteria for private information or unsafe instructions before sharing.

## Controls and retention

**Observer settings** lets you pause observation, choose one release, toggle assignment or check inputs, choose a 7, 30 or 90 day activity window and clear review decisions. Defaults include all releases, both sources and 30 days of activity. The Observer tab shows recent activity and decisions.

Only explicit settings and decisions write to `.everspec/intelligence.json`. The launcher keeps up to 1,000 decisions for 90 days by default. Expired entries are ignored and pruned on the next save. Clearing decisions removes baselines and approvals without touching the original [agent history](project-console.md#agent-command-center) or previously exported files. Demo decisions stay in memory.
