# Documentation as code

Open **Docs** (the book icon) on the local map. Select a component or resource to read its guides and see what needs attention. **Propose update** prepares a request you can edit and hand to a coding agent. It sends nothing automatically.

Try the [training project](../examples/ai-dlc/.everspec/documentation.json) with `npm start` and **Explore demo**. Under **Decisions**, compare the accepted writer-control rule with the proposed retry strategy. Under **Runbooks**, Operations still needs a recovery drill. The incident explains what led to the next regression case.

## Enroll an application

Start with the six guides and policy in an offline **Build** patch or point a policy at existing Markdown. Commit `.everspec/documentation.json` in the application root. Generated `everspec/` output stays local.

```json
{
  "version": 1,
  "units": [{
    "id": "n:save",
    "label": "Save draft",
    "sources": ["src/save", "tests/save.test.js"],
    "docs": {
      "overview": "docs/save/overview.md",
      "technical": "docs/save/technical.md",
      "architecture": "docs/save/architecture.md",
      "playbook": "docs/save/playbook.md",
      "runbook": "docs/save/runbook.md",
      "verification": "docs/save/verification.md",
      "ADR-001": "docs/decisions/ADR-001.md"
    }
  }]
}
```

Each unit declares one review scope. Use `n:` followed by a node ID or the resource’s full `i:` ID from `everspec/graph.json`. Add `covers` with an array of other IDs that share the same review. Each ID has one owner. Check the IDs when renaming components or moving infrastructure. Unmatched map items appear outside the declared scope.

Use explicit project-relative paths with forward slashes. Source directories include new files and subdirectories, even ignored files. Keep generated output, secrets, dependency trees and the policy itself outside these paths. Use separate units to keep small changes local. Different units may reference the same shared guide.

## Write only what the next person needs

| Guide | Question to answer |
| --- | --- |
| Overview | What can a user do, and what are the limits? |
| Technical | What inputs, outputs, dependencies and failure modes should a maintainer expect? |
| Architecture | Where does data go, and which boundaries matter? |
| Playbook | How was it developed? How do I reproduce, test and extend it? |
| Runbook | Who responds? Include `## Diagnose`, `## Recover` and `## Verify` with symptoms, safe actions, rollback, stop conditions and expected results. |
| Verification | What ran, in which environment, what happened and what remains unproven? |

Each required document needs substantive text. Standalone TODO, TBD and FIXME lines block release. To omit an inapplicable guide, remove its path and add a reason in `exceptions`, for example `"exceptions": {"runbook": "The host service owns recovery for this library."}`. Overview and verification always apply.

Include `<!-- everspec:local -->` in a guide to show its text on the local map. Without the marker, the map shows metadata and the path. Keep sensitive details out of all metadata and previews. [Review privacy and export limits](privacy-and-security.md#what-runs-where).

### Record decisions and incidents

Add keys such as `ADR-001` for architecture, `EDR-001` for implementation or `INC-001` for an incident. Each points to its own Markdown file. Capture only choices that a future engineer would need to understand.

- Use the [ADR](decisions/ADR-001.md) and [EDR](decisions/EDR-001.md) examples. Start with `Status: Proposed` and sections `## Context`, `## Decision`, `## Alternatives` and `## Consequences`. Record `Status: Accepted` after review. Preserve older decisions with `Status: Superseded by ADR-002` and include the successor in the same unit.
- Use [the incident example](../examples/ai-dlc/docs/INC-001.md). Include `## Observation`, `## Recovery` and `## Regression`. Identify the owner, update the runbook and link the new regression case and its outcome.

## Review a change

Run the check with the path to the installed builder and your application root. This example assumes Everspec is the current directory.

```sh
node skills/everspec/scripts/build.mjs /path/to/app --docs-check --json
```

1. Inspect `errors`, affected units and their rows. **Missing** covers unsafe, incomplete or absent inputs. **Proposed** needs a decision or assessment. **Stale** means inputs changed. **Unverified** means recovery evidence is missing or outdated.
2. Review the diff. Update affected guidance and explain why any unchanged instructions still apply. Run the applicable tests. For an operational unit, rehearse recovery in a safe environment and record observed results in the verification guide.
3. Rerun the check after edits. Add the following fields to that unit, replacing the illustrative values with the reported digests and the actual assessment. Omit `drill` only for an explicitly excepted runbook.

```json
{
  "review": {
    "digest": "<unit.digest>",
    "assessment": "Reviewed the retry contract and updated the recovery procedure."
  },
  "drill": {
    "digest": "<unit.drillDigest>",
    "environment": "disposable test store",
    "result": "passed",
    "evidence": "docs/save/verification.md"
  }
}
```

4. Run the check again and rebuild the map. **Current** means the structural checks and recorded attestations match the declared inputs. A reviewer still needs to examine accuracy, historical reasoning, exclusions and the evidence. The verifier never executes runbook instructions, authenticates a reviewer or certifies deployment.

The review digest covers scope, source contents, guide paths, guide contents and exception reasons. The drill digest covers the unit ID, sources, runbook and verification guide. A changed source requires a new recovery exercise for operational units. A corrected overview alone only requires a new assessment.

## Require the check in CI

Run `node /path/to/build.mjs . --docs-check --all-files` as a required check in a Git project. Exit 0 indicates passing documentation checks. Exit 1 blocks the job. The additional `--all-files` flag rejects unowned paths from Git’s tracked and non-ignored untracked file list. Without this flag the check covers declared units only. Use `--json` for machine-readable diagnostics without preview bodies.

Require normal tests and human review alongside the check. Protect policy, CI and verifier changes in your repository settings. Map generation remains available with incomplete documentation. A normal map build, including `--check` for map validation, does not enforce release readiness.

The reader rejects symbolic links, blank or oversized inputs, unsafe paths and unsupported document keys. Limit a policy to 256 KiB and 500 units. Per unit, use up to 100 sources and 100 Markdown files under `docs/`. Each guide can be up to 128 KiB, each source file 16 MiB, with 128 MiB of aggregate reads, 20,000 tree visits and depth 32. Local previews have a combined limit of 1,048,576 characters.

## Maintaining Everspec

The [repository policy](../.everspec/documentation.json) separates shipped code from delivery files. Consult the [contract](engineering/contract.md), [architecture](engineering/architecture.md), [playbook](engineering/playbook.md), [runbook](engineering/runbook.md) and [evidence](engineering/verification.md). After changing packaged files, regenerate `CHECKSUMS.txt` before finalizing assessments.

```sh
node --test tests/documentation.test.mjs
node tools/checksums.mjs
node skills/everspec/scripts/build.mjs . --docs-check --all-files
```

The [push and pull request workflow](../.github/workflows/test.yml) checks the repository policy. The deliberately incomplete training project is an example input to that review. Its own separate release check should remain blocked.
