# Guardian E2E Tests suites

The `/e2e-tests` folder comprises the Guardian Cypress test automation framework and automated UI and API tests runnable on the local machine or via Docker.

## Quickstart

You need Node.js 24, Docker, `kind`, `kubectl` and Chromium (or Chrome, with `CYPRESS_BROWSER=chrome`), the browser the suite runs on. From a fresh clone:

```bash
cd e2e-tests
npm ci                       # the test dependencies
npm run guardian:build       # installs the Guardian workspace and builds the packages the stack runs
npm run solo:up              # the network, once
npm run guardian:up          # MongoDB, NATS, Valkey and Kubo containers, then every Guardian service
npm run guardian:status      # checks the network, the infra and every service, one line each
npm run guardian:test:smoke  # only the tests tagged smoke
```

`guardian:status` prints `OK` or `FAIL` for the Solo network, each infra container and each service (process running, connected to NATS, gateway answering), with the log of every service, and exits non-zero when a check fails. `guardian:test` and `guardian:test:smoke` run the same checks first and stop when one fails. `guardian:services:up` stops with the log of a service that exits at startup, and refuses to start while something already listens on the gateway port `3002`.

The services run the built `dist/` folders: after changing the Guardian sources, run `npm run guardian:build` again and restart them with `npm run guardian:services:down` and `npm run guardian:services:up`.

**NOTE: Behind a TLS-intercepting proxy (for example Zscaler) image pulls inside the kind node fail with `x509: certificate signed by unknown authority`**. Set `SOLO_EXTRA_CA_CERT` to the PEM bundle of the proxy CA and `solo:up` installs it in the node before Solo creates any pod:

```bash
SOLO_EXTRA_CA_CERT=/path/to/proxy-ca.pem npm run solo:up
```

```bash
# Other commands
npm run guardian:test        # the whole suite
npm run guardian:test -- cypress/e2e/api-tests/001_demo/getRandomKey.cy.js   # a single spec
npm run guardian:test -- 'cypress/e2e/api-tests/010_tokens/*.cy.js' cypress/e2e/api-tests/001_demo/getRandomKey.cy.js   # several specs or globs
npm run guardian:down        # stops the services and removes the containers
npm run guardian:stop-policies                      # stops the policy processes, keeping the services and the database
STOP_POLICIES_BETWEEN_SUITES=1 npm run guardian:test   # the same, between suites and at the end
```

Every published or dry-run policy runs in its own process (about 280 MB), which stays up until the services stop: a full run leaves about 55 of them, 13 GB. `guardian:stop-policies` sends each one the `DELETE_POLICY` event, so it exits cleanly and is not respawned (a process killed by a signal is respawned by policy-service after 10 s). It removes nothing from the database. A suite is a spec folder (`api-tests/003_ipfs`, `ui-tests/specs/02_policies`, `policy-tests/cdm`); suites do not depend on each other and publish what they need, so a suite does not need the processes of the ones before it. With `STOP_POLICIES_BETWEEN_SUITES=1`, `guardian:test`, `guardian:test:smoke` and `test:everything` stop them before each new suite starts (Cypress `before:spec`) and once Cypress ends, whatever its result, keeping the Cypress exit status. When you run Cypress yourself (`entrypoint.sh`, `npx cypress run`), set `STOP_POLICIES_NATS` to the NATS `host:port` and `GUARDIAN_LOG_DIR` to the folder of the `policy-service-*.log` files, as the e2e workflow does; the scripts set both.

The two halves can run in different places, for example when the tests are driven from a dev container that has no docker:

```bash
npm run guardian:infra:up        # on the host: MongoDB, NATS, Valkey and Kubo containers
npm run guardian:build           # in the dev container: installs and builds Guardian for the container's platform
npm run guardian:services:up     # in the dev container: every Guardian service, gateway on http://127.0.0.1:3002
npm run guardian:services:down   # restart the services without touching the infra or the database
npm run guardian:infra:down      # on the host: removes the containers
```

`INFRA_HOST` is where the services reach the infra and the Hedera network: `127.0.0.1` by default, `host.docker.internal` when `/.dockerenv` exists. Export it to override the detection. The dev container has its own network namespace, so point Cypress at `http://127.0.0.1:3002` there (`--expose apiServer=http://127.0.0.1:3002`).

## Running every test

`npm run test:everything` runs, one group after the other, everything the repository tests outside the service unit tests of `component-tests.yml`: the linter on the specs, the tests of the helper scripts, the frontend unit specs and the whole Cypress suite. A group that fails does not stop the others; the summary at the end lists each one and the exit code is non-zero when any failed. Name the groups to run only those:

```bash
npm run test:everything                       # lint, scripts, frontend, cypress
npm run test:everything -- lint scripts       # only the linter and the helper-script tests
```

