#!/usr/bin/env python3
"""Independent SMEC v4.0 Eq. 1-18 reference, written from the PDF text.

Used to check the Guardian engine and to produce fixture expected values.
"""
from __future__ import annotations

import copy
import json
import sys

MSL = {"wood": 0.50, "charcoal": 0.13}
CAP = {"wood": {"thr": 0.75, "abs": 1.25}, "charcoal": {"thr": 0.20, "abs": 0.40}}
NCV_DEFAULT = {"wood": 0.0156, "charcoal": 0.0295}
EF_CO2 = {
    "wood": 112.0,
    "charcoal": {"combustion": 112.0, "wccf_6_1": 355.36, "wccf_4_1": 236.91},
}
EF_NONCO2 = {
    "wood": 9.46,
    "charcoal": {"combustion": 5.87, "wccf_6_1": 89.68, "wccf_4_1": 61.74},
}
USAGE_CAP = {"mandatory": 0.75, "good_practice": 0.90, "best_practice": 1.0}


class SmecError(ValueError):
    pass


def _num(v, name):
    try:
        n = float(v)
    except (TypeError, ValueError):
        raise SmecError(f"{name} is required and must be a number")
    if n != n:
        raise SmecError(f"{name} is required and must be a number")
    return n


def _pos(v, name):
    n = _num(v, name)
    if not n > 0:
        raise SmecError(f"{name} must be greater than 0")
    return n


def _frac(v, name):
    n = _num(v, name)
    if n < 0 or n > 1:
        raise SmecError(f"{name} must be between 0 and 1")
    return n


def _yes(v, name):
    if v in (True, "yes", "Yes"):
        return True
    if v in (False, "no", "No"):
        return False
    raise SmecError(f"{name} must be yes or no")


def he_default(year: int) -> float:
    if year <= 2027:
        return 0.90
    if year <= 2029:
        return 0.85
    return 0.75


def vintage_from_period(period) -> int:
    if not period or not period.get("to"):
        raise SmecError("monitoring_period.to is required")
    year = int(str(period["to"])[:4])
    if year < 2026:
        raise SmecError("vintage year must be 2026 or later")
    return year


def factors(fuel, wccf):
    if fuel == "wood":
        return NCV_DEFAULT["wood"], EF_CO2["wood"], EF_NONCO2["wood"]
    if fuel != "charcoal":
        raise SmecError("fuel_type must be wood or charcoal")
    key = wccf or "combustion"
    if key not in EF_CO2["charcoal"]:
        raise SmecError("invalid WCCF choice")
    return NCV_DEFAULT["charcoal"], EF_CO2["charcoal"][key], EF_NONCO2["charcoal"][key]


def apply_ncv(default, entered, justification):
    if entered in (None, ""):
        return default, "smec_10_default"
    ncv = _pos(entered, "ncv")
    if ncv > default:
        raise SmecError("NCV override must be more conservative than the SMEC 10 default")
    if ncv < default and not str(justification or "").strip():
        raise SmecError("NCV justification required")
    return ncv, "smec_10_default" if ncv == default else "conservative_override"


def baseline_adjusted(option, fuel, hn_b, pb_mean, pb_lb90, precision_met):
    if option in ("option_b_msl", "B"):
        pb = MSL[fuel] * hn_b
        return {
            "pb_mean": pb,
            "pb_stat": pb,
            "pb_adj": pb * 0.95,
            "cap_applied": False,
            "threshold_exceeded": False,
        }
    if option not in ("option_a_bkpt", "A", "option_a_renewal_aif"):
        raise SmecError("invalid baseline option")
    pb_stat = pb_mean if precision_met else _pos(pb_lb90, "pb_lb90")
    pcap = CAP[fuel]["abs"] * hn_b
    thr = pb_stat > CAP[fuel]["thr"] * hn_b
    return {
        "pb_mean": pb_mean,
        "pb_stat": pb_stat,
        "pb_adj": min(pb_stat, pcap),
        "cap_applied": pb_stat > pcap,
        "threshold_exceeded": thr,
    }


