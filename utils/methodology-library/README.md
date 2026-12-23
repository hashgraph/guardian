# Methodology Library Markdown lint

The Markdown files of the Methodology Library are checked with [markdownlint-cli2](https://github.com/DavidAnson/markdownlint-cli2), pinned to version 0.24.2 in `lint-markdown.sh`. It runs through `npx`, so the only requirement is Node.js (with the `node:test` runner for the tests below). The script works on the `Methodology Library` folder wherever it is called from.

## Usage

From the repository root:

```bash
# Check only: lists the remaining issues, exits with 1 when there are any
utils/methodology-library/lint-markdown.sh

# Apply the automatic fixes, then check
utils/methodology-library/lint-markdown.sh --fix
```

Review the changes with `git diff` before committing: the fixes are mechanical, but they touch community contributions too.

## What `--fix` does

1. Runs the markdownlint auto-fixes twice (some fixes enable others): trailing spaces, blank lines around headings, lists, fences and tables, list indentation and markers, bare URLs, heading punctuation, emphasis style, hard tabs (replaced with 4 spaces).
2. Runs `join-ordered-lists.mjs`, which joins numbered lists split by an unindented image, paragraph, bullet list or code block, by indenting that block under the previous step. Without it, GitHub starts a new list at every image and markdownlint reports MD029.

The markdownlint auto-fix for MD029 is disabled during the fix (`lint-markdown-fix.markdownlint-cli2.jsonc`): it renumbers every step of a split list to `1.`, so the guides would show "1." for every step.

## Configuration

| File | Purpose |
| --- | --- |
| `Methodology Library/.markdownlint-rules.jsonc` | The rules, shared by the check and the fix. |
| `Methodology Library/.markdownlint-cli2.jsonc` | Check configuration, also read by editor integrations (e.g. the markdownlint VS Code extension). |
| `utils/methodology-library/lint-markdown-fix.markdownlint-cli2.jsonc` | Fix configuration: the same rules without MD029. |

All the markdownlint rules are enabled except:

| Rule | Reason |
| --- | --- |
| MD013 line length | Markdown is not hard-wrapped in this repository. |
| MD033 inline HTML | Sized screenshots (`<img width>`) and `<br>` inside table cells are intentional. |
| MD060 table column style | Pipe alignment in table sources has no effect on the rendered table. |

MD024 (duplicate headings) only applies to sibling headings, since guides repeat section names under different parents.

## Issues the script cannot fix

These rules need an author's decision and are reported by the check:

- MD036: bold or italic lines used as headings.
- MD045: images without alternative text.
- MD041: files that do not start with a top-level heading.
- MD059: links whose text is not descriptive (e.g. "here").

## Reviewing the READMEs with an agent

[review-prompt.md](<review-prompt.md>) is a prompt for a coding agent that checks the README indexes and links of the Methodology Library (including the DLT Earth bounty candidates), runs the linter and reports what is left. Start a session in the repository root and ask the agent to follow it.

## Tests

```bash
node --test "utils/methodology-library/*.test.mjs"
```
