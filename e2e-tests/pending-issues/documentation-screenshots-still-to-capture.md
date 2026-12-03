# Documentation screenshots: the pages that still show the pre-3.8 UI, and the final check

**Status:** open, work in progress (branch `docs/3.8-review`; 65 screenshots are in the docs, steps 0 to 9 of the plan are done, step 7 only in part; some captured images need a fix, see below)
**Component:** `e2e-tests/cypress/e2e/docs-screenshots/`, `e2e-tests/scripts/docs-screenshots.mjs`, `docs/`
**Severity:** low — the pages work, but their images show the UI of Guardian 3.7 or older
**Found by:** the review of the 3.8 documentation

## How to work on it

Read "Documentation screenshots" in `e2e-tests/README.md` first: the look, the demo policy, masking, the manifest, the checks. In short, for each item below: write a capture in a `*.docs.js` spec, add an entry to `cypress/e2e/docs-screenshots/manifest.json` (with `replaces` for the old images of the page), run the folder twice and check that the second `node scripts/docs-screenshots.mjs` writes no image, open the PNGs, run `npx eslint cypress` and `node --test scripts/*.test.mjs`, and commit the tooling and the docs separately. Reuse `setUpDocsDemoPolicy`, `addVirtualUser`, `submitDemoReport`, `publishDocsDemoPolicy` and the masks of `cypress/support/docsScreenshots.js`; a state that the demo policy cannot produce needs its own fixture or API setup in `cypress/support/docsDemoPolicy.js`. After a failed run, `node scripts/docs-demo-cleanup.mjs "Docs 3.8 demo"` deletes the copies it left. When an old image is no longer used, the script lists it: delete it with `git rm` once nothing references it (the user approves deletions).

Folders in use: `00_demo_policy`, `01_schema_editor`, `02_forms`, `03_documents`, `04_schema_rules`, `05_policy_viewer`. Use `06_admin` and `07_remote` for the groups below that need them.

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
- Known residual: in some full runs `ui-formula-view-info.png` differs by two pixels at the end of the active tab bar (it did between the fresh database and the earlier one, not between two runs on the same database); find what moves it (probably the active-bar position of `p-tablist`) and neutralise it in `STILL_PAGE_CSS`.

## Captured images that need a fix

Found by looking at every image after the final check of 2026-12-03 (fresh database, two full runs, byte-identical). The images are deterministic; what they show is wrong or poor.

- `ui-read-only-default-values.png` and `ui-schema-editor-formulas-section.png` (`01_schema_editor/schema-editor.docs.js`) show the top of the field properties panel (title, key, type grid) instead of the Values block and the Formulas section that their pages describe. Probable cause, not verified yet: the frame CSS sets `overflow: visible` on every ancestor of the target (`:has([data-docs-target])` in `FRAME_CSS`), which drops the scroll position set by `scrollIntoView`, and `fitInViewport` then cuts the panel at the bottom. Capture the section itself, or keep the scroll of the panel.
- `ui-policy-more-actions-menu.png` (`01_schema_editor/policy-editor.docs.js`): the canvas theme legend popover (UI Components, Server Components, Addons…) is open in the middle of the canvas next to the More actions menu.
- `ui-geojson-dialog-manual.png` (`02_forms/geojson-field.docs.js`): the map is zoomed out to the world, so the polygon is a dot of a few pixels.
- `ui-dry-run-artifacts-view.png` (`05_policy_viewer/policy-viewer.docs.js`): the masked DIDs widen the Owner column and the table is cut at the right, so the Url column shows only "Ur".
- `ui-calc-preview-switch.png` and `ui-request-form-more-actions.png` (`02_forms`): the callout frame around the menu switch runs through the description of the item below it.
- Cut at the bottom edge: `ui-formula-editor-text.png` (the Description textarea), `ui-formula-editor-set-link.png` (the "Notes" row of the field tree), `ui-calc-preview-banner.png` (the "Monitoring sites →" link).

## Not automatable with Cypress

The header row of the Excel workbook (`import-and-export-excel-file-user-guide.md`, `set-up-repeatable-field-links.md`) and the outdated YouTube demo videos. They need a manual capture or another tool.

## Final check (step 9 of the plan; done on 2026-12-03, run it again once the captures above are done)

On a fresh database, with the services rebuilt (`npm run guardian:build`) and `000_accounts_creating` run first, run `npm run docs:screenshots` twice. Check that the second sync writes no image, that every manifest entry has a screenshot, that every `ui-` image is referenced by its page and every relative path resolves, and that the policy copies the run leaves are the published ones only.

## Test impact

None on the product tests: the documentation specs are only picked up by `cypress.docs.config.js`.
