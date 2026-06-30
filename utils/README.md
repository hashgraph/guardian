# Utilities

Repository maintenance scripts. Run them from the repository root.

| Path | What it does |
| --- | --- |
| [`lint-all.sh`](lint-all.sh) | Runs every linter of the repository: ESLint on the workspace packages (`eslint.config.mjs` at the root), the `lint` script of each package that has one (found automatically), ESLint on `e2e-tests/cypress` and the Methodology Library Markdown lint. It runs them all, then lists the ones that failed. It is the root `lint` script (`npm run lint`). |
| [`methodology-library/`](methodology-library/README.md) | Checks and fixes the Markdown files of the `Methodology Library` folder (`lint-markdown.sh [--fix]`). |
