# Test fixtures - Tool 07 D-SMART

**All data are synthetic.** They were chosen to exercise the calculation paths and do not come from a real activity. The Downward Adjustment Factors are those of GS4GG Tool 05 for the host country named in each case; the country is named only to take a factor from the tool. The fNRB values are placeholders, not MoFuSS values.

Each case has an `*.input.json` (the document as submitted, without Guardian's envelope fields) and an `*.expected.json` (the same document after the calculation script). The expected files were checked against hand calculations, an independent Python implementation and, for the synthetic cases, a spreadsheet with live formulas.

## Cases

| File | Covers | N (days) | OR | CE_KPT | CE_p,y | U_p,y | HE_ind |
|---|---|---:|---:|---:|---:|---:|---:|
| `tool07-full-application.tool` | Full application with household-level BFT/PFT records, ownership survey and two CSM age cohorts | 3751000 | 0.971428571 | 2.072541956 | 1.768571429 | 0.828953456 | 1 |

## Run a fixture without Guardian

The calculation scripts in `../calculation/` are exactly the expressions embedded in the bundle. `run-fixture.js` executes one of them in an isolated context like Guardian's customLogicBlock and compares the result with the expected file. Node.js 18 or later, no dependencies.

```bash
node run-fixture.js ../calculation/calc_tool_07_dsmart.js tool07-full-application.tool.input.json
```

Add `--json` to print the complete calculated document.

## Run a fixture in Guardian

The tool is used inside a policy document: embed the "Tool 07 D-SMART" schema in the parent schema, wire the tool block between the save block and the parent calculation, and submit a document whose section of that schema has the content of the input file.
