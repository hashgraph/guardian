# The tests of `indexer-service` are not run by any workflow or by `e2e-tests`

**Status:** open — found on 12 Nov 2026 while adding the missing test groups to CI; the indexer part was taken out again on purpose (the indexer tests do not belong in `e2e-tests` or its entry point). Nothing in the repository runs them. The tests of `indexer-frontend` are not part of this any more: `component-tests.yml` builds the interface and runs them.
**Component:** CI (`.github/workflows/component-tests.yml`), `indexer-service`

## `indexer-service` (7 files in `tests/`, mocha)

`component-tests.yml` builds and tests the backend services of Guardian and the two interfaces (`frontend`, `indexer-frontend`), but no backend service of the indexer. What was written, run locally and then removed from `component-tests.yml` and from `e2e-tests/scripts/test-everything.sh`:

```yaml
- name: Indexer service tests
  run: |
    pushd indexer-interfaces
    yarn run build
    popd
    pushd indexer-common
    yarn run build
    popd
    pushd indexer-service
    yarn run build
    npm run test
    popd
  env:
    CI: true
    NODE_OPTIONS: --openssl-legacy-provider
```

The tests import compiled output (`dist/`), so `indexer-interfaces`, `indexer-common` and `indexer-service` must be built first; without that the run dies on `Cannot find module '…/@indexer/common/dist/index.js'` and then `indexer-service/dist/api/artifacts.service.js`. With the three builds the mocha run passes (12 Nov 2026). The test script writes `test_results/indexer-service.xml`, which `.github/scripts/report-test-summary.mjs` picks up with the other services.

To do: decide where the step lives (a step in `component-tests.yml` after `Test`, or its own workflow), add it, and check it on a CI run (the job has a 30 minute timeout; the added build time was not measured there). `indexer-worker-service` declares a `test` script but has no test files.
