# Documentation screenshots: the pages that still show the pre-3.8 UI, and the final check

**Status:** open, work in progress (branch `docs/3.8-review`; 65 screenshots are in the docs, steps 0 to 9 of the plan are done, step 7 only in part)
**Component:** `e2e-tests/cypress/e2e/docs-screenshots/`, `e2e-tests/scripts/docs-screenshots.mjs`, `docs/`
**Severity:** low — the pages work, but their images show the UI of Guardian 3.7 or older
**Found by:** the review of the 3.8 documentation

## How to work on it

Read "Documentation screenshots" in `e2e-tests/README.md` first: the look, the demo policy, masking, the manifest, the checks. In short, for each item below: write a capture in a `*.docs.js` spec, add an entry to `cypress/e2e/docs-screenshots/manifest.json` (with `replaces` for the old images of the page), run the folder twice and check that the second `node scripts/docs-screenshots.mjs` writes no image, open the PNGs, run `npx eslint cypress` and `node --test scripts/*.test.mjs`, and commit the tooling and the docs separately. Reuse `setUpDocsDemoPolicy`, `addVirtualUser`, `submitDemoReport`, `publishDocsDemoPolicy` and the masks of `cypress/support/docsScreenshots.js`; a state that the demo policy cannot produce needs its own fixture or API setup in `cypress/support/docsDemoPolicy.js`. After a failed run, `node scripts/docs-demo-cleanup.mjs "Docs 3.8 demo"` deletes the copies it left. When an old image is no longer used, the script lists it: delete it with `git rm` once nothing references it (the user approves deletions).

Folders in use: `00_demo_policy`, `01_schema_editor`, `02_forms`, `03_documents`, `04_schema_rules`, `05_policy_viewer`, `08_mfa` (multifactor authentication, recaptured for the security docs review). Use `06_admin` and `07_remote` for the groups below that need them.

## Pages to do (Priority B: they show images of the pre-3.8 UI)

| Page (under `docs/guardian/`) | What to capture | Setup it needs |
| --- | --- | --- |
| `workspace/policies/multiple-draft.md` | **Save as Draft** / **Save**, and the "Draft saved …" text in the top bar of the policy editor | the draft policy of `01_schema_editor/policy-editor.docs.js` (`dryRun: false`) |
| `workspace/complex-iterative-review-and-approval-workflows/review-and-approval-reference.md` | the new discussion form and the discussions panel | a policy with a discussion-enabled block; check the page for the exact states |
| `workspace/decentralized-guardian/remote-policy-ui.md`, `tips-and-troubleshooting.md` | Incoming Requests tabs and their details dialog; the import form with **Registration proof** | requests created by the API in the same instance; a state that needs two instances can only be captured on one side, report the rest |
| `workspace/schema-templates/update-an-applied-schema-template.md` | the field conflict list with its actions and the "N of M resolved" counter | a schema template applied to a schema, then changed |
| `workspace/policies/discontinuing-policy-workflow/user-guide.md` | the policies list with the stopped / running icon and its tooltip | a published policy that is discontinued (published copies stay behind, see the README) |
| `workspace/schemas/schema-fields-reference/data-entry-updatability/demo-using-ui.md` | the document dialog with **Edit** / **Done editing** | a document of the demo policy in a state that allows updates |
| `platform/roles-and-permissions/roles-and-permissions-user-guide.md` | the Roles page with the stat strip and the role editor; User Management with its filters; the user page with **Effective permissions** | at least one custom role and one user besides the registry |
| `platform/usage-statistics/bottom-up-data-traceability-using-ui.md`, `workspace/policies/policy-labels/policy-labels-ui.md` | the top bars with **Schemas** / **Rules**, the details popovers, the label rule editor | a statistic and a label on a published policy (publish with `publishDocsDemoPolicy`) |
| `workspace/policies/policy-creation/introduction/messagesreportblock.md`, `platform/trustchain.md` | the Trust Chain report in **Simplified** and **Advanced** views, with the status chips | a policy run that reaches a minted token or a final document |
| `workspace/policies/policy-creation/policy-demo.md`, `workspace/policies/dry-run/auto-testing-using-ui.md` | the policies list with the **Status** filter; the import dialog with the **Import as** bar | a few policies in different states |
| `workspace/policies/policy-creation/creating-policy-navigation-stepper.md` | the policy viewer navigation rail | a policy with a navigation block; the demo has none |

## Smaller gaps in pages that already have screenshots

- Schema Rules: the **Select Properties** tab (the demo schemas have no property, so it only shows greyed items), the **Condition** template of the Rule dialog, the read-only page of an active rule, and the Can't evaluate result of the Test rules panel (`defining-schema-rules-using-ui.md`).
- Formulas: the replace-schemas dialog with the broken-links warning (`formula-linked-definitions-using-ui.md`, section 5.1), and the side panel and value status images of `formulas-graphical-view.md`, which still show the old UI.

## Captured images that could be better

A look at every image after the final check (2026-12-03) found these. They are deterministic and show the right state; the first three are crops of a scrolled area, as tall as the real screen, so they stay as they are unless a page needs the cut part.

- `ui-formula-editor-text.png`: the Description textarea at the bottom of the item card is cut by the viewport.
- `ui-formula-editor-set-link.png`: the "Notes" row at the end of the field tree is cut.
- `ui-calc-preview-banner.png`: the "Monitoring sites →" link is half under the footer of the form.
- Not checked after the review mentioned them: the first row of `ui-dry-run-savepoints-dialog.png` looks tinted as hovered, and a faded "×" overlaps the right border of the Reforestation input in `ui-formula-editor-display-condition.png`.

## Not automatable with Cypress

The header row of the Excel workbook (`import-and-export-excel-file-user-guide.md`, `set-up-repeatable-field-links.md`) and the outdated YouTube demo videos. They need a manual capture or another tool.

## Final check (step 9 of the plan; done on 2026-12-03, run it again once the captures above are done)

On a fresh database, with the services rebuilt (`npm run guardian:build`) and `000_accounts_creating` run first, run `npm run docs:screenshots` twice. Check that the second sync writes no image, that every manifest entry has a screenshot, that every `ui-` image is referenced by its page and every relative path resolves, and that the policy copies the run leaves are the published ones only.

## Test impact

None on the product tests: the documentation specs are only picked up by `cypress.docs.config.js`.
