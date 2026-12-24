# Automatic skill attribution

Connect local harness events once. After that, the [verifier](verification.md) can identify the registered skills observed during a completed turn and attach their versions to the tested build. Open **Coverage → Skills → Skill registry** or a requirement's **Run evidence** to inspect the result.

Everspec never starts an agent or installs hooks. Only attach callbacks from a trusted installation. A hook runs with your local permissions and receives sensitive input. Check your team's policy before enabling one.

## One-time setup

![Coverage showing a full-file read, the observed draft-storage version and the harness setup control in a disposable rehearsal](ai-native/skill-attribution.png)

1. Prepare an [external skills registry](skill-updates.md) and an [external test plan](verification.md) for the same mapped project. Store them outside the project in a private directory writable by the harness. Use one registry per checkout. The example calls the mapped directory `app` and the trusted directory `qa`.
2. For skills that a harness reports by name, add an optional `invocations` object to that skill's entry in the registry. Each name must identify exactly one deployed file. For example, add the following field alongside `file` and `checks`.

```json
"invocations": { "claude-code": "team:draft-storage", "copilot": "draft-storage" }
```

Only map names with a known installation. If another plugin shadows a name or the harness has cached an earlier version, refresh the installation or remove that mapping. A mapped invocation identifies a skill by name. Its version comes from the stable registered file and may differ from a cached copy.

3. Generate the settings for each harness you use. Run from the Everspec checkout, adjusting paths as needed. The same command template is available under **Skill registry → Set up a harness**.

```sh
node skills/everspec/scripts/skill-events.mjs config app --harness codex --registry qa/skills.json --plan qa/plan.json
node skills/everspec/scripts/skill-events.mjs config app --harness claude-code --registry qa/skills.json --plan qa/plan.json
node skills/everspec/scripts/skill-events.mjs config app --harness copilot --registry qa/skills.json --plan qa/plan.json
```

Optionally supply `--profile editor` when setting up a dedicated harness profile. The identity in reports will be `codex/editor`, `claude-code/editor` or `copilot/editor`. Otherwise the profile is `default`. A profile is a configured label. Everspec does not infer the specific specialist from prompt text.

4. Inspect the generated JSON and merge its entries into the appropriate local configuration. Preserve existing settings. The commands contain absolute paths specific to this machine. Keep them out of shared configuration. Restart the harness, review its hook permissions and start the session in the exact mapped project root.

| Harness | Configuration | What the adapter recognizes |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/hooks/) | Trusted project's `.codex/hooks.json` or user hooks | A full matching read via a supported skill reader or simple `cat` or `Get-Content` command. Failed commands, partial reads and commands merely mentioning the path do not count. |
| [Claude Code](https://code.claude.com/docs/en/hooks) | Project `.claude/settings.local.json` | Successful `Skill` events with a matching path or mapped name, full `Read` results, and mapped slash-command expansions containing the skill body. |
| [GitHub Copilot CLI](https://docs.github.com/en/copilot/reference/hooks-reference) | A private JSON file in the user hooks directory, normally `~/.copilot/hooks/` | Successful `skill` or full `view` tool results. Some versions inject a skill without a tool event. Use the optional event window below for that case. |

### Optional native injection events

For direct injections, add `--session-root PATH` when generating Codex or Copilot configuration. Supply the exact local sessions directory. Typical locations are `~/.codex/sessions` and `~/.copilot/session-state`. Expand the home path for your shell. This is optional access to sensitive data, disabled by default.

At prompt submission Everspec saves a byte offset and file identity. At turn end it reads at most 8 MiB appended to that one existing file. It never lists sessions. Codex uses the hook's session-bound transcript path and a [structured skill fragment](https://github.com/openai/codex/blob/main/codex-rs/ext/skills/src/fragments.rs) with matching path and contents. Copilot uses the current session's `events.jsonl` and [`skill.invoked` events](https://docs.github.com/en/copilot/how-tos/copilot-sdk/features/streaming-events). The format and timing of local session files can vary by version. If unavailable, rotated, malformed, outside the selected directory or written after the stop hook, the adapter can miss the event. No previous transcript content is imported.

## Verify as usual

Run the verifier with the same plan and registry. Supply your normal map options. For workflows include `--workflow --arch app/architecture.json`. A one-shot run needs no skill or agent declarations.

```sh
node skills/everspec/scripts/verify.mjs app --plan qa/plan.json --registry qa/skills.json --watch
```

The watcher gives an active turn up to 30 seconds to finish before checking changed inputs. A completed observation can trigger a fresh verification. Verification still works if no hooks are enabled. A one-shot run without `--watch` should start after the turn ends.

- **Observed** links a turn to matching project, plan, tests, registry and build fingerprints. An automatic attribution can count toward a skill comparison only for checks whose approved inputs changed during that turn.
- **Skill injection** or **Skill expansion** indicates matching injected content. **Skill invocation** indicates a matching tool or event. **Full file read** establishes file access. **Mapped invocation** relies on the one-time name mapping. None of these signals proves the agent followed the instructions.
- **Already linked** points to the original receipt. A confirmation rerun adds no new skill credit. The comparison still counts only distinct tested inputs by agent and skill version.
- **No matched skills**, **No changed build inputs**, **Overlapping turns**, **Snapshot mismatch** and **Expired** do not receive automatic credit. The next prompt clears the previous pending turn. Verify before starting another turn. Work compiled after turn completion, concurrent work, silent provider activity and read-only QA on an unchanged build may remain unattributed.
- An explicit one-shot `--used-skills` and `--skill-agent` declaration remains a fallback. The verifier keeps it separate from automatic attribution. It never combines both lists.

## Privacy and recovery

Each callback accepts at most 4 MiB on standard input. The adapter stores bounded local state next to the trusted registry in `skills.json.everspec-events`. It keeps fingerprints, timestamps, temporary hashed identifiers, detected skill names and evidence categories. Raw prompts, commands, responses, conversations and skill bodies are excluded. Keep that file private and out of version control. The local map stores claim IDs under `.cache/skill-events` and per-run evidence in `.cache/verification`. Treat the registry, local state and verification receipts as trusted local records. They are not signed provider telemetry.

Only the latest completed turn is available for attribution. Active turns and observations expire after six hours. To disconnect, remove the generated entries and restart the harness. If a crashed callback left a lock, stop concurrent callbacks, inspect the registry directory and clear only the stale `.everspec-events.lock` file. Preserve the verification receipts. If the event state is corrupt, archive it and start a new turn. Removing active state discards any pending attribution. Owner approval, application and rollback remain separate [skill update commands](skill-updates.md).