It expects the [Quickstart](#quickstart) to be done and does not touch the stack: the `cypress` group runs against the services already running, so after changing the Guardian sources rebuild and restart them first, as the Quickstart says. When the `cypress` group runs, it first checks the stack with `npm run guardian:status` and stops before any group if a check fails. Then it prepares, once, what the Quickstart does not: `npm ci` in `frontend` and `npx playwright install chromium`, when the `frontend` group runs. If that fails, the `frontend` group is reported as failed and the others still run.

| Group | What it runs |
|---|---|
| `lint` | `npx eslint cypress` |
| `scripts` | `npm run test:scripts` and `.github/scripts/report-test-summary.test.mjs` |
| `frontend` | `npx ng test --watch=false` in `frontend` (Vitest, headless Chromium) |
| `cypress` | `npm run guardian:test` |

In the dev container, prefix the command with `NODE_OPTIONS=--use-system-ca` when you run the `frontend` group: the Playwright download goes through the container's TLS proxy, whose certificate is only in the system store.

## Running tests manually

Unless specified otherwise, the tests are idempotent and can be run multiple times without side effects, and in any order. The only requirement is preparing the environment with a few accounts using the `preparing` tag, and ensuring the accounts have enough balance for the operations performed during the tests (especially the StandardRegistry):

```bash
TAG=preparing ./run-test-by-tag.sh                                # portApi from cypress.expose.json
CYPRESS_portApi=3000/api/v1 CYPRESS_grepTags=preparing ./entrypoint.sh   # overriding it
```

A `CYPRESS_<key>` variable only reaches `cy.env()`, so `npx cypress run` and `run-test-by-tag.sh` ignore an exported `CYPRESS_portApi`; `entrypoint.sh` turns the public ones into `--expose`.

See [Running Tests with Tags](#running-tests-with-tags) below for more details.

### Idempotency is per API folder, not per spec file

For the API suites, the unit that must be idempotent and order-independent is the folder (`api-tests/<NNN_area>/`): run on its own after `000_accounts_creating`, twice in a row, or before or after any other folder, it must pass. The spec files inside a folder may depend on each other and on what earlier specs of the same folder created, in this run or in a previous run of the folder (`013_contracts/004` needs `001`–`003`; `025_policy_labels/08` posts to a label that `00` created and `06` published).

So a single spec file that fails on its own, or reads data left by a previous run of its folder, is not a defect by itself: run the whole folder before judging it. A folder that needs data from another folder is a defect (see [`pending-issues/`](pending-issues/)).

## Linting the tests

Run the linter on the specs and helpers (the folders Cypress generates, such as `cypress/reports` and `cypress/test_results`, are excluded in `eslint.config.mjs`) and fix what it reports before committing:

```bash
npx eslint cypress
```

The linter reports no finding, and CI keeps it that way. Rules worth knowing:

- `cypress/unsafe-to-chain-command`: a command that changes the subject (`click`, `clear`, `type`, `blur`, `invoke`) must not be followed by another chained command; re-query instead (`cy.get(selector).clear(); cy.get(selector).type(value);`).
- `cypress/no-assigning-return-values`: a Cypress command returns a chainable, not a value; use `.then()` or an alias (`.as()` and `cy.get('@name')`).
- `cypress/no-unnecessary-waiting`: wait for the condition, never for a fixed time. Take budgets from `support/CustomHelpers/timeouts.js` (`TIMEOUTS.ui`, `TIMEOUTS.backend`, `TIMEOUTS.longOperation`), poll backend state with `pollUntil` (`support/checkingMethods.js`), wait for a policy block with `waitForBlockAvailable`, and for UI state use a retrying `cy.get(..., { timeout }).should(...)`. Polling loops pause `POLL_INTERVAL` between two reads; the only fixed pause left is the 1 s in `waitForTaskComplete`, silenced with a reason.
- `no-restricted-properties`: `Cypress.env()` was removed in Cypress 16; read public values with `Cypress.expose()` and secrets with `cy.env()`.
- `max-len` (360): build a long document as an object and `JSON.stringify` it (as `support/CustomHelpers/systemSchemas.js` does), or split the string.

To check that a change adds no finding, compare with the findings of the last commit. Extract it with `git archive HEAD e2e-tests/cypress/e2e e2e-tests/cypress/support e2e-tests/eslint.config.mjs e2e-tests/package.json | tar -x -C <dir>`, symlink `node_modules` into it and run `npx eslint cypress` there. ESLint pads its columns to the longest message of each file, so squeeze repeated spaces before diffing the two outputs.

## Fake registry

`scripts/registry-stub.mjs` is a dependency-free fake of the Verra registry lookup API (`verra-api-requirements.md`), for the specs of external connections and data sources. Cypress starts it in `setupNodeEvents` and stops it after the run; `scripts/local-guardian.sh services-up` starts it for local development (it is listed in `status` and stopped by `services-down`, log in `.local/logs/registry-stub-1.log`). When something already listens on its port, Cypress uses that instance. Run it alone with `node scripts/registry-stub.mjs [port]` (`REGISTRY_STUB_KEY`, `REGISTRY_STUB_HOST` override the key and the bind address, 127.0.0.1 by default).

The port and the expected key are `registryStubPort` (4310) and `registryStubKey` (`stub-key`) in `cypress.expose.json`. A request needs the header `x-api-key: <key>`, otherwise it gets `401`.

| Request | Serves |
|---|---|
| `GET /projects` | 263 VM0047 VCS projects (some of them joint `VCS + CCB`) and about 60 of other methodologies. Parameters: `program` (`VCS` also matches `VCS + CCB`), `methodology` (matches `methodologies[].code`), `status`, `search`, `page`, `pageSize` |
| `GET /projects/{projectId}` | One project, or `404` |
| `GET /proponents` | 120 organizations (`hubId`, `organizationName`, `contactName`, `country`). Parameters: `search`, `page`, `pageSize` |
| `GET /vvbs` | 25 VVBs (`hubId`, `organizationName`, `status` `Active` or `Suspended`, `programs`, `sectoralScopes`). Parameters: `search`, `status`, `page`, `pageSize` |

Lists come as `{ items, page, pageSize, total }`; `pageSize` defaults to 50 and is capped at 100; `search` is a case-insensitive partial match on the ID and the name. The data is generated from a fixed seed, so it is the same on every start. Errors are JSON, `{ "error": { "status", "message" } }`.

Error modes, for the tests of the error states:

| Request | Effect |
|---|---|
| `POST /__admin/mode` with `{"mode":"429"}` | Every data request gets `429` with `Retry-After: 2` |
| `POST /__admin/mode` with `{"mode":"500"}` | Every data request gets `500` |
| `POST /__admin/mode` with `{"mode":"ok"}`, or `POST /__admin/reset` | Back to normal (`reset` also forgets the last request) |
| `GET /__admin/mode` | The current mode |
| `?__mode=429` or `?__mode=500` on a data request | That one request fails, the mode is unchanged |
| `GET /__admin/last-request` | `{ "lastRequest": { method, path, query, headers } }` of the last data request, also a rejected one, for assertions on what Guardian sent; `null` when none |

The admin endpoints need no key. A spec that switches the mode puts it back in an `after` hook.

## Documentation screenshots

The screenshots of the GitBook documentation (`docs/.gitbook/assets/ui-<id>.png`) are captured by Cypress specs and inserted into the pages by a script, so that they can be refreshed when the UI changes.

```bash
CYPRESS_baseUrl=http://127.0.0.1:4200 npm run docs:screenshots
```

It runs the specs in `cypress/e2e/docs-screenshots/**/*.docs.js` with `cypress.docs.config.js` (the normal runs never pick them up), then `scripts/docs-screenshots.mjs`. It needs the services and the frontend up, with `CYPRESS_baseUrl` pointing at it (see "Preparing the app for UI tests"), and the users of `000_accounts_creating`. A full run leaves a policy process for every copy of the demo policy: run `npm run guardian:stop-policies` afterwards. Run a whole folder at a time: `trashAssetsBeforeRuns` empties the screenshots folder at every run, and the script copies what the run produced. To capture a single folder, set `DOCS_SPEC` to its name: `DOCS_SPEC=05_policy_viewer npm run docs:screenshots`.

- **Look.** Chromium (Electron ignores the scale factor) with a 1600 × 1100 window at 2×, the Light theme and the default branding. A capture is either one framed element (`target`) or the whole viewport (`fullPage`, for the context of a top bar or a menu). `captureDoc(id, options)` in `cypress/support/docsScreenshots.js` freezes motion, focus and hover, waits for fonts, loading indicators and OpenLayers maps, places the active bar of tab lists again on the settled layout, and draws the orange numbered callout of a task step (`highlight`, `step`). `useDocsLook` also gives the maps a plain tile and serves the fonts from the repository (below), so a capture does not depend on the network. Its options are described in the comment above the function.
- **Demo policy.** The specs run on a copy of the `Docs 3.8 demo` policy (`cypress/fixtures/docs/docs-demo.policy`), imported by `setUpDocsDemoPolicy` in `cypress/support/docsDemoPolicy.js` with a random suffix, and deleted by `tearDownDocsDemoPolicy`. `node scripts/docs-demo-policy.mjs` rebuilds the fixture on a local stack; commit the new file when the demo has to change. After a failed run, `node scripts/docs-demo-cleanup.mjs "Docs 3.8 demo"` deletes the copies the run left. The Schema Rules page lists published policies only, so its spec publishes its copy; a published policy cannot be deleted, and each run of that spec leaves one behind.
- **Volatile values.** Anything that differs between runs (dates, ids, DIDs, accounts, the random suffix of the policy name) is replaced before the capture with `replaceText` (`hideCopySuffix` and `documentDetailsMasks` cover the common ones). Mask a text before opening a menu that hangs under it: the menu is placed once, and a masked text that changes the width of the page moves its anchor.
- **Adding a screenshot.** Write the capture in a spec, then add an entry to `cypress/e2e/docs-screenshots/manifest.json`: `id` (lowercase words joined by hyphens, the name of the capture), `page` (path under `docs/`), `after` (a sentence of the page, which must appear once; the figure goes after its paragraph or list item), `alt`, and optionally `caption` and `replaces` (the old images to remove from the page). Edit the manifest as text: it is not reformatted.
- **Checking.** Run the folder twice: the second `scripts/docs-screenshots.mjs` must report `Images written: none`. Open the PNGs and check the content, that no volatile value is visible and that no spinner is. A focus ring that appears on a different field from run to run is volatile too: move the focus to something neutral (for example click the title of the dialog) before the capture. `node scripts/docs-screenshots.mjs` is idempotent, lists the images that no page uses any more (delete them with `git rm` if nothing else needs them) and the manifest entries a run did not capture. Run `npx eslint cypress` and `node --test scripts/*.test.mjs` before committing.
- **Fonts.** The app loads Inter, Poppins, Roboto and Material Icons from Google Fonts, and a stalled answer fails the capture. `useDocsLook` serves them from `cypress/fixtures/docs/fonts/` (`cypress/tasks/docsFonts.js`, task `docsFonts`; the files are named after the hash of their URL). Every run asks the network only for the stylesheets named in `frontend/src/index.html`; when one differs from the cached copy it replaces it, and the font files it names (their URLs are versioned) are downloaded and kept: commit what changes in that folder. Offline, the cached copy is used. A run with nothing cached, or with a new font file to download, needs the network from Node; behind a TLS proxy (the dev container) run it with `NODE_OPTIONS=--use-system-ca`, or it stops saying so. A request for a font that `index.html` does not list fails the capture: add its stylesheet there, or serve it another way.
- **Not captured yet.** The pages that still show the pre-3.8 UI, the smaller gaps and the final check are in [`pending-issues/documentation-screenshots-still-to-capture.md`](pending-issues/documentation-screenshots-still-to-capture.md).

## Guardian E2E via Docker

### Prerequisites

- Docker Desktop (or Docker Engine + Compose)
- Guardian backend reachable from Docker (default: API gateway at `host.docker.internal:3002`)

### Quick Start (Most Common Commands)

Use the sections below for API/UI Docker and local runs.

### Run API tests (Docker)

All API tests:

```bash
cd e2e-tests
docker compose run --rm --build cypress-api
```

Sanity example (multi-tag):

```bash
cd e2e-tests
CYPRESS_grepTags="preparing policies" CYPRESS_grepFilterSpecs=true docker compose run --rm --build cypress-api
```

Smoke example:

```bash
cd e2e-tests
CYPRESS_grepTags="smoke" CYPRESS_grepFilterSpecs=true docker compose run --rm --build cypress-api
```

### Run UI tests (Docker)

All UI tests:

```bash
cd e2e-tests
docker compose run --rm --build cypress-ui
```

UI smoke (small suite by tags):

```bash
cd e2e-tests
CYPRESS_grepTags="ui smoke" CYPRESS_grepFilterSpecs=true docker compose run --rm --build cypress-ui
```

### Reports

After any Docker run:

```bash
cd e2e-tests
open cypress/reports/html/index.html
```

Linux/WSL alternative:

```bash
cd e2e-tests
xdg-open cypress/reports/html/index.html
```

### Useful overrides

- **API origin** (Docker Desktop): `CYPRESS_apiServer=http://host.docker.internal:3002/api/v1`
- **UI → API gateway** (for the `ui` container): `UI_GATEWAY_HOST` / `UI_GATEWAY_PORT`

Example:

```bash
cd e2e-tests
UI_GATEWAY_HOST=host.docker.internal UI_GATEWAY_PORT=3002 docker compose run --rm --build cypress-ui
```

## Guardian E2E native

### Description

- [Software Requirements](#software-requirements)
- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
- [Running Tests with Tags](#running-tests-with-tags)
- [Docker Setup](#docker-setup)
- [CI/CD Integration](#cicd-integration)
- [Test Reports](#test-reports)
- [Troubleshooting](#troubleshooting)

### Software Requirements

- Node.js 24 and above
- Chromium or Chrome
- Docker and Docker Compose (for Docker-based test execution)
- Follow steps from the [README](https://github.com/hashgraph/guardian/blob/main/README.md) to install and deploy the Guardian application.

### Installation

#### Manual Setup

From the `/e2e-tests` folder, install Cypress and the other test dependencies from the lockfile:

```bash
npm ci
```

### Configuration

#### Environment Variables

Cypress 16 splits the settings in two. Public values (user names, ports, the Hedera network, pinned message ids, the grep options) live in `cypress.expose.json`; a run overrides them with `--expose key=value,...`, and specs read them with `Cypress.expose('<key>')`. Secrets (the password, the operator key, API keys) live in `cypress.env.json` or in `CYPRESS_<key>` variables, and specs read them with `cy.env(['<key>'])`. `Cypress.env()` no longer exists, and ESLint rejects it. If you built the Guardian in Docker, set `portApi` in `cypress.expose.json`. The configuration supports the following variables:

- `portApi` - API port (default: `4200/api/v1`)
- `baseUrl` - Base URL for the application (default: `http://localhost:4200`)
- `operatorId` - Hedera operator ID (public, empty by default – must be supplied)
- `operatorKey` - Hedera operator key (secret, empty by default – must be supplied)
- `ipfsStorageApiKey` (secret) - IPFS storage API key (empty by default; only needed for a non-local `IPFS_PROVIDER`)
- `mongoUrl` - MongoDB of the Guardian stack (default: `mongodb://localhost:27017`, then `mongodb://host.docker.internal:27017`). Only the disaster-recovery spec uses it: it removes the original registry from `guardian_db` and `auth_db` before restoring it, as on a new, empty instance
- `MGSAdmin` - MGS tenant name (secret)
- `MGSIndexerAPIToken` - MGS Indexer API token (secret)

### Usage

#### Interactive Dashboard

To run a specific test from the UI, you can open the Cypress dashboard:

```bash
npx cypress open
```

#### Local Command Line Execution

The project pins Cypress 16 (`package.json`) and runs on Chromium (`--browser chromium`; Chrome works too). `--expose` takes `key=value` pairs separated by commas, so separate several tags with spaces, not commas (see [--expose and commas](#--expose-and-commas) below). Variables set with `CYPRESS_<key>` or `--env` only reach `cy.env()`, so pass public values with `--expose`.

##### Run all API tests (most basic)

```bash
npx cypress run --browser chrome --expose "grepTags=api-all,grepFilterSpecs=true"
```

##### Run with specific tags (sanity testing with user preparation)

```bash
npx cypress run --browser chrome --headed --expose "grepTags=preparing policies,grepFilterSpecs=true"
```

##### Run single test file

```bash
npx cypress run --spec "path/to/file.cy.js"
```

##### Run all UI tests

```bash
npx cypress run --expose "grepTags=ui,grepFilterSpecs=true"
```

##### Preparing the app for UI tests

UI tests drive the real frontend, so the app must be running where `CYPRESS_baseUrl` points. Build the production frontend once, then serve it from `e2e-tests`:

```bash
(cd ../frontend && npx ng build --configuration production)
UI_GATEWAY_ORIGIN=http://host.docker.internal:3002/ node scripts/serve-frontend.mjs
```

- `scripts/serve-frontend.mjs` serves `frontend/dist/guardian/browser` on `127.0.0.1:4200` and proxies `/api/v1` and the WebSocket to the gateway with `frontend/proxy.hostdocker.js`. Build again after changing the frontend sources.
- Do not use `ng serve` for the UI specs: its dev server adds an inline source map of about 75 MB to `main.js`, and Cypress 16 cannot pass a response that large back to Chrome (the run stops without a word on the first `cy.visit`). The static build is 17 MB.
- `UI_GATEWAY_ORIGIN` is where the proxy sends `/api/v1` and the WebSocket. `proxy.hostdocker.js` defaults to `host.docker.internal:3002`, the common case of running the suite in a container (or a VM) that reaches the host's Guardian stack; from the dev container with the services in it, use `http://127.0.0.1:3002/`.
- Pass `CYPRESS_baseUrl=http://127.0.0.1:4200` to the Cypress run (the `entrypoint.sh` examples above do this).
- The `[proxy]` lines the logger in `proxy.hostdocker.js` prints with `UI_PROXY_LOG=true` are the only request-level trace of a UI run. See [Diagnosing a hung request](#diagnosing-a-hung-request-ui-runs).

##### UI suite patterns (idempotent re-runs)

`ui`-tagged specs drive the real frontend in a persistent browser profile, and the backend state they create (users, tools, policies, tokens) survives the run. Suites 00–02 are idempotent — every spec passes on repeated runs against the same workspace; suite 03 uses the same per-run naming isolation; 04 and later are not converted yet. The patterns they share, worth knowing before extending a UI suite, live in `cypress/support/` and `ui-tests/pages/`:

- **Clean boot** (`homePage.js` → `visit()`): the profile persists `accessToken` and `refreshToken` in `localStorage` (the app reads the username from the access token), so a failed run would auto-log the next one in and skip the login page the Sign Up / login flows depend on. `visit()` wipes those keys in `onBeforeLoad`, then waits for the app shell's loader to release before the first assertion.
- **Logins through `cy.session`** (`homePage.js` → `login()`): a user signs in through the form once per run; every later `login()` of that user, in any spec (`cacheAcrossSpecs`), restores the cached `localStorage` after checking that the gateway still exchanges its refresh token, and the app boots signed in. `_loginThroughForm()` is the form login the session runs.
- **Settled-phase waits** (`homePage.js` → `_settledUserProfilePhase()`): the user-profile view flashes through several render states as its first load settles, so a one-shot read mis-branches. The helper polls with a real timer until a terminal state (`wizard` or `ready`) has *held* for a short while, resolves with the settled phase, and rejects with the last phase seen on the deadline, so a stuck load fails loudly instead of hanging. The same idiom backs the Sign Up settle wait in `ensureAccount`, which always ends logged out on a known state.
- **Task round trips** (`importFlow.js` → `waitForTaskRoundtrip()`): import, create, publish and dry-run actions run as backend tasks — the app navigates to `/task/:id` and redirects back on completion, and lists do not refresh on their own. Flows wait for the full round trip, then re-land with a fresh `cy.visit`.
- **Import-preview tool checks** (`importFlow.js` → `settleToolRowChecks()` / `replaceInaccessibleTools()`): a preview row settles to valid/invalid when its per-row check request answers, but that request has no client-side timeout — one check the gateway never answers pins its row at `load`, which keeps the Import button disabled forever. The helper waits with a deadline, re-issues the checks for rows still loading (the row's change handler re-runs them), and after the last attempt fails the test with the stuck `messageIds`. Rows pointing at tool messages this gateway cannot resolve are re-pointed at the same-named workspace tool through the row's search picker — and the picker only lists *published* tools, which is why `toolsPage.js` → `ensureToolPublished()` imports the Methodology Library tools and publishes them on demand first (published ones are left alone, drafts are published, missing ones imported).
- **Background-window visibility** (`homePage.js` → `logOut()`): `getClientRects()` and `getBoundingClientRect()` can report zero for genuinely rendered elements in the backgrounded browser window, so branch signals must be DOM presence, not layout metrics. The new header renders the sign-out icon and the hover flyout in mutually exclusive `@if` states (and the flyout only shows on a real `:hover` a test cannot produce), so `logOut()` branches on which of the two is in the DOM and expands a collapsed menu first rather than trying to hover it.
- **Wizard navigation without position assumptions** (`wizardSteps.js`): a policy opens on whichever step the viewer last visited for that user, and step bodies may contain nested tab containers. `clickButtonInWizardSteps` probes the visible step body for the control, then walks the visible tabs, then the step items — throwing a listing of everything it explored when the control is nowhere — and `clickWizardTab` steers a flow to a named tab.
- **Dialogs drop keystrokes while they re-render** (tag create, contract import, token edit): `type()` into such a field can lose characters, so set the value in one step with `cy.get(sel).invoke('val', value).trigger('input')` and assert it with `should('have.value', value)`.
- **Row action icons have `pointer-events: none`**: click their wrapper (`div.guardian-icon-button`, `.select-menu-item`), not the icon.
- **The request form is a sectioned wizard** (`userPoliciesPage.js`): it opens on an overview, so start with `openOverviewSection()` (Start, or Continue when answers are pending), then find fields by their label (`.sf-label-text`). `answerMissingFields()` follows the footer's "Jump to next missing" link. A required repeating entry counts as one answer, so the link lands on its card without focusing a field; the helper then opens the entries (Edit) and their cards and fills what is invalid inside. A date picker stays open over the fields below it until Escape closes it.
- **Lists filter client-side on the loaded page**, and modules and tokens list newest first.

Product bugs surfaced while making the suites idempotent are documented in [`pending-issues/`](pending-issues/), one file per issue.

##### Run smoke tests

```bash
npx cypress run --expose "grepTags=smoke,grepFilterSpecs=true"
```

#### Running Tests with Tags

Tags allow you to run specific test subsets. For local CLI runs using `--expose "grepTags=..."`, pass multiple tags as a **space-separated** list. For Docker runs, `CYPRESS_grepTags` accepts both spaces and commas (the entrypoint normalizes them).

Tests are tagged on the Mocha context object: `context('...', { tags: ['ui', 'smoke'] }, ...)`. A tag on the context covers every test in it; there is no per-`it()` tagging in this suite, and title-text `@tag` markers are not matched.

##### Verified tag examples

**All API tests (basic run):**

```bash
npx cypress run --browser chrome --expose "grepTags=api-all,grepFilterSpecs=true"
```

**Sanity run (preparing + specific feature, e.g. policies):**

```bash
npx cypress run --browser chrome --headed --expose "grepTags=preparing policies,grepFilterSpecs=true"
```

##### Single Tag

```bash
npx cypress run --browser chrome --expose "grepTags=accounts,grepFilterSpecs=true"
```

##### Multiple Tags (OR operation)

Tags separated by spaces select the specs that have **any** of them:

```bash
npx cypress run --browser chrome --expose "grepTags=preparing policies,grepFilterSpecs=true"
```

To select only the specs that have **every** tag, join them with `+` (`grepTags=policies+smoke`).

**Important**:

- **Local CLI (`--expose "..."`)**: use spaces, e.g. `preparing policies`. A comma starts the next key, so `grepTags=preparing,policies` is not a tag list
- **Docker (`CYPRESS_grepTags=...`)**: spaces or commas are accepted, e.g. `preparing policies` or `preparing,policies`

##### Available Tags

**Feature Tags:**

- `accounts` - all tests for accounts operations
- `analytics` - all tests for analytics operations
- `artifacts` - all tests for artifacts operations
- `contracts` - all tests for contracts operations
- `demo` - all tests for demo operations
- `external` - all tests for external operations
- `ipfs` - all tests for IPFS operations
- `logs` - all tests for log operations
- `modules` - all tests for modules operations
- `policies` - all tests for policies operations
- `profiles` - all tests for profiles operations
- `schemas` - all tests for schemas operations
- `settings` - all tests for settings operations
- `tags` - all tests for tags operations
- `tokens` - all tests for tokens operations
- `trustchains` - all tests for trustchains operations
- `worker` - all tests for workers tasks logging operations
- `themes` - all tests for operations with themes
- `branding` - all tests for operations with branding
- `notifications` - all tests for operations with notifications
- `wizard` - all tests for operations with policy wizard
- `permissions` - all tests for operations with permissions
- `formulas` - all tests for operations with formulas
- `policy_labels` - all tests for operations with policy labels
- `remote_policy` - all tests for remote policy feature (using MGS)

**General Tags:**

- `all` - every test: API, policy, UI and disaster recovery, except the specs that do not carry it (`009_policies/VM033.cy.js`, tagged `VM0033`, and the `017_indexer` specs). It needs the frontend, so the CI starts it whenever the tags select a UI test
- `api-all` - all API tests
- `policy-all` - all policy tests (CDM and iREC; `policyAT` selects the same specs)
- `ui-all` - all UI tests
- `dr-all` - the disaster-recovery test (needs direct access to MongoDB, see `mongoUrl`)
- `all-no-mgs` - every test except the ones that need MGS
- `preparing` - special test used for generating accounts for tests (should be run before feature-specific tests)
- `smoke` - all tests for the most important and frequently used functionality
- `ui` - all UI tests

**Note**: When running tests using certain tags, additional tests may be executed to ensure successful test run. Always include the `preparing` tag when running feature-specific tests to ensure user accounts are created.

### Docker Setup

#### Overview

The e2e-tests directory includes Docker setup for containerized test execution with a single Docker image definition:

1. **Dockerfile** - Installs Chromium and defaults to `CYPRESS_BROWSER=chromium` for CI and local Docker runs.

#### Building the Docker Image

```bash
cd e2e-tests
docker compose build
```

The `docker-compose.yml` uses `Dockerfile` and sets `CYPRESS_BROWSER=chromium`.

#### Running Tests in Docker

Ensure Guardian is running and reachable (e.g. API on port 3002). From the repo root, build the image once, then run with the desired tags.

##### Sanity tests (preparing + policies; common smoke/sanity run)

```bash
cd e2e-tests
docker-compose build
CYPRESS_grepTags="preparing policies" CYPRESS_grepFilterSpecs=true docker-compose up
```

##### Smoke tests only

```bash
cd e2e-tests
CYPRESS_grepTags="smoke" CYPRESS_grepFilterSpecs=true docker-compose up
```

##### All API tests

```bash
cd e2e-tests
CYPRESS_grepTags=all CYPRESS_grepFilterSpecs=true docker-compose up
```

> Note: when running API tests in Docker, we target the API gateway directly at `:3002` (no `/api/v1` prefix).
> If you point Cypress at `http://...:3002/api/v1/...` you’ll get 404s (the Angular `:4200/api/v1` proxy normally rewrites that prefix away).

##### Recommended (one-shot) Docker Compose runs

Prefer `docker compose run --rm` for test jobs (it exits cleanly and doesn’t leave long-lived containers).

```bash
cd e2e-tests
docker compose build
docker compose run --rm cypress-api
```

Run a smaller suite:

```bash
cd e2e-tests
docker compose run --rm cypress-api --spec "cypress/e2e/api-tests/000_accounts_tests/*.cy.js"
```

Sanity (multi-tag):

```bash
cd e2e-tests
CYPRESS_grepTags="preparing policies" CYPRESS_grepFilterSpecs=true docker compose run --rm cypress-api
```

Smoke:

```bash
cd e2e-tests
CYPRESS_grepTags="smoke" CYPRESS_grepFilterSpecs=true docker compose run --rm cypress-api
```

UI tests (requires UI server reachable from Docker; set `CYPRESS_UI_BASEURL`):

```bash
cd e2e-tests
CYPRESS_UI_BASEURL=http://host.docker.internal:4200 docker compose run --rm cypress-tests --spec "cypress/e2e/ui-tests/specs/**/*.cy.js"
```

UI tests (no host binding tweaks): run the UI inside Docker (frontend runs in `ui` service). This still expects the **API gateway** to be reachable from Docker (default: `host.docker.internal:3002`). If needed, set `UI_GATEWAY_HOST` / `UI_GATEWAY_PORT`.

```bash
cd e2e-tests
docker compose run --rm --build cypress-ui
```

If the `ui` container crashes on startup with Nginx errors, make sure these variables are set (they’re required by the `frontend-demo` image template):

- `UI_MRV_SENDER_HOST` / `UI_MRV_SENDER_PORT` (defaults: `host.docker.internal:3005`)
- `UI_TOPIC_VIEWER_HOST` / `UI_TOPIC_VIEWER_PORT` (defaults: `host.docker.internal:3006`)

UI tests (small 3-spec suite):

```bash
cd e2e-tests
docker compose run --rm --build cypress-ui --spec "cypress/e2e/ui-tests/specs/01_administration/status.cy.js,cypress/e2e/ui-tests/specs/01_administration/logs.cy.js,cypress/e2e/ui-tests/specs/01_administration/settings.cy.js"
```

UI smoke (small suite by tags, no `--spec`):

```bash
cd e2e-tests
CYPRESS_grepTags="ui smoke" CYPRESS_grepFilterSpecs=true docker compose run --rm --build cypress-ui
```

##### Using raw Docker (from repo root)

```bash
docker build -t cypress-runner ./e2e-tests
# Sanity:
docker run --rm --network host -e CYPRESS_portApi=3002 -e CYPRESS_grepTags="preparing policies" -e CYPRESS_grepFilterSpecs=true cypress-runner
# Smoke:
docker run --rm --network host -e CYPRESS_portApi=3002 -e CYPRESS_grepTags="smoke" -e CYPRESS_grepFilterSpecs=true cypress-runner
```

##### With custom authentication

```bash
cd e2e-tests
CYPRESS_grepTags="preparing policies" \
CYPRESS_grepFilterSpecs=true \
CYPRESS_operatorId= \
CYPRESS_operatorKey= \
docker-compose up
```

##### Using raw Docker command

```bash
docker run --network host --name cypress-test-run \
  -e CYPRESS_portApi=3002 \
  -e CYPRESS_apiServer=http://host.docker.internal:3002/ \
  -e CYPRESS_grepTags="all" \
  -e CYPRESS_grepFilterSpecs=true \
  cypress-runner
```

#### Docker Environment Variables

When running Docker tests, most variables are prefixed with `CYPRESS_` (the report title override uses `ReportName`):

| Variable | Default | Description |
| ---------- | --------- | ------------- |
| CYPRESS_portApi | 3002 | Guardian API port (direct API gateway). For local runs via the Angular proxy, this is typically `4200/api/v1` |
| CYPRESS_baseUrl | - | Base URL for UI tests. When using `docker compose run cypress-tests`, set `CYPRESS_UI_BASEURL` (it maps to `CYPRESS_baseUrl`) e.g. `http://host.docker.internal:4200`. When using `docker compose run cypress-ui`, it is set automatically to `http://ui`. |
| CYPRESS_grepTags | all | Tag filter; for multiple tags use spaces (e.g. `preparing policies`). Commas are also accepted. |
| CYPRESS_grepFilterSpecs | true | Enable tag filtering |
| CYPRESS_operatorId | - | Hedera operator ID. Required by the `settings` specs and by the `005_profiles` ECDSA account spec; no value is bundled in the repository. Falls back to `OPERATOR_ID`. |
| CYPRESS_operatorKey | - | Hedera operator key. Required by the `settings` specs and by the `005_profiles` ECDSA account spec; no value is bundled in the repository. Falls back to `OPERATOR_KEY`. |
| CYPRESS_ipfsStorageApiKey | - | IPFS storage API key sent by the `settings` specs. Falls back to `IPFS_STORAGE_API_KEY`, then to a placeholder – the value is unused while `IPFS_PROVIDER=local`. |
| CYPRESS_hederaNet | testnet | Which Hedera network the Guardian stack under test is on. Anything other than `testnet` makes the suite publish its own Hedera artefacts instead of importing the testnet messages pinned in `cypress.expose.json`. Falls back to `HEDERA_NET`. See [Running against a local Hiero network](#running-against-a-local-hiero-network). |
| CYPRESS_BROWSER | chromium | Browser: `chromium` or `firefox` (must exist in the image). The entrypoint passes the public `CYPRESS_*` values to Cypress with `--expose`; the secrets stay in the environment for `cy.env()` |
| CYPRESS_apiServer | - | Optional full API origin override (useful on Docker Desktop). Examples: `http://host.docker.internal:3002/` (direct API gateway) or `http://host.docker.internal:4200/api/v1/` (if using Angular proxy) |
| CYPRESS_SPEC | `cypress/e2e/api-tests/**/*.cy.js` in `cypress-api` | Optional default spec pattern used by the Docker entrypoint when `--spec` is not provided |
| CYPRESS_API_WAIT_TIMEOUT | 60 | API readiness wait timeout (seconds) |
| CYPRESS_API_WAIT_INTERVAL | 2 | API readiness wait interval (seconds) |
| CYPRESS_UI_WAIT_TIMEOUT | 90 | UI readiness wait timeout (seconds), used when `CYPRESS_baseUrl` is set |
| CYPRESS_UI_WAIT_INTERVAL | 2 | UI readiness wait interval (seconds), used when `CYPRESS_baseUrl` is set |
| ReportName | Guardian's Cypress Report | Optional Mochawesome report title (used by `reporter-config.js`) |

#### Configuration File

Create `.env` file in the e2e-tests directory for persistent environment variables:

```bash
## Required for most auth-dependent tests (choose one style):
OPERATOR_ID=
OPERATOR_KEY=

## Optional: only for MGS/remote-policy scenarios
CYPRESS_MGSAdmin=
CYPRESS_MGSIndexerAPIToken=

## Optional: report title override
ReportName="Guardian's Cypress Report"

## Optional: override API/UI targets (defaults usually work)
## CYPRESS_apiServer=http://host.docker.internal:3002/
## CYPRESS_baseUrl=http://host.docker.internal:4200

## Optional: test selection
## CYPRESS_grepTags=smoke
## CYPRESS_grepFilterSpecs=true
## CYPRESS_SPEC=cypress/e2e/api-tests/**/*.cy.js
```

The `.env` file is automatically loaded by docker compose. Keeping `.env` mostly empty is fine; only set values you need for your run.

Variable precedence for `docker compose run`:

- Inline values in command (`VAR=value docker compose run ...`) win over everything.
- Then `.env` values are used.
- Then defaults from `docker-compose.yml` apply.

Important caveat for `CYPRESS_baseUrl`:

- In `cypress-ui`, `CYPRESS_baseUrl` is set to `http://ui` in `docker-compose.yml`.
- In `cypress-api`, `CYPRESS_baseUrl` is set to empty in `docker-compose.yml`.
- Because these are explicitly set by service config, a `.env` value for `CYPRESS_baseUrl` may not be applied for those services.
- If you need a different base URL for UI tests, pass it inline for the command or run local (non-Docker) Cypress with `CYPRESS_baseUrl=...`.

When running `docker compose` from `e2e-tests/`, we also load `../guardian-service/configs/.env.guardian`, so `OPERATOR_ID` / `OPERATOR_KEY` can be picked up automatically (they’re mapped to `operatorId` / `operatorKey` inside `entrypoint.sh`).

Parameter summary:

- **Mandatory (typical runs):** `OPERATOR_ID` + `OPERATOR_KEY` (or `CYPRESS_operatorId` + `CYPRESS_operatorKey`). No operator credentials are committed to the repository, so the `settings` specs and the `005_profiles` ECDSA account spec fail without them. Most specs that require their own funded account request one at runtime via `cy.getHederaKeys()` (`GET /demo/random-key`). The ECDSA account spec instead creates its account with the operator account, and only supports `CYPRESS_hederaNet` set to `testnet` or `localnode`; without the operator key it fails with `private key cannot be decoded from bytes`.
- **Mandatory only for MGS/remote-policy tests:** `CYPRESS_MGSAdmin` + `CYPRESS_MGSIndexerAPIToken`.
- **Optional:** `ReportName`, `CYPRESS_apiServer`, `CYPRESS_baseUrl`, `CYPRESS_grepTags`, `CYPRESS_grepFilterSpecs`, `CYPRESS_SPEC`.

#### Windows (Docker) quick run

Use PowerShell syntax for env vars:

API smoke run:

```powershell
cd e2e-tests
$env:CYPRESS_grepTags="smoke"
$env:CYPRESS_grepFilterSpecs="true"
docker compose run --rm --build cypress-api
```

UI smoke run:

```powershell
cd e2e-tests
$env:CYPRESS_grepTags="ui smoke"
$env:CYPRESS_grepFilterSpecs="true"
docker compose run --rm --build cypress-ui
```

Run only 2-3 API specs:

```powershell
cd e2e-tests
docker compose run --rm --build cypress-api --spec "cypress/e2e/api-tests/000_accounts_tests/postLogin.cy.js,cypress/e2e/api-tests/000_accounts_tests/getSession.cy.js,cypress/e2e/api-tests/000_accounts_tests/getBalance.cy.js"
```

Run only 2-3 UI specs:

```powershell
cd e2e-tests
docker compose run --rm --build cypress-ui --spec "cypress/e2e/ui-tests/specs/01_administration/status.cy.js,cypress/e2e/ui-tests/specs/01_administration/logs.cy.js,cypress/e2e/ui-tests/specs/01_administration/settings.cy.js"
```

If needed, clear temporary env vars in the same shell:

```powershell
Remove-Item Env:CYPRESS_grepTags
Remove-Item Env:CYPRESS_grepFilterSpecs
```

#### Available Browsers in Docker

- **Chromium** (default via `CYPRESS_BROWSER=chromium`) - Full browser, typical CI path
- **Firefox** - Alternative browser option (use: --browser firefox)

#### Switching Browsers

Set `CYPRESS_BROWSER`; the browser must be installed in the image:

```bash
CYPRESS_BROWSER=chromium docker-compose up
CYPRESS_BROWSER=firefox docker run ... 
```

#### Extracting Test Results from Docker

After running tests in Docker, results are automatically available in:

```bash
ls -la cypress/reports/html/
ls -la cypress/test_results/junit/
```

These directories are mounted as volumes from the Docker container to your local machine.

### Running against a local Hiero network

The suite defaults to Hedera testnet, and nothing below is needed for that. A local network is worth the setup when you want to run the whole suite without spending testnet HBAR, without waiting on real consensus and mirror-node indexing, or on a ledger that starts empty every time. It is what the E2E Tests and UI Tests workflows (through the reusable `.github/workflows/e2e-run.yml`) do on every run, using `hiero-ledger/hiero-solo-action`.

#### The `hederaNet` parameter

`hederaNet` tells the suite which network the Guardian stack under test is on. It defaults to `testnet` in `cypress.expose.json`, so an existing invocation keeps behaving exactly as it does today.

Two things change when it is set to anything else:

- `006_settings/getSettingsEnv` asserts that `GET /settings/environment` reports that network.
- `000_accounts_creating/seedHederaArtefacts` runs. `cypress.expose.json` pins Hedera message IDs that
  were published on testnet and resolve nowhere else, so that spec publishes the same artefacts from local fixtures and records the resulting message IDs in `cypress/fixtures/seededMessages.json`. Every consuming spec asks `seededMessageId(<key>)` (`cypress/support/CustomHelpers/ipfsSeeding.js`) for the ID and stays network-agnostic; that resolver is the only place the branch lives.

  The seven seeded keys are `irec_policy`, `policy_with_artifacts`, `policy_for_compare1/2`, `module_for_import` and `tool_for_compare1/2`. Two more are pinned but not seeded: `schema_for_import`, which only a UI spec uses, and `contract_for_import`, which no spec references at all.

`entrypoint.sh` back-fills `CYPRESS_hederaNet` from a bare `HEDERA_NET`, so pointing the suite at a stack you started with `HEDERA_NET=localnode` needs no extra flag:

```bash
# testnet, unchanged
npx cypress run --expose "grepTags=smoke,grepFilterSpecs=true"

# local Hiero network, native
CYPRESS_hederaNet=localnode CYPRESS_grepTags="smoke" ./entrypoint.sh

# local Hiero network, dockerized
CYPRESS_hederaNet=localnode CYPRESS_grepTags="smoke" docker compose run --rm cypress-api
```

#### Bringing the network up with Solo

[Solo](https://solo.hiero.org) provisions a single-node Hiero network on Kubernetes-in-Docker. You need Docker, `kind`, `kubectl` and Node 22 or newer; one script does the rest:

```bash
cd e2e-tests
npm run solo:up
```

`solo:up` runs `solo one-shot single deploy --minimal-setup`, waits until the consensus node and the mirror REST API answer, and creates the operator: an ED25519 account with 50,000,000 HBAR, funded by the genesis account, since one-shot only predefines ECDSA accounts. It then compiles `contracts/`, uploads their bytecode, and writes everything Guardian needs to `e2e-tests/.solo/solo.env`. Solo is pinned (see `SOLO_VERSION` in `scripts/solo-network.mjs`) and runs through `npx`, with its state in `e2e-tests/.solo/home`, so a globally installed Solo and `~/.solo` are never touched.

Behind a TLS-intercepting proxy (for example Zscaler) image pulls inside the kind node fail with `x509: certificate signed by unknown authority`. Set `SOLO_EXTRA_CA_CERT` to the PEM bundle of the proxy CA and `solo:up` installs it in the node before Solo creates any pod:

```bash
SOLO_EXTRA_CA_CERT=/path/to/proxy-ca.pem npm run solo:up
```

When you are done:

```bash
npm run solo:down
```

It destroys the deployment, deletes the `solo-cluster` kind cluster and removes `e2e-tests/.solo/`, except for Solo's image cache under `.solo/home/cache` (and its warm-up marker), so the next `solo:up` loads the images from it instead of pulling them again. `npm run solo:destroy` is the full reset: it removes `e2e-tests/.solo/` entirely, image cache included.

The network is published on `127.0.0.1:35211` (consensus node, account `0.0.3`) and `127.0.0.1:38081` (mirror node REST API). These are not the ports Guardian's `localnode` mode assumes (`:50211` and `:5551`, `common/src/helpers/environment.ts`), so `solo.env` points Guardian at them with `OVERRIDE_NETWORK_CONFIGURATION`, `OVERRIDE_HEDERA_CONSENSUS_NODES` and `OVERRIDE_HEDERA_MIRROR_NODES`. `guardian-service`, `policy-service` and `topic-listener-service` all apply them, as does `.github/scripts/upload-contract-bytecode.mjs`.

#### Contract bytecode

`guardian-service` deploys the retire/wipe contracts from Hedera File IDs, and the ones shipped in `configs/.env..guardian.system` are testnet files that a fresh network does not have; without replacing them every spec in `013_contracts/` fails on the first deploy. `solo:up` compiles `contracts/` and runs `.github/scripts/upload-contract-bytecode.mjs` for you, and the four `*_FILE_ID` variables end up in `solo.env`.

#### Pointing Guardian at it

To run Guardian natively and the suite against it, the way the workflow does, use the `e2e-tests` scripts. `guardian:build` installs the Guardian workspace with the Yarn release vendored in `.yarn/releases` and runs the workflow's build step; pass package names (`npm run guardian:build -- @guardian/interfaces`) to build only those. Run it before `solo:up`, which uploads the contract bytecode with the workspace's Hedera SDK:

```bash
cd e2e-tests
npm ci                       # the test dependencies
npm run guardian:build       # the Guardian workspace and the packages the stack runs
npm run solo:up              # the network, once
npm run guardian:up          # MongoDB, NATS, Valkey and Kubo containers, then every Guardian service
npm run guardian:status      # checks the network, the infra and every service
npm run guardian:test        # the whole suite
npm run guardian:test:smoke  # only the tests tagged smoke
npm run guardian:test -- cypress/e2e/api-tests/001_demo/getRandomKey.cy.js   # a single spec
npm run guardian:test -- 'cypress/e2e/api-tests/010_tokens/*.cy.js' cypress/e2e/api-tests/001_demo/getRandomKey.cy.js   # several specs or globs
npm run guardian:stop-policies   # stops the policy processes, see the Quickstart
npm run guardian:down        # stops the services and removes the containers
```

`guardian:test` accepts any number of specs after `--`, each a file or a glob (`*` and `**` work, as in the default pattern `cypress/e2e/api-tests/**/*.cy.js`), or one comma-separated list. Quote the globs, so that Cypress expands them rather than your shell. Specs that need users or seeded artefacts rely on `000_accounts_creating/create_accounts.cy.js` and, on a local network, `000_accounts_creating/seedHederaArtefacts.cy.js`, which run first in a full run; include them when you run a spec on a freshly started stack.

`guardian:test` always filters on the `all` tag, also when it is given specs: a spec without that tag (`009_policies/VM033.cy.js`, the `017_indexer` specs) is left out, and a run of only such specs ends with "Can't run because no spec files were found". Run those with `npx cypress run --spec <file>`, or with `entrypoint.sh` and `CYPRESS_grepTags` set to one of their tags.

`scripts/local-guardian.sh` loads `.solo/solo.env` for you and takes the JWT keys from `configs/.env.quickstart.guardian.system`, so nothing has to be configured. Service logs and the pids of the services it started are in `e2e-tests/.local/logs`. The infra containers are recreated on every `guardian:up`, because the ledger is empty after each `solo:up` and an older database would point at accounts that no longer exist. Stop a running `guardian-quickstart` first: they use the same ports.

`local-guardian.sh` and the e2e workflow also give the services two settings the suite relies on:

- `RETIRE_CONTRACT_SYNC_MASK` and `WIPE_CONTRACT_SYNC_MASK` set to `'*/5 * * * * *'`: contract events are synchronized from the mirror node every 5 s instead of once a minute. `expectNoWipeRequest` (`cypress/support/api/contracts.js`) watches for 15 s, three sync cycles, so with the default mask it can end before any sync has run and pass without having checked anything.
- `WORKER_FREE_RESPONSE_WINDOW=50`: each queue dispatch round waits 50 ms for the free workers to answer instead of 300.

To start the services yourself instead, export these two settings and load the variables in every shell that starts one, and in the one that runs the suite:

```bash
set -a; source e2e-tests/.solo/solo.env; set +a
cd e2e-tests && CYPRESS_grepTags="smoke" ./entrypoint.sh
```

`entrypoint.sh` back-fills `CYPRESS_hederaNet`, `CYPRESS_operatorId` and `CYPRESS_operatorKey` from `HEDERA_NET`, `OPERATOR_ID` and `OPERATOR_KEY`.

For the docker compose stack, `configs/.env.localnode.guardian.system` is the ecosystem env file: fill in `OPERATOR_ID`, `OPERATOR_KEY` and the four `*_FILE_ID` variables from `solo.env`, then:

```bash
GUARDIAN_ENV=localnode docker compose up
```

The services run in containers there, so `LOCALNODE_ADDRESS` and the `OVERRIDE_*` addresses use `host.docker.internal` rather than `127.0.0.1`, and on Linux that also needs `extra_hosts: ["host.docker.internal:host-gateway"]` on every Guardian service, which the root `docker-compose*.yml` do not declare. Running the services natively has no such problem.

### CI/CD Integration

#### GitHub Actions Workflows

Three workflows run the suites, all on the same stack definition:

| Workflow | File | Runs |
|---|---|---|
| **Test Runner (Reusable)** | `.github/workflows/e2e-run.yml` | Reusable (`workflow_call`), never triggered on its own. Starts a local Hiero network with Solo, the infrastructure and the Guardian services, optionally the frontend, runs Cypress, and publishes reports. |
| **E2E Tests** | `.github/workflows/e2e-tests.yml` | The tests its tags select: `smoke` on every push, `all` (API, policy, UI and disaster recovery) nightly, and on demand. |
| **UI Tests** | `.github/workflows/ui-tests.yml` | The UI suite plus the disaster-recovery spec (`ui-all dr-all`) on every push, and on demand. `all` in E2E Tests already includes them. |

Both callers pass `suite`, `grep_tags`, and optionally `spec`, `with_frontend`, `solo_version` and `timeout_minutes` to `e2e-run.yml`. Anything about how the stack is started changes in `e2e-run.yml` only.

##### Manual Workflow Run

1. Go to **Actions** → **E2E Tests** or **UI Tests**
2. Click **Run workflow**
3. Enter parameters:
   - **Tags**: e.g., `all`, `smoke`, `preparing policies`, `api-all`, `policy-all` for E2E Tests; `ui-all dr-all` (the default) for UI Tests. `all` works in either and runs every test
   - **Spec**: a spec glob such as `cypress/e2e/ui-tests/specs/02_policies/*.cy.js`. The account seeding specs always run first, because every other spec needs the users and artefacts they create
   - **Solo version**: optional, the Solo release that deploys the local Hiero network

##### Available Input Parameters

- `tags` (E2E Tests default: `smoke`; UI Tests default: `ui-all dr-all`) - Test tags to run. For multiple tags, use spaces (e.g. `policies schemas`) or commas (e.g. `policies,schemas`). In CI, `preparing` is automatically prepended for feature-scoped runs (not for `all`, and not when `ui` is among the tags).
- `spec` (default: empty) - Narrows the run to a spec glob; the account seeding specs still run first.
- `solo_version` (default: empty, which uses `SOLO_VERSION` in `e2e-run.yml`) - Solo release passed to `hiero-ledger/hiero-solo-action`.

Scheduled runs happen nightly at 03:00 UTC: E2E Tests runs `all`. Pushes to E2E Tests run `smoke`, to UI Tests run `ui-all dr-all`.

##### Workflow Features

- Starts a local Hiero network with Solo, and uploads the contract bytecode to it
- Builds Guardian services
- Starts MongoDB, NATS, Valkey and Kubo as service containers, and the Guardian services natively
- For UI runs, installs the frontend, builds it for production and serves the build with `scripts/serve-frontend.mjs` on `127.0.0.1:4200`, proxied to the gateway (`frontend/proxy.hostdocker.js`), the same way as the local recipe in "Preparing the app for UI tests"
- Installs Google Chrome and runs Cypress natively on the runner against that stack, on Chrome, with `STOP_POLICIES_BETWEEN_SUITES=1` so the policy processes of a spec folder are stopped before the next one starts
- With the `ui_request_trace` input of a manual run (`UI Tests`, or `E2E Tests` with UI tags), the frontend server logs every request it proxies to the gateway (`UI_PROXY_LOG`), into `frontend-1.log` of the Guardian logs artifact. It is for diagnosing a UI failure, and the log is large
- Publishes test results (one check per caller: `Test results · e2e`, `Test results · ui`)
- Uploads HTML and JSON reports as artifacts, plus the Guardian (frontend included) and Solo logs when a run fails
- Deletes the Solo kind cluster at the end of the run

##### Test Report Artifacts

After workflow completion:

1. Open the run in **Actions** → **Summary**.
2. In the **Artifacts** section, download **`cypress-reports-<suite>-...`** (contains the full report tree, including `html/` and `html/.jsons`).
3. Unzip and open `html/index.html` in a browser to view the interactive Cypress report (test details, screenshots, etc.).
4. **Published results** – JUnit results are also published to the workflow summary.

### Test Reports

#### Local Test Reports

After running tests locally, find reports in:

```text
cypress/
  ├── reports/
  │   └── html/
  │       └── index.html          # Interactive HTML report
  ├── test_results/
  │   └── junit/
  │       └── [hash].xml          # JUnit format for CI integration
  └── screenshots/                # Failed test screenshots
```

Open `cypress/reports/html/index.html` in your browser to view the detailed test report.

#### Docker Test Reports

To access reports from Docker runs:

1. Copy reports from container:

```bash
docker cp cypress-test-run:/e2e/cypress/reports ./e2e-tests/cypress/reports
```

1. Open `cypress/reports/html/index.html` in your browser

#### Report Contents

The HTML report includes:

- Test execution summary (passed, failed, skipped)
- Individual test details
- Video recordings of failed tests
- Screenshots from failures
- Test duration and timing
- Detailed error messages and stack traces

#### Failure diagnostics

When a test that loaded the app fails, its error message ends with a `Failure diagnostics` block (`cypress/support/failureDiagnostics.js`), so it shows in the console output, the JUnit files and the HTML report of local and CI runs alike:

- the page URL;
- each loading overlay (`div.loading`) or block placeholder (`.empty-component`) still in the page, with the Angular components it sits in; a policy block is named by its tag (`… > render-block[evident_workflow] > button-block`), read from the policy the viewer loaded (`GET /policies/<id>`), since the page only carries the block's uuid and the uuids change at every publish;
- the HTTP requests of the page that had not been answered, with how long they had been waiting;
- the last 20 browser console errors and warnings.

API specs load no page, so their failures carry no such block.

### Common Usage Patterns

#### Pattern 1: Basic API Test Run

```bash
npm ci
npx cypress run --browser chrome --expose "grepTags=all,grepFilterSpecs=true"
```

#### Pattern 2: Sanity Testing (Prepare Users + Run Policies Tests)

```bash
npx cypress run --browser chrome --headed --expose "grepTags=preparing policies,grepFilterSpecs=true"
```

#### Pattern 3: Docker-based Full Test Suite

```bash
docker build -t cypress-runner ./e2e-tests
docker run --network host \
  -e CYPRESS_portApi=3002 \
  -e CYPRESS_grepTags="all" \
  -e CYPRESS_grepFilterSpecs=true \
  cypress-runner
```

#### Pattern 4: Running Multiple Feature Tags

```bash
npx cypress run --browser chrome --expose "grepTags=preparing policies schemas artifacts,grepFilterSpecs=true"
```

### Troubleshooting

#### --expose and commas

Cypress reads `--expose` as `key=value` pairs separated by commas, so a comma inside a value starts another key. A comma between two tags (`--expose "grepTags=all,policies,grepFilterSpecs=true"`) turns `policies` into a key with no value. Separate the tags with spaces:

```bash
npx cypress run --browser chrome --expose "grepTags=preparing policies,grepFilterSpecs=true"
```

`CYPRESS_grepTags` (Docker, `entrypoint.sh`) is not parsed that way: there, commas and spaces both separate tags, and the entrypoint refuses any other public value that contains a comma.

#### Common Issues

##### No Tests Found

- Verify tags are spelled correctly (see [Available Tags](#available-tags)).
- Tests are tagged on the **Mocha context object**, e.g. `context('...', { tags: ['ui'] }, ...)`. `@cypress/grep` reads the tags from the context object; `@tag` markers in a test *title* are not picked up, so a title like `it('@ui ...')` will not be selected by `grepTags=ui`.
- Check that `grepFilterSpecs=true` is set: without it every spec file is loaded and the tags only filter the tests inside each file, which for a whole suite is slow and muddies the "no tests found" signal.

##### Diagnosing a hung request (UI runs)

Start the app with the `proxy.hostdocker.js` logger (see [Preparing the app for UI tests](#preparing-the-app-for-ui-tests)). It traces every request the app makes to the backend on stderr:

```
[proxy] GET /profiles/StandardRegistry (auth)
[proxy] GET /profiles/StandardRegistry <- 200
[proxy] POST /accounts/login (NO-AUTH)
```

- `(auth)` / `(NO-AUTH)` is the presence of the `Authorization` header, so a tokenless call stands out.
- A request that is logged as sent but **never gets a `<- <status>` line** was accepted by the gateway and is still open. In the UI this shows as a page stuck on a spinner.
- `WS-UPGRADE` lines without a follow-up indicate the WebSocket was accepted but never used by the app.

When the stuck page makes a test fail, the [failure diagnostics](#failure-diagnostics) in its error message already list the requests without an answer and the blocks still loading, in CI too.

##### The services run old code after a pull

`npm start` runs each service from `dist/`, so a stale build silently runs the previous code. Rebuild with `npx tsc -p .` in `interfaces`, `common` and `hedera`, in this order, then in every service, and restart the services (`npm run guardian:services:down` and `up`). A stale `hedera` package is easy to miss: `policy-service` then fails with `createUnsignedCredential` missing on `VcHelper`, which lives in `hedera`, not `common`.

##### Cypress behaviours that look like bugs

- `.should('be.visible', { timeout })` ignores the timeout, because assertion options are not command options: put the timeout on the `cy.get` or `cy.contains`.
- A `cy.request` that sends a binary body (a Blob) yields the response body as an `ArrayBuffer` from another realm, even for a JSON response, so `instanceof ArrayBuffer` is false. Check `byteLength` instead, as `decodeBody` in `support/cdmTools.js` does.
- A `Cypress.on('fail')` handler can fire more than once (retries), so it must be idempotent, and `cy.writeFile` throws inside it.
- List endpoints are paginated with `pageIndex` and `pageSize`; there is no `page` parameter.

##### Docker Connection Issues

- Use `--network host` for Docker to access localhost services
- Verify Guardian services are running on expected ports
- Check firewall settings

##### Missing Test Results

- Verify Docker volume mounts are correct
- Ensure output directories exist in container
- Check Docker `cp` command paths

##### Insufficient Balance Errors

- Ensure Hedera operator account has sufficient balance
- For CI runs, verify secrets are properly configured

#### Debug Mode

To run tests with more verbose output:

```bash
npx cypress run --browser chrome --expose "grepTags=all,grepFilterSpecs=true" --headed
```

### Screenshots

After launching the tests, a folder `cypress/screenshots` will be generated. Inside you can find the screenshots for failures of UI tests.
