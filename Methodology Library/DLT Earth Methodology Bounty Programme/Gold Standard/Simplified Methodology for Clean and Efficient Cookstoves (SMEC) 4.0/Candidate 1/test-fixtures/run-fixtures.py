"""Run every fixture through calculation/smec_calc.py and compare with its expected values.

Usage: python3 run-fixtures.py
"""
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "calculation"))

from smec_calc import run_fixture  # noqa: E402


def differences(result, expected, label):
    bad = []
    for key, want in expected.items():
        got = result.get(key)
        number = isinstance(want, (int, float)) and not isinstance(want, bool)
        same = abs(float(got) - want) <= 1e-9 if number and got is not None else got == want
        if not same:
            bad.append(f"{label} {key}: got {got}, expected {want}")
    return bad


failures, compared = [], 0
for path in sorted(glob.glob(os.path.join(HERE, "T*.json"))):
    with open(path, encoding="utf-8") as handle:
        fixture = json.load(handle)
    name = os.path.basename(path)[:-5]
    result = run_fixture(fixture)
    if "_years" in fixture:
        pairs = [(r, y["expected"], f"{name} {y['monitoring_period']['to'][:4]}") for r, y in zip(result, fixture["_years"])]
        total = sum(r["le_embodied_y"] for r in result)
        if abs(total - fixture["_provenance"]["expected_total_le_embodied"]) > 1e-9:
            failures.append(f"{name} total LE_embodied: got {total}")
    else:
        pairs = [(result, fixture["_provenance"]["expected_emission_reduction"], name)]
    for got, want, label in pairs:
        compared += len(want)
        failures += differences(got, want, label)

print(f"{compared} values compared")
print("\n".join(failures) if failures else "PYTHON FIXTURE CHECK: PASS")
sys.exit(1 if failures else 0)