def usage_from_survey_rows(rows, pair_id):
    matched = [row for row in rows if row and (not row.get("pair_id") or not pair_id or row.get("pair_id") == pair_id)]
    if not matched:
        raise SmecError("usage_survey_rows must include at least one row for the scenario pair")
    weighted = 0.0
    weight = 0.0
    any_cap = False
    any_lb90 = False
    for row in matched:
        level = row.get("usage_monitoring_level")
        if level not in USAGE_CAP:
            raise SmecError("invalid usage monitoring level")
        sample = _num(row.get("cohort_sample_size"), "cohort_sample_size")
        if sample < 50:
            raise SmecError("usage sample size must be at least 50")
        precision = _yes(row.get("precision_90_10_met"), "precision_90_10_met")
        raw = _frac(row.get("usage_rate_cohort") if precision else row.get("usage_lb90"),
                    "usage_rate_cohort" if precision else "usage_lb90")
        claimed = min(raw, USAGE_CAP[level])
        any_cap = any_cap or raw > USAGE_CAP[level]
        any_lb90 = any_lb90 or (not precision)
        weighted += sample * claimed
        weight += sample
    return weighted / weight, any_cap, any_lb90


def usage_adjusted(pair, doc_rows=None):
    rows = pair.get("usage_survey_rows") or doc_rows
    if rows:
        return usage_from_survey_rows(rows, pair.get("pair_id"))
    level = pair.get("usage_monitoring_level")
    if level not in USAGE_CAP:
        raise SmecError("invalid usage monitoring level")
    if _num(pair.get("usage_sample_size"), "usage_sample_size") < 50:
        raise SmecError("usage sample size must be at least 50")
    precision = _yes(pair.get("usage_precision_90_10_met"), "usage_precision_90_10_met")
    raw = _frac(pair.get("usage_rate_survey") if precision else pair.get("usage_lb90"),
                "usage_rate_survey" if precision else "usage_lb90")
    cap = USAGE_CAP[level]
    return min(raw, cap), raw > cap, (not precision)


def kernel(n, u, p, ncv, ef_co2, fnrb, ef_nonco2):
    return n * u * p * ncv * (ef_co2 * fnrb + ef_nonco2)


def embodied(units, emef, path, year, true_up, remaining):
    """Eq. 13 / 14 and the 9.2.3.2 true-up.

    upfront:  `units` are the units in their first monitoring period; each is deducted once.
    amortize: `units` are all units with fewer than five earlier yearly deductions, whatever
    year they were disseminated; each is deducted EM_EF / 5 for five years, then no more.
    `remaining` is what is still undeducted after this year's instalment, due at final issuance.
    """
    ef = 0.017 if emef in (None, "") else _pos(emef, "emef")
    years = 1 if path == "upfront" else 5
    due = 0.0
    if true_up:
        if path == "upfront":
            raise SmecError("true-up applies only to the yearly deduction (Eq. 14)")
        due = _num(remaining, "unamortized_embodied")
        most = units * ef * 4 / 5
        least = units * ef * max(0, 5 - year) / 5
        if not least - 0.005 <= due <= most + 0.005:
            raise SmecError(f"unamortized_embodied must be between {least:.4f} and {most:.4f}")
    elif remaining not in (None, "") and _num(remaining, "unamortized_embodied") != 0:
        raise SmecError("unamortized_embodied is only deducted at the final issuance")
    return ef, years, due, units * ef / years + due


def hawthorne(option, year, ptc_m, ptc_kpt):
    if option == "option_3_dmrv":
        return 1.0
    if option == "option_2_sums":
        kpt = _pos(ptc_kpt, "ptc_kpt")
        m = _num(ptc_m, "ptc_m")
        if m < 0:
            raise SmecError("ptc_m must be >= 0")
        return min(1.0, m / kpt)
    if option in ("option_1_default", None, ""):
        return he_default(year)
    raise SmecError("invalid HE option")


