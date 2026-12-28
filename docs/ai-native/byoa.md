# Bring your own agent

A build engineer should be able to use the team's existing specialist. A QA lead should be able to challenge the same proposal using their own reviewer, even when they use a different provider. Someone without an agent should finish the current workflow without setting one up.

## Available today

In a [launcher project](../project-console.md#plan-a-release), open a feature and choose **Build handoff** or **QA handoff**. The preview includes the product vision, release name, type and goal (when set), feature scope, stories, criteria and mapped paths. For a whole release, choose **Build** from **Overview**, select the release and choose **Review build**. Review the text for sensitive context before copying it.

The [Build handoff](../using-the-map.md#use-your-own-agent) prepares a request locally for Codex, Claude Code or GitHub Copilot CLI. The user selects a task, reviews the text and takes it to the named agent. Choosing an agent prepares the handoff locally. For feature handoffs, **Track in Agents** records a queued assignment with a fingerprint of the preview. Copy or save the instructions separately. Use [Agents](../project-console.md#agent-command-center) for manual updates, or [connect an adapter](../project-console.md#connect-a-harness) to claim the assignment, report progress and acknowledge requests. A report alone cannot establish who operated the harness or whether the feature passed its checks. The existing offline starter remains the default. A manually selected agent never changes the server engine.

![QA handoff for GitHub Copilot CLI with two example requirements](byoa.png)

[Requirement coverage](../requirements.md) links each criterion to the relevant cards, recorded participants, reviewer findings and supporting files. Start a handoff from a specific requirement to share only its ID and text as project context. The local viewer flags missing records and changed inputs. The project supplies the results.

### Try a real disagreement

1. In **Build**, enter “DR-3 Only the writer can choose which draft to restore” and “DR-4 Allow manual recovery if comparison times out.” Ask the team's build specialist for a patch.
2. In a fresh QA session, send the same criteria and explicitly attach the proposed diff. Leave out the builder's reasoning and verdict. A reviewer can challenge the approach without first seeing how the author defended it.
3. Suppose the patch automatically keeps the latest draft when comparison times out. A successful reload test would miss the unauthorized choice. Ask QA which stored bytes changed and which user action authorized the change.
4. Record the mismatch against DR-3. Require a regression case with two conflicting drafts and a timeout. A proposed test remains pending until independently executed on the candidate revision.

This is an illustrative failure scenario. The starter does not contain a functioning draft recovery agent.

## Design decisions

| Choice | What improves | What can go wrong | Product response |
| --- | --- | --- | --- |
| Assign a specialist per task | Teams retain their domain checks and can mix providers. | Setup fatigue, accidental use of the wrong agent. | Keep setup out of onboarding. Show the task first, remember selections in the tab and flag the same builder and reviewer. |
| Carry the same requirements into QA | Reviewers work against the intended behavior and can catch missing cases. | A diff can expose private data or influence the reviewer. | Exclude the diff by default. Show the actual request, require a new opt-in after switching destinations and exclude raw conversations. |
| Let agents use team skills | Consistent test plans and documentation practices. | Missing skills, different versions or hidden hooks can change results. | List required names. Ask the external agent to report a blocker. Direct runs would require a verified dependency check. |
| Use two providers | Different methods may uncover different failures. | Double the data boundary, added latency and cost. The reviewers might still use the same model. | Make the second review explicit. Offer a small, relevant context selection and show each provider separately. Don't infer independence from the brand. |
| Accept agent feedback | Reviewers can suggest cases beyond the happy path. | A plausible summary may be mistaken for a test pass. | Preserve a distinction between a suggestion, an observed test result and a release decision. Copying a request changes none of them. |

## Native integration proposal

The remaining sections describe future work. Keep the handoff available even if a CLI is unavailable, organization policy blocks a feature or a capability cannot be confirmed.

| Harness | Native selection and limitations | Acceptance condition for direct runs |
| --- | --- | --- |
| Codex | [Custom agents](https://developers.openai.com/codex/subagents/) are delegated specialists. An [exec profile](https://developers.openai.com/codex/cli/reference/) layers configuration. Selecting a profile alone cannot establish which specialist ran. | Confirm the requested agent in a supported delegation event and correlate its completed result to the parent request. If that evidence is unavailable, offer a manual handoff. |
| Claude Code | [Session agents](https://code.claude.com/docs/en/sub-agents) can be selected with [`--agent`](https://code.claude.com/docs/en/cli-reference). A plugin can supply a scoped name. A custom prompt can replace the main prompt, and agent hooks can run. | Check the effective definition, hooks, permissions and available tools before launch. Verify that the response still matches the task contract. Test missing names and duplicates. |
| GitHub Copilot CLI | The [CLI reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference) documents `--agent`, name and ID precedence, tool restrictions and JSON event output. A personal definition can shadow a project definition. | Resolve the expected source and ID. Test noninteractive operation, event parsing, cancellation and permissions. Validate the final object independently of the stream format. Treat hosted Copilot execution as a separate integration. |

### Keep assignments portable and permissions local

A future team configuration could request a role such as `qa.regression`, a result format and a list of required capabilities. A private local mapping would bind that role to a harness, agent ID, definition source and reviewed version. Include only role requirements in shared project files. Keep executable paths, arguments, credentials, trust decisions and private agent names out of them.

1. **Resolve only an enabled harness.** Check the installed version and resolve the requested identity without running project hooks. If resolution would execute untrusted code, stay in handoff mode. Never probe other harnesses or silently substitute an agent.
2. **Show a preflight summary.** Include the specialist and source, exact spec and diff, data destination, requested tools, access limits, estimated cost if available and timeout. Changing a provider, definition, plugin, context or permissions invalidates the previous confirmation.
3. **Enforce limits outside the prompt.** Default to a fresh read-only proposal session. Restrict local paths, child processes, network destinations, external tools and credentials. Deny unreviewed hooks and nested delegation. Allow a designated Codex child only when the same limits apply. A tool list or structured output alone cannot enforce these boundaries. Use a separate disposable environment for future test execution.
4. **Review the result.** Validate bounded output for the chosen task. Builders return a diff, decisions, checks and blockers. QA returns requirement IDs, findings, reproduction steps and gaps. Tie both to the reviewed spec, base revision and patch digest. Report stale, malformed, cancelled or incomplete work explicitly. Preserve a user's existing patch after a failed review.
5. **Verify independently.** The verifier owns check results. Keep model claims out of pass counts. A requirement conflict stays open until resolved by a person and rechecked. No assignment grants permission to apply, merge, deploy or change policy.

### Skills and plugins

Start with the agent the team already maintains. No new Everspec plugin is needed for a handoff. An optional shared skill can teach the QA method, such as how to map a negative test to a requirement and distinguish missing evidence from failure. Keep the core instructions in `SKILL.md` and test them on each target. Each client has its own discovery and invocation rules. See [Codex skills](https://developers.openai.com/codex/skills/), [Claude Code skills](https://code.claude.com/docs/en/skills) and [Copilot skills](https://docs.github.com/en/copilot/concepts/customizations/agent-skills).

Use a plugin when distribution, a connector or a native agent definition warrants one. Treat each bundle as a separate dependency. Review its source, version, tools, hooks, data destinations and organization policy. Check effective access after installation. Never auto-install from a repository or an agent response. Missing required capabilities block an integrated run. Optional ones may be omitted with a visible explanation. See [Claude Code plugin components](https://code.claude.com/docs/en/plugins/overview) and [Copilot plugin formats](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/plugins-creating).

## What to build next

1. **Extend [independent verification](../verification.md).** The local Node runner binds test results to build files and requirement IDs. Add commit and candidate diff identity, then support additional test adapters.
2. **Compare findings before judging quality.** Group disagreements by requirement and show the relevant diff and evidence side by side. Let a person convert a confirmed issue into a regression case. Never use majority vote to clear a failure.
3. **Rehearse a specialist change.** Replay a fixed set of anonymized examples after an agent, model, skill or plugin update. Include a known defect, a correct patch, a missing dependency and an embedded instruction to overwrite a draft. Compare missed defects, false alarms, review time and cost before promoting the change.
4. **Suggest reviewers from impact.** If a diff touches a data store or a recovery path, explain why the relevant specialist may help. Let the user decline. Cap cost, context and retries and prevent agent-to-agent loops.

Pilot with one build team, one QA team and a group using the default flow. Compare time to first useful proposal, time spent transferring context, seeded defects found, false alarms and extra cost per confirmed issue. Check that default users take no extra steps. Any silent substitution, unauthorized disclosure or unsupported pass is a release blocker.
