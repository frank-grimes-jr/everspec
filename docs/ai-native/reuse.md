# Reuse library · Save the useful part

[Delivery plan](plan.md) · [Specification](spec.md) · [Try the preview](preview.html)

A harness just built a draft recovery agent. The workflow belongs to this application. Its check for unauthorized tool attempts could help every agent project. Everspec should identify that smaller unit, explain its value, and offer it for review while the evidence is fresh.

## The builder's experience

1. **Before building**, search the approved local catalog by contract, language, dependencies, permissions and purpose. If an existing version fits, show the matching tests, compatibility and proposed integration diff. Include the selected reference in the box's next prompt. The builder can ignore the suggestion.
2. **After a generation**, collect candidates from the changed symbols, tests and accepted diff. The harness can also offer a helper it created in its own scratch area before cleanup. It must explicitly submit a bounded source bundle and test cases. Never scan a user's home directory, unrelated workspaces or private session history. Manual nomination works without a harness.
3. **After checks**, show a quiet **Review reuse** action on the relevant box and in the Library. Group related functions, fixtures and interfaces. Explain what transfers, a concrete second use, what was removed, how the extracted unit was tested and the ongoing support cost. A weak suggestion stays out of the main workflow.
4. **Review the smallest useful unit.** Compare original and proposed standalone files side by side. Separate configuration from logic. Show dependencies, licenses, version, maintainer, required permissions, tests and blockers. Offer **Save**, **Revise extraction**, **Keep local** and **Dismiss**. A dismissal suppresses the same suggestion until its content materially changes.
5. **Save to the independent library** only after explicit approval of the exact bundle. The original application stays intact. Replacing its code with a library dependency is a separate reviewed change. A saved asset never makes the originating box green.

## What belongs in the library

| Kind | Form | Example and next use |
| --- | --- | --- |
| Component or utility | Versioned module with typed or documented contract and tests | Validation or transformation logic shared by two services |
| Scaffold | Parameterized starter with safe defaults, sample inputs and a smoke test | Bounded retry wrapper for transient, idempotent reads in a document reader or a catalog |
| Harness helper | Narrow operation with input/output schema, fixtures and declared capabilities | Inspect tool attempts in two different agent evaluation suites, including denied attempts |
| Other portable assets | Tested adapters, fixtures, policy-free infrastructure modules or evaluation utilities | A schema validator that runs with synthetic data in a clean project |
| Keep local | Product decisions, proprietary content, environment bindings, one-off glue or obvious standard-library replacements | Writer permissions, draft prompts, account IDs and the full recovery workflow |

Scaffold use produces a reviewed copy with recorded origin. A reusable module may be pinned as a dependency if the target project supports it. A harness helper lives in the tooling catalog. Loading it as a tool requires a separate capability review for that harness and project. Do not turn helper code into standing instructions or executable startup behavior.

## How to recommend

First check for an existing compatible catalog item. Prefer reuse, then a new version of an existing contract, then a new entry. Exact content matches collapse. A similarity match alone never merges assets. The harness can propose a rationale. Deterministic checks enforce the eligibility boundaries.

**Hard stops** include embedded secrets or private fixtures, unclear redistribution rights, prohibited source paths, unresolved product dependencies, undeclared capabilities, missing contract or tests, failed standalone verification, and a changed source since review. Redaction alone does not establish safe reuse. A failed parent can still yield an independently passing helper if the failure is understood and unrelated to that helper.

Use this provisional rubric to rank eligible items. Each score links to its evidence. Calibrate it against reviewer decisions before increasing automation.

| Dimension | 0 | 1 | 2 |
| --- | --- | --- | --- |
| Demand | No distinct use | Credible second use with a named consumer | Observed in two independent contexts |
| Independence | Product-specific dependencies | Small explicit adapter needed | Standalone contract and portable dependencies |
| Proof | No passing isolated check | Clean fixture passes | Two distinct contexts plus a negative control pass |
| Value | Trivial or cheaper to rewrite | A plausible saving with an owner | Repeated effort or a demonstrated class of mistakes avoided |

