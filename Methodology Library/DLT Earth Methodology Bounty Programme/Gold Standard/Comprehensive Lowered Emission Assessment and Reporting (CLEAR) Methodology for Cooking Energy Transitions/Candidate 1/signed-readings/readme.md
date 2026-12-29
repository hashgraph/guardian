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
├── test.js                ← 37 tests, including changed, deleted and repeated readings
├── make-sample.js         ← makes the synthetic sample again, with new keys
└── sample/
    ├── devices.json       ← four meters: household, supply and public key (PEM, `BEGIN PUBLIC KEY`)
    └── readings.ndjson    ← 13 monthly readings per meter, one JSON object per line
```

## Try it

You need Node 18 or later (18.1 for the tests), and no packages or Guardian
instance.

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
- a sequence number that is missing between two readings, or used twice
- a time that does not move forward, or a register that falls
- the same key on two meters, however the key is encoded
- a device list entry with a private key, with anything after its one public
  key, or with an id that is not text
- a meter whose `calibration_due` date is before the end of the period, or
  before its `calibrated_at` date
- a meter with fewer than two readings in the period, or with no reading within
  24 hours of the period's start or end (`--max-edge-hours` changes the limit)

If anything fails, it lists the problems it found and prints no totals. It
counts only the energy between the first and last reading inside the period, so
up to 24 hours at each end can go uncounted. That is at most 48 hours, or about
0.55% of a 365-day period and 6.7% of a 30-day one.

The limit is on time, not on energy. The script cannot know that a first or
last reading was left out, so energy used in those hours is not counted however
much it is. When the meters read exactly at the period's start and end, as the
sample does, run with `--max-edge-hours 0` and nothing can go uncounted. The
output states the limit that was used.

## Calibration details (optional)

A device list entry can carry four more fields. The script checks their form
and refuses a meter whose stated calibration runs out before the period ends.
It does not read the certificate or work out an uncertainty, so the details
are only as good as the check a VVB makes of the certificate.

| Field | What it holds |
|---|---|
| `accuracy_class` | The meter's class, such as `IEC 62053-21 class 1` |
| `calibrated_at` | The date of the last calibration, such as `2026-11-15` |
| `calibration_due` | The date the calibration runs out |
| `cal_cert_sha256` | The SHA-256 of the calibration certificate, in lower-case hex |

## How a VVB can use it

1. Get the device list and compare it with your own record of the installed
   meters, in both directions: every key belongs to the meter in that
   household, and no installed meter is left out.
2. Check each meter's `household_id` and `supply` in the list. Neither is
   signed, and `supply` decides whether a household's energy counts as grid or
   off-grid.
3. Run the script yourself on the readings for the monitoring period, with the
   edge limit you accept.
4. Compare the printed arrays with the emission reduction document.
5. Check the document's other energy inputs. The arrays are not the only way
   in: if a project fuel carries its own `tec_proj_j_y`, the policy uses that
   value and not the arrays. It should be empty or agree with them.

## Limits

- **Guardian does not run this check.** It happens outside the policy, and
  nothing in the policy records that it was done.
- **A signature does not prove that a meter is accurate.** It shows which meter
  sent a reading and that the reading did not change. See the next section.
- **The device list is trusted.** Someone must check that each key belongs to
  the meter in that household. The script cannot see a meter that was left out
  of the list together with its readings.
- **Times come from the meter's own clock.**
- **A replaced or reset meter needs a new `device_id`.** The old and new meters
  then each need readings near the edges of the period, so a change of meter
  partway through is refused and must be handled by hand.
- **The sample is synthetic.** No field data has been through the script.

## Accuracy and uncertainty

The script gives one total per household and supply, and no uncertainty. A VVB
that needs one can build it from the calibration details and the standards
below. Three things are worth keeping apart:

- Each total is the difference between two register readings, so its
  uncertainty comes from those two readings. Readings in between do not
  reduce it.
- An error that meters share, such as one calibration offset across a batch,
  does not average out when households are added up.
- Uncounted hours at the edges of the period are a gap in coverage, not a
  measurement error. Bound them with `--max-edge-hours`.

Where to look these up:

- [JCGM 100:2008](https://www.bipm.org/en/doi/10.59161/jcgm100-2008e), the Guide
  to the expression of uncertainty in measurement (GUM), free from BIPM. The
  [JCGM publications page](https://www.bipm.org/en/committees/jc/jcgm/publications)
  has its supplements, including JCGM 101:2008 on the Monte Carlo method.
- The [NIST Uncertainty Machine](https://uncertainty.nist.gov/), a free tool
  that applies both.
- [ISO/IEC 17025:2017](https://www.iso.org/standard/66912.html), for the
  competence of calibration laboratories.
- [IEC 62053-21:2020](https://webstore.iec.ch/en/publication/28660), static
  meters for AC active energy, classes 0,5, 1 and 2.
- [IEC 62053-41:2021](https://webstore.iec.ch/en/publication/32643), static
  meters for DC energy, classes 0,5 and 1.

The two IEC standards cover type tests of a meter design. They do not give the
uncertainty of one installed meter.
