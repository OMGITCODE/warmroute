# Deploy the CodeStorm edition

## Deploy from GitHub

Use the [CodeStorm console](https://serverpod.dev/to/codestorm-console) to create or select the WarmRoute project with PostgreSQL enabled. Check the trial terms before launching. The Cloud login can differ from the account that owns this GitHub repository.

1. In the Serverpod account settings, open **Security** and create a short-lived personal access token. Copy it directly to the [GitHub Actions repository secret form](https://github.com/OMGITCODE/warmroute/settings/secrets/actions/new) under the name `SERVERPOD_CLOUD_TOKEN`. Keep the token out of chat, code and workflow inputs.
2. Open [Deploy WarmRoute to Serverpod Cloud](https://github.com/OMGITCODE/warmroute/actions/workflows/deploy.yml). Select **Run workflow**, choose `main` and enter the existing project ID without a URL or domain. Normal pushes only run tests.
3. When deploying to the WarmRoute project the last step checks a single fictional shift on the public URL. The workflow builds the site, checks the saved migrations and uses the [Serverpod Cloud action](https://docs.serverpod.dev/cloud/guides/deploy-from-ci-with-github-actions) to upload the server. Check the rollout in the Cloud console and complete the public checks below. Revoke a one-use token after verification.

## Local setup

Use a current stable Dart SDK, Node 22 with npm, Git and Serverpod CLI 4.2.0. The server-only project uses embedded PostgreSQL locally. Docker, AWS credentials and an AI key are unnecessary for this path.

The script pins the Dart postgres driver to 3.8.0. [Version 3.9.0](https://pub.dev/packages/postgres/changelog#390) changes the type of decoded arrays. Serverpod 4.2.0 checks for non-nullable string and Boolean lists when it reads indexes. Keep the pin until a newer combination passes the startup and migration checks.

Open the [CodeStorm console](http://serverpod.dev/to/codestorm-console) from the event listing and sign in with the same account you will use in the CLI. Keep the project database enabled. Check the trial and any charges before accepting a plan.

## Verify the local build

From the repository root, run the following.

```sh
dart pub global activate serverpod_cli 4.2.0
serverpod --version
node serverpod/prepare.mjs --start
```

If the CLI is missing on Windows, add the Dart pub-cache bin directory to PATH in the current PowerShell session.

```powershell
$env:Path += ";$env:LOCALAPPDATA\Pub\Cache\bin"
```

Use [localhost port 8082](http://localhost:8082/) for the browser. In a second terminal, run the HTTP and browser checks from the repository root.

```sh
node serverpod/smoke.mjs
node frontend/scripts/dispatch.mjs
```

The browser check needs Chrome. On Windows set `$env:CHROME_PATH` to the installed Chrome executable. The server test creates its own demo room. For the full local race, use `$env:CLAIMS='100'` in PowerShell before the smoke command. Only run load checks against your own local instance.

## Launch

Stop the local server. Run the first launch once, following the [official launch flow](https://docs.serverpod.dev/cloud/getting-started/launch).

```sh
node serverpod/prepare.mjs --launch
```

Choose the project created through the event link, or create it in the same event account if prompted. Keep PostgreSQL enabled. The CLI handles sign-in, local linking and deployment. No custom API passwords are needed for the demo. Do not commit the generated password file.

After linking, inspect the deployment manifest when troubleshooting assets and use the deploy command for future releases.

```sh
node serverpod/prepare.mjs --inspect
node serverpod/prepare.mjs --deploy
```

These commands rebuild and test first. The CLI runs inside `serverpod/runtime/warmroute/warmroute_server`. New workspaces reuse the checked-in history in `serverpod/migrations`. Existing workspaces keep their local migrations. Before switching an existing database over to CI, compare its history to the checked-in registry. For a schema change, start from the current checked-in history, run the local preparation script, review the new migration and commit the updated migrations and `serverpod/dispatch-schema.txt` from the generated workspace. Keep passwords and project links local.

The build stages the compiled Vite site in `web/warmroute`, which the web server serves with a fallback to the React entry. The generated template ignores `web/app`. The preparation script explicitly includes the WarmRoute site through `.scloudignore`. Check for `web/warmroute/index.html`, the asset chunks, icons and migrations in the file list. Never upload local passwords, the embedded database, recordings or raw project folders as static files.

## Public acceptance check

1. Open the default web address printed by the CLI in a private window, then open the same bare URL in another browser. Each should start its own shift.
2. Use **Invite a phone** to join the first shift on a second device. Change the forecast, record a donation and check that the other screen updates after the server commits. Test a fresh link with the QR code on a different network.
3. Run the two-volunteer race. Pick up the winning bundle, deliver it once and refresh. The log and the five delivered blankets must persist. Try a new shift and count three of five instead. Verify three received and 34 still needed.
4. Open the shift map and the advanced simulator. Confirm the simulator's practice banner and the return link. Check text mode on a small phone and disable map tiles once to confirm the dispatch controls still work.
5. Submit only the clean web address from the event deployment. It ordinarily looks like `https://<project-id>.serverpod.space/`. Strip the room fragment and any query parameters. Leave out API, Insights, repository, console and simulator links.

[Event rules](https://unstop.com/hackathons/codestorm-igdtuw-delhi-1854921) • [Cloud deployment reference](https://docs.serverpod.dev/cloud/concepts/deployments) • [File packaging](https://docs.serverpod.dev/cloud/guides/ship-non-dart-files)
