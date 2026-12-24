# Feed verified lessons back into skills

Open **Coverage → Skills** to review proposed changes to a team's `SKILL.md` files. **Recommend** is the default. Everspec can suggest an addition after a [confirmed fix](follow-up.md). Recording a decision, verifying a build, opening the viewer and approving a proposal all leave the skill untouched. Only the separate `apply` command can install a signed addition.

Each proposal includes the exact addition, the file fingerprints before and after, the requirement and check, the decision and its rationale, the failed run and two independent passing runs. Choose **Save proposal and evidence** for a private JSON copy. **View follow-up** opens the source case.

![The draft storage proposal awaiting owner approval, with the proposed edit, supporting evidence and first-pass baseline](ai-native/skill-updates.png)

*This example used a disposable skill and a test fixture. One of two distinct inputs passed before application. The repeated confirmation was excluded. Both later inputs passed after application. This illustrates how counting works. It does not establish that a skill caused a change in agent performance.*

## Register a skill and its owner

Use a trusted copy of Everspec and the same local output directory across commands. These examples use `app` for the mapped project, `qa` for the independent test plan and registry, and `specialists` for team skills. All three are siblings. Substitute your usual map options, such as `--workflow --arch app/architecture.json`, when verifying a workflow.

1. The owner generates a signing key in a private directory outside the checkout. The command refuses to overwrite a file and prints the public key. On a shared machine, restrict access to the private file using the operating system. Don't put it in a prompt, the viewer, the map or version control.

```sh
node skills/everspec/scripts/skill-updates.mjs keygen --key /private/owner.pem
```

2. Put the returned `publicKey` value into `qa/skills.json`. Protect the external registry with the same controls as the test plan. It decides which key represents the owner and which file can change. Validate the key with the owner. Paths resolve relative to the registry. Use explicit paths to regular UTF-8 files named `SKILL.md`. Links and files over 1 MiB are refused.

```json
{
  "version": 1,
  "project": "../app",
  "mode": "Recommend",
  "skills": [
    {
      "name": "draft-storage",
      "owner": "Editor QA lead",
      "publicKey": "PASTE_THE_PUBLIC_KEY_HERE",
      "file": "../specialists/draft-storage/SKILL.md",
      "checks": [
        { "id": "DR-3", "check": "Save conflicting edits from two tabs" }
      ]
    }
  ]
}
```

3. Match requirement IDs and check names exactly. Omit `mode` for Recommend or select `Observe` to collect usage without generating new proposals or permitting approval and application. There is no automatic application mode. Register only skills you intend to review. Everspec does not scan personal harness directories.

4. [Connect local harness events](skill-attribution.md) once to detect usage in one-shot and watch verification. Use the same external registry and test plan. If harness events are unavailable, the [independent verifier](verification.md) also accepts an explicit one-shot declaration with a stable agent identity.

```sh
node skills/everspec/scripts/verify.mjs app --plan qa/plan.json --registry qa/skills.json --used-skills draft-storage --skill-agent codex/editor
```

The fallback attests that the agent used the files as they currently exist. Run it before changing any skills. Separate multiple names with commas. For automatic attribution omit both declaration flags. The verifier checks fingerprints for changes during the run. Neither a declaration nor a harness event can establish whether a model followed an instruction.

## Review and apply a change

Once a case reaches **Improved**, the verifier proposes its prevention step for each matching skill. The proposed edit appends a Markdown section. It omits private decision metadata from the skill. Review the prevention text itself for secrets, unsafe instructions and relevance. A blocked check, restored runner, unexplained pass or existing identical instruction creates no new recommendation.

To pick up existing cases, refresh a changed registry, or inspect the full records without running tests, use the following command. Add `--json` for the complete report. Rebuild or verify the map after a command to refresh the viewer. Use **Coverage → Skills → Version details and owner commands** to copy commands with the correct proposal ID.

```sh
node skills/everspec/scripts/skill-updates.mjs sync app --registry qa/skills.json
```

The owner checks the target, previous version, proposed addition and evidence, then signs one decision. Replace `PROPOSAL_ID` with the full 64-character ID. Use `reject` instead of `approve` to decline and record why.

```sh
node skills/everspec/scripts/skill-updates.mjs approve app --registry qa/skills.json --proposal PROPOSAL_ID --key /private/owner.pem --reason "Both versions must survive a conflicting save."
```

Approval authorizes the exact change. A team member can then run the following command without the private key. It verifies the signed review against the trusted registry and reconstructs the proposal from the current skill and failure history. A changed owner, version, test, missing proof or recurrence blocks application. If several proposals touch one skill, sync and review the remaining edits against the new version.

```sh
node skills/everspec/scripts/skill-updates.mjs apply app --registry qa/skills.json --proposal PROPOSAL_ID
```

Inspect the resulting diff. Reload the skill in the harness before the next task. Revert an applied addition with a fresh owner signature. Rollback requires the exact applied bytes and restores the prior version. If later edits exist, reconcile them with the owner in source control.

```sh
node skills/everspec/scripts/skill-updates.mjs rollback app --registry qa/skills.json --proposal PROPOSAL_ID --key /private/owner.pem --reason "A regression returned during the follow-up period."
```

## Measure later work

Repeat attributed verification after each new build. The **First-pass results by agent** section shows counts, percentages, the difference in percentage points and the underlying run IDs. The comparison uses the same check, title, test fingerprint, plan, input paths, test count, runtime and platform. Only the first eligible outcome on each distinct set of tested input bytes is counted. A repeat of a known build cannot increase the score. A new file fingerprint can represent a minor edit, so inspect the compared builds before drawing conclusions.

- The baseline uses the original skill version. The later period starts after application and stops at rollback. Unattributed runs, checks with incomplete results and other skill versions are excluded. Automatic evidence applies only to checks whose approved files changed during the observed turn.
- The same agent needs at least two distinct eligible builds per version to show a difference. With less data Everspec reports **More evidence needed**. If attribution started late, there may never be a usable baseline for this proposal.
- **Review recurrence** flags a reopened case. Investigate it even when the average pass rate is higher. A comparison describes observed outcomes and cannot separate the skill from changes in task difficulty, agent behavior or implementation.

## Local records

Keep `everspec/.cache/skill-updates` with the verification, decision and build-event folders. Use one writer per output directory. The local snapshot includes owner names, public keys, skill fingerprints, decision notes and usage labels. The private key, registry path and complete skill body stay outside the map. Shared exports and artifacts omit these records. Never share the local map or its JSON downloads without reviewing them.

The local cache can be edited or deleted. Owner signatures bind decisions to proposals. They do not make execution receipts tamper-proof. Back up the cache and skill files, protect the registry and keep an independent version history. On a write error, compare the file digest and review record before retrying. The reader accepts up to 500 proposals per map.
