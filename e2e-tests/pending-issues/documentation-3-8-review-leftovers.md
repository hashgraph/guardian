# Guardian 3.8 documentation review: statements still to fix

**Status:** open (found at the end of the review on branch `docs/3.8-review`)
**Component:** `docs/`
**Severity:** low — small inaccuracies, none blocks a task
**Found by:** the review of the 3.8 documentation against the code

## What is left

- **Policy Labels page** (`docs/guardian/workspace/policies/policy-labels/policy-labels-ui.md`): it mentions a **Conditions** section that the 3.8 label editor does not have. Check `frontend/src/app/modules/policy-labels` and fix the text.
- **Document dialog resize tooltips**: the docs say 50% and 90%; the code uses 50vw and 96vw. Find the page that quotes them (search `docs/` for the tooltip text) and align it with the code.
- **`.gitbook.yaml` header count**: the comment about the number of headers is out of date; recount them and fix the comment (a configuration file: ask before changing it).
- The pages the screenshots will touch (see `documentation-screenshots-still-to-capture.md`) should be reread when their images are replaced, because the text may also describe the old UI.

## How to check

Each statement is checked against the 3.8.0 sources (Angular templates and components, services), as in the commits of the branch; do not fix a statement from memory.