Recommend **Save** at 7–8 with no zero and no hard stop. At 5–6, show concrete improvements on request. Otherwise keep it local. A score cannot grant permission, replace review or waive a failed check.

| Pilot decision | Score | Evidence required |
| --- | --- | --- |
| Extract the read retry scaffold | 1 + 2 + 2 + 2 = 7 | Two synthetic reader fixtures, bounded retries and immediate failure on a non-retryable error |
| Save the trace helper | 2 + 2 + 2 + 2 = 8 | Two independent sample agent traces, a denied forbidden action and a malformed event. A real project must demonstrate repeat demand. |
| Keep the recovery agent local | Ineligible | Depends on writer identity, draft contracts and a product-specific authority boundary |

## Storage and lifecycle

Use a private, owner-selected library root **outside every mapped checkout and the Everspec installation**. A standalone directory is sufficient. A dedicated local Git repository is optional. No required registry, automatic remote, shared uploads or implicit Git operations. Reject a root inside an application, symlink escapes and overlapping source and destination paths. Keep generation candidates transient until accepted.

```text
<library>/
  catalog.json
  assets/<kind>/<slug>/<version>/
    manifest.json
    README.md
    files/
    tests/
    examples/
  private/provenance/
```

- **Manifest.** Stable asset ID, kind, immutable version, content digest, inputs, outputs, typed parameters and defaults, runtime, dependencies and their versions, permissions, maintainer, rights, test IDs, compatibility and deprecation status. Keep source-project identity, exact revision, source range, extraction rationale and review receipts in restricted provenance. Exports omit private provenance, source prompts, workspace paths and transcripts.
- **Write.** Verify in a clean temporary directory with no ambient credentials and no network by default. Run positive and adversarial fixtures. Render scaffolds twice with distinct safe parameter sets. Validate filenames and reject path traversal, unexpected hooks and undeclared dependencies. Lock the catalog, write a staged version, verify its digest, atomically publish it and update the rebuildable index. Retry idempotently. An interruption must leave the prior version usable.
- **Consume.** Inspect files and review a proposed diff first. Record only the selected asset ID, version, digest, nonsecret parameter choices and destination paths in the project's optional `.everspec/library.lock.json`. Never rely on an unpinned latest version, a link to the original application or a global helper implicitly present on the machine. Generated code runs through the receiving project's normal QA and applicable AI evaluations.
- **Maintain.** Show which projects consumed which versions through the local index. New versions produce upgrade suggestions. Preview modifications, preserve local edits and allow reverting to the prior pinned version. Retire or quarantine unsafe versions, notify affected users locally and invalidate dependent evidence. Never silently rewrite consumers. Reject access to private cross-project material unless approved for the selected workspace.

## Acceptance and pilot measures

- A generic helper produced entirely outside application code is discoverable through explicit harness submission. The application diff and the harness's registered tools are identical before and after save.
- Two unrelated consumers can use a saved asset without its source project. Both pass relevant tests. Invalid parameters, hidden imports, private content, unknown licensing, unsafe tool permissions and failed checks prevent saving.
- Repeated generation of identical code recommends the existing version. Dismissed candidates stay quiet. A competing save, unavailable disk or interrupted write cannot corrupt a prior entry.
- Measure proposed, accepted, dismissed and actually reused entries separately. Compare integration and maintenance effort with rebuilding the same functionality. Track escaped defects, duplicate suggestions and unintended permission requests. Review low-value suggestions with the library owner before adjusting thresholds.

The [design preview](preview.html) offers two small, original examples with real source and tests. Its catalog uses browser storage when available, with a session fallback and a manual JSON download. The recommendation scores and review history are illustrative. Production storage, extraction, harness registration and cross-project installation are future work.