def table_rows(value):
    if not value:
        return None
    if isinstance(value, list) and value:
        return value
    if isinstance(value, dict) and isinstance(value.get("rows"), list) and value["rows"]:
        return value["rows"]
    return None


def consistency_check(doc, hn_b):
    check = doc.get("baseline_consistency_check") or {}
    baseline_share = check.get("baseline_primary_fuel_share", doc.get("baseline_primary_fuel_share"))
    actual_share = check.get("actual_primary_fuel_share", doc.get("actual_primary_fuel_share"))
    baseline_hn = check.get("baseline_hn", hn_b)
    actual_hn = check.get("actual_hn", doc.get("actual_hn"))
    if baseline_share is None or actual_share is None or actual_hn is None or actual_hn == "":
        raise SmecError("section 7.3.2 consistency check requires baseline and actual primary fuel share and actual household size")
    baseline_share = _frac(baseline_share, "baseline_primary_fuel_share")
    actual_share = _frac(actual_share, "actual_primary_fuel_share")
    if not baseline_share > 0:
        raise SmecError("baseline_primary_fuel_share must be greater than 0")
    baseline_hn = _pos(baseline_hn, "baseline_hn")
    actual_hn = _pos(actual_hn, "actual_hn")
    fuel_dev = (baseline_share - actual_share) / baseline_share if actual_share < baseline_share else 0.0
    hn_dev = (baseline_hn - actual_hn) / baseline_hn if actual_hn < baseline_hn else 0.0
    deviation = max(fuel_dev, hn_dev)
    if deviation > 0.20:
        raise SmecError("section 7.3.2.3: consistency deviation exceeds 20%")
    return {
        "deviation": deviation,
        "material": deviation > 0,
        "hn_used": actual_hn if actual_hn < hn_b else hn_b,
        "fuel_factor": actual_share / baseline_share if actual_share < baseline_share else 1.0,
    }


def cohort_mean(cohorts, stoves):
    num = den = 0.0
    for c in cohorts:
        n = _pos(c.get("n_operational"), "n_operational")
        num += n * _pos(c.get("pp_mean"), "pp_mean")
        den += n
    if abs(den - stoves) > 1e-6:
        raise SmecError("cohort stoves must add up to N_p,y")
    return num / den


