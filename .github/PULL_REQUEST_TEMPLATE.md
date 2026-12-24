## What this changes

<!-- What does this do, and why? Link the issue if there is one. -->

## How I tested it

<!-- Which kind of project did you try it on? (languages, frameworks, one repo or several) -->

## Documentation impact

<!-- Name affected units, changed guides and operational evidence. Explain why any guidance stays valid.
Link significant ADRs, EDRs and incident regressions. Flag policy or scope changes for independent review. -->

## Checklist

- [ ] No new dependencies
- [ ] Anything the map shows people is in plain language
- [ ] No secret values stored or printed
- [ ] No details of a real private project in code, comments, docs or screenshots
- [ ] `npm test` passes
- [ ] `node skills/everspec/scripts/build.mjs . --docs-check --all-files` passes and the assessment matches this change
- [ ] `claude plugin validate .` passes
- [ ] `CHANGELOG.md` updated, if people will notice the change
