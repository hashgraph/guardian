# Test fixtures - Tool 06 Common Practice Analysis

**All data are synthetic.** They were chosen to exercise the calculation paths and do not come from a real activity. The market figures are invented.

Each case has an `*.input.json` (the document as submitted, without Guardian's envelope fields) and an `*.expected.json` (the same document after the calculation script). The expected files were checked against hand calculations, an independent Python implementation and, for the synthetic cases, a spreadsheet with live formulas.

## Cases

| File | Covers | F | F_max | Threshold from | Conclusion | Calculation valid |
|---|---|---:|---:|---|---|---|
| `tool06-stepwise-stock-ldc.tool` | Stepwise analysis, stock-based, TMC-2 in an LDC: F = 11.6% against F_max = 15% of Table 3; not common practice | 0.116 | 0.15 | Table 3 (stock-based), TMC-2, LDCs and SIDS | Not common practice | Yes |
| `tool06-flow-common-practice.tool` | Stepwise analysis, flow-based over three years, TMC-3 in another country: F = 27.5% against F_max = 25% of Table 4; common practice, not additional | 0.275 | 0.25 | Table 4 (flow-based), TMC-3, other countries | Common practice: not additional | No |
| `tool06-methodology-level.tool` | Methodology-level analysis (Section 5.3): activity within the scope, submitted within the three-year validity; no stepwise analysis | 0.031 | 0.1 | Methodology-level analysis | Not common practice: valid methodology-level analysis with F below F_max (Section 5.3.4) | Yes |
| `tool06-deemed-additionality.tool` | Deemed additionality (Section 5.4): TMC-1 technology classified by the methodology, micro-scale activity | — | — | — | Deemed additional: TMC-1 technology at small or micro scale (Section 5.4); no stepwise analysis required | Yes |

A case that ends in "common practice" carries a blocking error by design: the activity is not additional.

## Run a fixture without Guardian

The calculation scripts in `../calculation/` are exactly the expressions embedded in the bundle. `run-fixture.js` executes one of them in an isolated context like Guardian's customLogicBlock and compares the result with the expected file. Node.js 18 or later, no dependencies.

```bash
node run-fixture.js ../calculation/calc_tool_06_common_practice.js tool06-stepwise-stock-ldc.tool.input.json
```

Add `--json` to print the complete calculated document.

## Run a fixture in Guardian

The tool is used inside a policy document: embed the "Tool 06 Common Practice Analysis" schema in the parent schema, wire the tool block between the save block and the parent calculation, and submit a document whose section of that schema has the content of the input file.
