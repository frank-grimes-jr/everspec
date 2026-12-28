# Project console

Run `npm start` from the Everspec checkout. A project opens on **Overview**. The guided demo still starts on its architecture tour. Use **Product** to return from Architecture. Standalone maps and shared HTML omit the local product console.

## Plan a release

1. Describe your vision and first MVP. The full original text stays in `spec.md`. The map starts with up to 500 characters of prose. Bullets become criteria. Choose **unassigned criteria** to group existing behaviors into a feature, or **Add feature** to start fresh.
2. Define the feature, audience, intended outcome and smallest useful scope. Everspec uses your answers to draft a story and a criterion locally. Replace the draft with observable checks, one per line. Link any existing criteria, review the planned architecture, and add a success measure, dependencies and repository paths as needed.
3. Use **Add MVP** and choose an existing feature in **Add feature** to include it in a later release. Name, audience and outcome are shared. Each release owns its scope, stories, priority, paths, dependencies, implementation status and outcome assessment.
4. Choose a feature to inspect its criteria in **Coverage**, jump to a component, prepare a build or QA handoff, or **Update progress**. The component inspector links back to affected features. A GitHub diff shows matching features for mapped files and directories. Matches are based on paths. A repository link does not infer feature ownership.
5. **Build** from a feature reviews just that scope. From the overview, choose an MVP or the original spec. Starter patches and manual handoffs still require review. Saving a feature never starts a build.

## Read progress

Each feature shows three independent signals. The team sets implementation progress. **Validate** runs the project checks, and the map groups results by linked criterion. Choose **View product map** during a run to see the boxes change. A failed check takes precedence over a passing one. Untested stories and incomplete runs cannot count as fully validated.

Record a measure and an observation before marking an outcome met or missed. A green feature requires **Built**, **Passed** and **Met**. Blue means work is underway, gray means planned, amber calls for review and red flags a blocker, failure or missed outcome. MVP progress counts completed feature scopes in that release.

The launcher stores the product and stories beside the criteria in the optional `product` field of `.everspec/requirements.json`. The file limit is 256 KiB and 500 criteria. Saving checks the current revision to prevent a stale tab overwriting newer changes. Removing a criterion from a story keeps it available for other stories. Existing projects retain their requirements. No sample features are added to them.

## Inspect a commit

Choose **GitHub**. Paste a GitHub.com repository URL or enter `owner/repository`, then select **Link repository**. Select a commit to review each file's additions and deletions. **Refresh** retrieves the latest 20 commits on the default branch. **Disconnect** removes the saved link. The demo keeps its link only in memory.

Public repositories work without a token. For private repositories, supply `EVERSPEC_GITHUB_TOKEN` to the launcher process through your environment or secret manager. Use a fine-grained token limited to the repositories you intend to open with read-only Contents access. Restart the launcher after changing the environment. Keep tokens out of URLs, projects and form fields.

The viewer sends read requests to api.github.com on link, history and diff actions. It never clones a repository, runs a commit or pushes changes. A preview may omit binary files, long patches, additional pages or suspected secrets. Treat commit data as private. Open the commit on GitHub to review the original patch.

## Validate a running app

Start your app locally with disposable test data. Choose **Validate** and enter its HTTP origin, such as `http://localhost:3000`. For each requirement, select one of the following checks.

| Check | Example | Passing condition |
| --- | --- | --- |
| Browser journey | Visit `/books`, fill **Book title** with **The Odyssey**, click **Save**, expect **Book saved** | The exact text becomes visible. The field and button are optional. |
| HTTP response | GET `/health`, expect `"ready":true` | A 2xx response contains the exact substring in its raw body. |
| Manual review | Confirm that a human can resolve a conflict | Remains amber until an automated check is configured and run. |

HTTP checks and the demo work with the base checkout. Browser journeys use Playwright Core and a local Chromium, Chrome or Edge installation. Install the optional adapter once in the Everspec checkout with a recent Node LTS release.

```sh
npm install --no-save --package-lock=false --ignore-scripts playwright-core@1.62.1
```

Choose **Save and validate**. The console runs one check per requirement in sequence and streams the results. Green means the assertion passed. Red means the test found a mismatch or failing response. Amber means the check needs human attention, including missing configuration, redirects, interrupted runs or an unavailable browser. **Stop** cancels pending work. Closing the dialog leaves the run active in that tab. Reopen **Validate** to see the results or edit checks.

Each browser journey uses a fresh context with no saved login. Use unique accessible labels and button names. Choose paths beginning with a single slash, without query parameters or fragments. Keep dependencies on the same origin. The runner restricts browser requests, but it does not provide a network sandbox. Test only trusted apps. A click can submit real data or trigger downstream services.

The launcher saves the repository name, test plan and latest completed validation summary in the project's `.everspec/console.json` as plain text. Never use secrets or customer data. The map restores results for matching requirement digests. The timestamp identifies a previous run against a local app. It does not establish the state of a GitHub commit, update independent [verification receipts](verification.md) or authorize release.

## Try the demo

Choose **Explore demo**, then **Validate** and start the checks. A temporary local HTTP fixture exercises the sample editor's storage functions. Restoring the first edit succeeds, a second write overwrites the first, and manual recovery is left for review. These checks exercise the adapter. Use Browser journey to test the UI of a running application.

![Validation cards for the three demo requirements show the successful read, lost edit and manual review.](ai-native/validation.png)
