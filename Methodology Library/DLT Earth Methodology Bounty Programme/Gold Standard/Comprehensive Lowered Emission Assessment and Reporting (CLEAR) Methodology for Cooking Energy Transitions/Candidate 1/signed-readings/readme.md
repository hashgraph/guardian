# Signed meter readings (optional)

In a CTEC project the proponent types each household's electricity into the
emission reduction form (`tec_proj_grid_h_y`, `tec_proj_offgrid_h_y`). The form
does not show a VVB which meter a number came from, or whether it changed on
the way.

This folder closes that gap for meters that sign their own readings. A script
checks every signature, looks for missing and repeated readings, and prints the
kWh arrays the form takes. The policy, its schemas and its calculation do not
change, and a project without signing meters can ignore this folder.

## What's in this folder

```text
signed-readings/
├── readme.md
├── check-readings.js      ← checks the readings and totals them per household
├── test.js                ← 21 tests, including changed, deleted and repeated readings
├── make-sample.js         ← makes the synthetic sample again, with new keys
└── sample/
    ├── devices.json       ← four meters: household, supply and public key
    └── readings.ndjson    ← 13 monthly readings per meter, one JSON object per line
```

## Try it

You need Node 18 or later, and no packages or Guardian instance.

```bash
node check-readings.js sample/devices.json sample/readings.ndjson 2027-01-01 2027-12-31
node --test test.js
```

The sample gives four households of 125,000 kWh each, the same input as the
`ctec-tracked-offgrid-electric` test case. The last test runs those totals
through the policy's own `pp_er_calcs` block and gets that case's hand-worked
ER_y, 494.0608 tCO2e.

## The reading format

| Field | What it holds |
|---|---|
| `device_id` | The meter, as listed in `devices.json` |
| `seq` | A whole number that goes up by one with every reading |
| `read_at` | The time of the reading in UTC, such as `2027-01-01T00:00:00Z` |
| `register_wh` | The meter's running total in Wh, a whole number that never goes down |
| `signature` | The meter's signature, 64 bytes in base64url without padding |

The meter signs this UTF-8 text:

```text
clear-reading/1|<device_id>|<seq>|<read_at>|<register_wh>
```

Signatures are Ed25519, or ECDSA P-256 with SHA-256 in r‖s form. Any vendor's
meter can use the format.

## What the script refuses

- a signature that does not match, or a meter that is not in the device list
- a sequence number that is missing or used twice
- a time that does not move forward, or a register that falls
- the same key on two meters
- a meter with fewer than two readings in the period, or with no reading within
  24 hours of the period's start or end (`--max-edge-hours` changes the limit)

If anything fails, it lists every problem and prints no totals. It counts only
the energy between the first and last reading inside the period.

## How a VVB can use it

1. Get the device list and compare its public keys with the installed meters.
2. Run the script on the readings for the monitoring period.
3. Compare the printed arrays with the emission reduction document.

## Limits

- **Guardian does not run this check.** It happens outside the policy, and
  nothing in the policy records that it was done.
- **A signature does not prove that a meter is accurate.** Calibration still
  applies.
- **The device list is trusted.** Someone must check that each key belongs to
  the meter in that household.
- **Times come from the meter's own clock.**
- **A replaced or reset meter needs a new `device_id`.** The old and new meters
  then each need readings near the edges of the period, so a change of meter
  partway through is refused and must be handled by hand.
- **The sample is synthetic.** No field data has been through the script.