def er_year(doc: dict) -> dict:
    if doc.get("er_inputs") and not doc.get("scenario_pairs") and not doc.get("baseline_emissions"):
        raise SmecError("pre-adjusted er_inputs are not accepted")
    period = doc.get("monitoring_period") or {}
    if period.get("from") and period.get("to") and str(period["to"]) < str(period["from"]):
        raise SmecError("monitoring_period.to must not be earlier than monitoring_period.from")
    year = vintage_from_period(doc.get("monitoring_period"))
    daf = _frac(doc.get("daf"), "daf")
    baseline = doc.get("baseline_emissions") or {}
    project = doc.get("project_emissions") or {}
    haw = doc.get("hawthorne_adjustment") or {}
    leak = doc.get("leakage") or {}
    fuel = baseline.get("fuel_type") or doc.get("fuel_type")
    option = baseline.get("baseline_option") or doc.get("baseline_option")
    hn_b = _pos(baseline.get("hn_b"), "hn_b")
    consistency = consistency_check(doc, hn_b)
    hn_b = consistency["hn_used"]
    ncv_def, ef_co2, ef_non = factors(fuel, baseline.get("wccf") or doc.get("wccf"))
    ncv, ncv_source = apply_ncv(ncv_def, doc.get("ncv", baseline.get("ncv")),
                                doc.get("ncv_justification") or baseline.get("ncv_justification"))
    fnrb = _frac(doc.get("fnrb", baseline.get("fnrb")), "fnrb")
    precision_a = True
    if option in ("option_b_msl", "B"):
        pb_mean = MSL[fuel] * hn_b
    elif option == "option_a_renewal_aif":  # section 17.3.3.3
        pb_mean = _pos(baseline.get("pb_adj_previous"), "pb_adj_previous") * (1 - 0.05)
    else:
        precision_a = _yes(baseline.get("precision_90_10_met"), "baseline precision")
        pb_mean = _pos(baseline.get("pb_mean"), "pb_mean")
    adj = baseline_adjusted(option, fuel, hn_b, pb_mean, baseline.get("pb_lb90"), precision_a)
    if adj["threshold_exceeded"] and not str(baseline.get("threshold_justification") or doc.get("threshold_justification") or "").strip():
        raise SmecError("threshold justification required")

    if not doc.get("usage_survey_rows"):
        usage_table = table_rows(doc.get("usage_survey_table"))
        if usage_table:
            doc = dict(doc)
            doc["usage_survey_rows"] = usage_table
    pairs = table_rows(doc.get("scenario_pairs")) or table_rows(doc.get("scenario_pair_table")) or [{
        "pair_id": "p1",
        "n_p_y": project.get("n_p_y"),
        "usage_monitoring_level": project.get("usage_monitoring_level"),
        "usage_sample_size": project.get("usage_sample_size"),
        "usage_rate_survey": project.get("usage_rate_survey", project.get("u_p_y")),
        "usage_precision_90_10_met": project.get("usage_precision_90_10_met"),
        "usage_lb90": project.get("usage_lb90"),
        "pp_mean_y": project.get("pp_mean_y"),
        "pp_ub90_y": project.get("pp_ub90_y"),
        "precision_90_10_met": project.get("precision_90_10_met"),
        "stacking_nonactivity_fuel": project.get("stacking_nonactivity_fuel"),
    }]

    be_unadj = be_unc = ae = 0.0
    pair_results = []
    usage_cap = usage_lb = False
    for i, pair in enumerate(pairs):
        n = _pos(pair.get("n_p_y"), "n_p_y")
        u, cap_applied, lb_applied = usage_adjusted(pair, doc.get("usage_survey_rows"))
        usage_cap = usage_cap or cap_applied
        usage_lb = usage_lb or lb_applied
        pp_mean = cohort_mean(pair["pkpt_cohorts"], n) if pair.get("pkpt_cohorts") else _pos(pair.get("pp_mean_y"), "pp_mean_y")
        act_prec = _yes(pair.get("precision_90_10_met"), "activity precision")
        pa = pp_mean if act_prec else _pos(pair.get("pp_ub90_y"), "pp_ub90_y")
        stack = pair.get("stacking_nonactivity_fuel")
        if stack not in (None, ""):
            pa += _num(stack, "stacking_nonactivity_fuel")
        be_u = kernel(n, u, adj["pb_mean"], ncv, ef_co2, fnrb, ef_non)
        be_c = kernel(n, u, adj["pb_adj"], ncv, ef_co2, fnrb, ef_non)
        ae_p = kernel(n, u, pa, ncv, ef_co2, fnrb, ef_non)
        be_unadj += be_u
        be_unc += be_c
        ae += ae_p
        pair_results.append({
            "pair_id": pair.get("pair_id") or f"p{i+1}",
            "n_p_y": n, "u_p_y": u, "pb_mean": adj["pb_mean"], "pb_stat": adj["pb_stat"],
            "pb_adj": adj["pb_adj"], "pp_mean_y": pp_mean, "pa_adj_y": pa,
            "be_unadj_y": be_u, "be_unc_y": be_c, "ae_y": ae_p,
        })

    be_unadj *= consistency["fuel_factor"]
    be_unc *= consistency["fuel_factor"]
    for row in pair_results:
        row["be_unadj_y"] *= consistency["fuel_factor"]
        row["be_unc_y"] *= consistency["fuel_factor"]

    be_adj = be_unc * (1 - daf)
    bau = be_unc
    be_y = min(be_adj, bau)
    life = _pos(leak.get("tech_lifetime_yrs", doc.get("tech_lifetime_yrs")), "tech_lifetime_yrs")
    units = _num(leak.get("embodied_units_y"), "embodied_units_y")
    if units < 0 or units % 1:
        raise SmecError("embodied_units_y must be a whole number of units, 0 or more")
    crediting_year = _pos(leak.get("crediting_year", doc.get("crediting_year")), "crediting_year")
    path = leak.get("leakage_path") or doc.get("leakage_path") or ("upfront" if life < 5 else "amortize")
    if life < 5 and path != "upfront":
        raise SmecError("short-lived technologies must use upfront embodied deduction")
    emef, emb_years, true_up, le_emb = embodied(
        units, leak.get("emef", doc.get("emef")), path, crediting_year,
        leak.get("true_up_unamortized") is True, leak.get("unamortized_embodied"))
    le_market = (be_y - ae) * 0.02
    le_y = le_emb + le_market
    he_option = haw.get("he_option") or doc.get("he_option") or "option_1_default"
    he = hawthorne(he_option, year, haw.get("ptc_m", doc.get("ptc_m")), haw.get("ptc_kpt", doc.get("ptc_kpt")))
    er = ((be_y - ae) * he) - le_y
    if er > 10000:
        raise SmecError("ER_y exceeds 10,000 tCO2e micro-scale limit")
    return {
        "vintage_year": year,
        "pb_mean": adj["pb_mean"],
        "pb_stat": adj["pb_stat"],
        "pb_adj": adj["pb_adj"],
        "pa_adj_y": pair_results[0]["pa_adj_y"] if len(pair_results) == 1 else None,
        "ncv": ncv,
        "ncv_source": ncv_source,
        "ef_co2": ef_co2,
        "ef_nonco2": ef_non,
        "fnrb": fnrb,
        "daf": daf,
        "be_unadj_y": be_unadj,
        "be_unc_y": be_unc,
        "be_adj_y": be_adj,
        "bau_y": bau,
        "be_y": be_y,
        "delta_y": bau - be_y,
        "ae_y": ae,
        "embodied_units_y": units,
        "emef_applied": emef,
        "embodied_deduction_years": emb_years,
        "true_up_y": true_up,
        "le_embodied_y": le_emb,
        "le_market_y": le_market,
        "le_y": le_y,
        "he_ind": he,
        "he_source": he_option,
        "er_y": er,
        "cap_applied": adj["cap_applied"],
        "daf_applied": daf > 0,
        "threshold_exceeded": adj["threshold_exceeded"],
        "threshold_justification_required": adj["threshold_exceeded"],
        "usage_cap_applied": usage_cap,
        "usage_lb90_applied": usage_lb,
        "scenario_pair_results": pair_results,
        "consistency_deviation": consistency["deviation"],
        "consistency_adjustment_applied": consistency["material"],
        "consistency_fuel_factor": consistency["fuel_factor"],
        "consistency_hn_used": consistency["hn_used"],
        "micro_scale_ok": er <= 10000,
    }


def run_fixture(doc: dict):
    """One result, or one per monitoring year when the fixture has `_years` (T16, T17)."""
    doc = {k: v for k, v in doc.items() if k != "_provenance"}
    years = doc.pop("_years", None)
    if not years:
        return er_year(doc)
    results = []
    for y in years:
        d = copy.deepcopy(doc)
        d["monitoring_period"] = y["monitoring_period"]
        d["scenario_pairs"][0]["n_p_y"] = y["n_p_y"]
        d["leakage"].update(y["leakage"])
        results.append(er_year(d))
    return results


if __name__ == "__main__":
    print(json.dumps(run_fixture(json.load(open(sys.argv[1]))), indent=2))
