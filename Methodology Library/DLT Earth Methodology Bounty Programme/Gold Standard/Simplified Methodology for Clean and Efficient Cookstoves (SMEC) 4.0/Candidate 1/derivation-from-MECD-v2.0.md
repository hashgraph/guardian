# Derivation from MECD v2.0

SMEC v4.0 and MECD v2.0 are sibling Gold Standard cookstove methodologies:
MECD covers metered devices (electric/fossil/renewable, three quantification
methods); SMEC covers simplified wood/charcoal projects with KPT-based
quantification. This policy was built by transforming the verified MECD v2.0
bundle (`Methodology Library/Gold Standard/Clean Cooking/Metered Energy Cooking/MECD v2.0/`),
keeping the workflow skeleton and replacing the methodology-specific parts.

## Schema diff

**Dropped** - MECD-specific:
Baseline Emissions CASE 1/2/3, Baseline Emissions Common Fields, Baseline
Emissions Technology, Project Emissions (Electric MR / Electric PDD /
Renewable / Fossil), Single Device (Electric), Daily Usage (Electric Stoves),
MECD Project Device Fuel Row.

**New** - SMEC-specific:

- `SMEC Baseline Emissions GS` - Option A/B selector (B-KPT vs MSL default),
  90/10 precision fields, cap-threshold check, suppressed-demand evidence
  (sec 7; SMEC 7, 11, 12, 13)
- `SMEC Project Emissions GS` - N_p,y, usage-survey inputs, P-KPT means with
  90/10 UB90 (sec 8; SMEC 17-20)
- `SMEC Scenario Pair GS` - one row per b/p pair; N_p,y and U_p,y entered once
- `SMEC Leakage Inputs GS` - technical lifetime, units deducted this year, Eq. 13 or Eq. 14, final true-up
- `SMEC IAP Assessment GS` (SMEC 4)
- `SMEC End-User Notification GS` - consent + carbon-title waiver (SMEC 16)
- `SMEC Hawthorne Adjustment GS` - option selector, PTC_m/PTC_KPT
  (SMEC 23; Eq. 17/18)
- `SMEC Usage Survey Row GS` - cohort-sampled annual usage (SMEC 17/18/19)

**Re-fielded in place**: `Device GS` → `SMEC Device GS` (wood/charcoal fuel
class, ISO 19867-1 thermal efficiency with 20/25/30% floors, expected
technical life SMEC 6, replacement measures).

## Engine

`pp_er_calcs` checks the typed form fields, computes the adjusted fuel values and prepares one row per scenario
pair. The math block sums those rows (Eq. 1, 4 and 11) and writes the deduction chain (Eq. 5-8, 12, 15 and 16).

## Input contract

The emission-reduction form supplies raw measurements and survey statistics.
The policy computes P_b,stat, P_b,adj, P_a,adj,y, the SMEC 18 usage cap and
the threshold flag. Pre-adjusted `er_inputs` are rejected.
