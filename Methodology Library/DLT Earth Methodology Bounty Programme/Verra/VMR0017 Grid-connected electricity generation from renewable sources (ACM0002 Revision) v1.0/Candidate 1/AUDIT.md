# Issue 7708 audit — VMR0017 v4.10.0

Reviewed file: Candidate 1 at `67740d24`. This folder replaces it.

Live dry-run: `6b315a61f9e2b61220a097d0` on Managed Guardian Service, 28 December 2026. Valid, 0 block errors. Not a mainnet transaction.

## Closed on this dry-run

| Check | Result |
| --- | --- |
| Assignment | The other VVB sees nothing. The assigned VVB keeps the report after confirmation. |
| Gate | Approve before a verification report stays unverified and mints nothing. |
| Mint | After a positive verification report, one mint of 7,188 t. |
| Overlap | A second report for the same dates is REJECTED, quantity 0, with the reason "Overlaps a monitoring period that was already approved". |
| Forms | The active forms are the VCS v5.0A templates. The old section documents and the 21 data-parameter documents are not shown. |
| Dropdowns | Technology, project type, reservoir type, operating-margin method, income class and LDC status are dropdowns. |
| Conditions | Reservoir type appears only for hydropower. Baseline alternatives appear only for retrofit, rehabilitation and replacement. Hydropower, geothermal and fuel fields on the monitoring report appear only for the matching choice. |
| Tables | Monthly meter readings, fuel consumption and BESS release events are CSV tables. |

## Screenshots

`docs/ui/01-roles.png` — the dry-run roles.
`docs/ui/02-vcs-form.png` — the VCS project description form.
`docs/ui/03-form-sections.png` — the form sections.

## Not claimed

This is not a mainnet transaction. The recording is the screenshots above and the service run. A click-by-click video of every field was not produced; the page is heavy in a headless browser.
