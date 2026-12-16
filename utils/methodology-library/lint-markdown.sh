#!/usr/bin/env bash
# Lints every Markdown file of the Methodology Library. With --fix, applies the automatic fixes first.
# Usage: utils/methodology-library/lint-markdown.sh [--fix]
set -euo pipefail

readonly MARKDOWNLINT="markdownlint-cli2@0.24.2"
readonly SCRIPT_DIRECTORY="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly LIBRARY_DIRECTORY="$(cd "$SCRIPT_DIRECTORY/../../Methodology Library" && pwd)"
readonly MARKDOWN_GLOB="**/*.md"

case "${1:-}" in
    "") should_fix=false ;;
    --fix) should_fix=true ;;
    *) echo "Usage: $0 [--fix]" >&2; exit 2 ;;
esac

cd "$LIBRARY_DIRECTORY"

if [ "$should_fix" = true ]; then
    # Some fixes enable others (e.g. blank lines around a list after trailing spaces go), so fix twice.
    for _ in 1 2; do
        # Exit code 1 only means that issues remain after fixing; anything else is a real failure.
        npx --yes "$MARKDOWNLINT" --fix --config "$SCRIPT_DIRECTORY/lint-markdown-fix.markdownlint-cli2.jsonc" "$MARKDOWN_GLOB" > /dev/null \
            || [ $? -eq 1 ]
    done
    find . -name node_modules -prune -o -name '*.md' -type f -print0 \
        | xargs -0 node "$SCRIPT_DIRECTORY/join-ordered-lists.mjs"
fi

npx --yes "$MARKDOWNLINT" "$MARKDOWN_GLOB"
