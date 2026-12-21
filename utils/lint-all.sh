#!/bin/bash
# Runs every linter of the repository: ESLint on the workspace packages (eslint.config.mjs), the "lint"
# script of each package that has one, ESLint on the e2e tests and the Markdown lint of the Methodology
# Library. Runs them all, then lists the failures.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1
export NODE_OPTIONS="--openssl-legacy-provider"

failed_linters=()

run_linter() {
    local name="$1"
    shift
    echo "==> $name"
    "$@" || failed_linters+=("$name")
}

packages_with_lint_script() {
    git ls-files -- '*package.json' ':!package.json' | node -e '
        const fs = require("fs");
        const path = require("path");
        const manifests = fs.readFileSync(0, "utf8").split("\n").filter(Boolean);
        for (const manifest of manifests) {
            if (JSON.parse(fs.readFileSync(manifest, "utf8")).scripts?.lint) console.log(path.dirname(manifest));
        }
    '
}

run_in_directory() {
    local directory="$1"
    shift
    (cd "$directory" && "$@")
}

run_linter "workspaces (eslint)" npx eslint .

while IFS= read -r package_directory; do
    run_linter "$package_directory" run_in_directory "$package_directory" npm run lint
done < <(packages_with_lint_script)

# e2e-tests has no "lint" script; this is the command its README and the CI use.
run_linter "e2e-tests (eslint)" run_in_directory e2e-tests npx eslint cypress
run_linter "Methodology Library (markdown)" utils/methodology-library/lint-markdown.sh

if [ ${#failed_linters[@]} -gt 0 ]; then
    printf 'Lint failed in:\n' >&2
    printf '  - %s\n' "${failed_linters[@]}" >&2
    exit 1
fi
echo "All linters passed."
