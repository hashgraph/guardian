# Test fixtures - Tool 05 Downward Adjustment Factor

**All data are synthetic.** They were chosen to exercise the calculation paths and do not come from a real activity. The factors of Table 3 are those published in the tool; the baseline quantities and the comparison group are invented.

Each case has an `*.input.json` (the document as submitted, without Guardian's envelope fields) and an `*.expected.json` (the same document after the calculation script). The expected files were checked against hand calculations, an independent Python implementation and, for the synthetic cases, a spreadsheet with live formulas.

## Cases

| File | Covers | Applicable DAF | Basis | Years: DAF and adjusted baseline (tCO2e) |
|---|---|---:|---|---|
| `tool05-default-table.tool` | Default value of Table 3 for Nepal (country DAF above the ambition floor), applied to the baseline emissions of 2025 to 2028 (Eq. 3); no factor before 2026 | 0.0417 | Table 3: default DAF of Nepal (Country DAF), application period 2026 to 2030 | 2025: 0, 41000; 2026: 0.0417, 49831.6; 2027: 0.0417, 58935.9292; 2028: 0.0417, 67320.575 |
| `tool05-calculated-comparison-group.tool` | Procedure of Section 5: country DAF from a 2060 target (Eq. 1), comparison group of four countries weighted by GHG emissions (Eq. 2), the higher of the two (Step 7) | 0.028243 | Calculated (Section 5): country DAF 2.56%, Ambition Floor 2.82% | 2026: 0.028243, 17491.626; 2030: 0.028243, 21767.3568 |
| `tool05-removal-floor-sector.tool` | Removal activity in Land Use and Forestry: the Absolute DAF Floor of 1.25% replaces the default of the country (Step 7.c); baseline removals adjusted upward (Eq. 4) | 0.0125 | Step 7.c: Absolute DAF Floor for the sector "Removals: Land Use and Forestry (LUF)" | 2027: 0.0125, 9720; 2029: 0.0125, 13011.03 |

## Run a fixture without Guardian

The calculation scripts in `../calculation/` are exactly the expressions embedded in the bundle. `run-fixture.js` executes one of them in an isolated context like Guardian's customLogicBlock and compares the result with the expected file. Node.js 18 or later, no dependencies.

```bash
node run-fixture.js ../calculation/calc_tool_05_daf.js tool05-default-table.tool.input.json
```

Add `--json` to print the complete calculated document.

## Run a fixture in Guardian

The tool is used inside a policy document: embed the "Tool 05 Downward Adjustment Factor" schema in the parent schema, wire the tool block between the save block and the parent calculation, and submit a document whose section of that schema has the content of the input file.
