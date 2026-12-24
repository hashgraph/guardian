// SMEC v4.0 (GS4GG PAA M400-07, 05/05/2026) emission-reduction engine.
// Guardian customLogicBlock pp_er_calcs. Reads typed SMEC form fields on the
// Emission Reduction Document. Does not accept pre-adjusted P_b,adj / P_a,adj
// or a caller-supplied threshold flag.
//
// Equations: 1-18 of SMEC v4.0, plus SMEC 8-12, 15, 18, 22, 23.
// BE_unadj,y uses P_b,mean (Eq. 1). BE_unc,y uses P_b,adj (Eq. 4).

var MSL = { wood: 0.50, charcoal: 0.13 };
var CAP = {
  wood: { thr: 0.75, abs: 1.25 },
  charcoal: { thr: 0.20, abs: 0.40 }
};
var NCV_DEFAULT = { wood: 0.0156, charcoal: 0.0295 };
var EF_CO2 = {
  wood: 112,
  charcoal: { combustion: 112, wccf_6_1: 355.36, wccf_4_1: 236.91 }
};
var EF_NONCO2 = {
  wood: 9.46,
  charcoal: { combustion: 5.87, wccf_6_1: 89.68, wccf_4_1: 61.74 }
};
var OPTB_DISCOUNT = 0.95;
var EMEF_DEFAULT = 0.017;
var AMORTISATION_YRS = 5;
var TRUE_UP_TOLERANCE = 0.005;
var MARKET_LEAKAGE = 0.02;
var USAGE_CAP = { mandatory: 0.75, good_practice: 0.90, best_practice: 1.0 };
var MICRO_SCALE_LIMIT = 10000;
var AIF = 0.05;

function fail(msg) {
  throw new Error('SMEC calculation rejected: ' + msg);
}

function isNum(v) {
  return typeof v === 'number' && isFinite(v);
}

function requireNum(v, name) {
  var n = typeof v === 'number' ? v : Number(v);
  if (!isFinite(n)) fail(name + ' is required and must be a number');
  return n;
}

function requirePositive(v, name) {
  var n = requireNum(v, name);
  if (!(n > 0)) fail(name + ' must be greater than 0');
  return n;
}

function requireFraction(v, name) {
  var n = requireNum(v, name);
  if (n < 0 || n > 1) fail(name + ' must be between 0 and 1');
  return n;
}

function yesNo(v, name) {
  if (v === true || v === 'yes' || v === 'Yes') return true;
  if (v === false || v === 'no' || v === 'No') return false;
  fail(name + ' must be yes or no');
}

function heDefault(vintageYear) {
  if (vintageYear <= 2027) return 0.90;
  if (vintageYear <= 2029) return 0.85;
  return 0.75;
}

function vintageFromPeriod(period) {
  if (!period || !period.to) fail('monitoring_period.to is required to derive the vintage year');
  var y = Number(String(period.to).slice(0, 4));
  if (!isFinite(y) || y < 2026) fail('monitoring_period.to must contain a vintage year of 2026 or later');
  return y;
}

function emissionFactors(fuel, wccf) {
  if (fuel === 'wood') {
    return { ncv: NCV_DEFAULT.wood, ef_co2: EF_CO2.wood, ef_nonco2: EF_NONCO2.wood };
  }
  if (fuel !== 'charcoal') fail('fuel_type must be wood or charcoal');
  var key = wccf || 'combustion';
  if (!EF_CO2.charcoal[key]) fail('wccf must be combustion, wccf_6_1 or wccf_4_1 (SMEC 15)');
  return {
    ncv: NCV_DEFAULT.charcoal,
    ef_co2: EF_CO2.charcoal[key],
    ef_nonco2: EF_NONCO2.charcoal[key]
  };
}

function applyNcv(defaults, ncvEntered, justification) {
  if (ncvEntered === undefined || ncvEntered === null || ncvEntered === '') {
    return { ncv: defaults.ncv, ncv_source: 'smec_10_default' };
  }
  var ncv = requirePositive(ncvEntered, 'ncv');
  if (ncv > defaults.ncv) {
    fail('NCV may differ from the SMEC 10 default only if it is demonstrably more conservative (lower)');
  }
  if (ncv < defaults.ncv && (!justification || String(justification).trim() === '')) {
    fail('a justification is required when NCV differs from the SMEC 10 default');
  }
  return { ncv: ncv, ncv_source: ncv === defaults.ncv ? 'smec_10_default' : 'conservative_override' };
}

function baselineFuelAdjusted(opt, fuel, hnB, pbMean, pbLB90, precisionMet) {
  var pbStat;
  if (opt === 'option_b_msl' || opt === 'B') {
    var pb = MSL[fuel] * hnB;
    return {
      pbMean: pb,
      pbStat: pb,
      pbAdj: pb * OPTB_DISCOUNT,
      capApplied: false,
      thresholdExceeded: false,
      thresholdJustificationRequired: false
    };
  }
  if (opt !== 'option_a_bkpt' && opt !== 'A' && opt !== 'option_a_renewal_aif') {
    fail('baseline_option must be option_a_bkpt, option_a_renewal_aif or option_b_msl');
  }
  pbStat = precisionMet ? pbMean : requirePositive(pbLB90, 'pb_lb90');
  var pcap = CAP[fuel].abs * hnB;
  var thrExceeded = pbStat > CAP[fuel].thr * hnB;
  return {
    pbMean: pbMean,
    pbStat: pbStat,
    pbAdj: Math.min(pbStat, pcap),
    capApplied: pbStat > pcap,
    thresholdExceeded: thrExceeded,
    thresholdJustificationRequired: thrExceeded
  };
}

function activityFuelAdjusted(ppMean, ppUB90, precisionMet) {
  return precisionMet ? ppMean : requirePositive(ppUB90, 'pp_ub90_y');
}

function usageFromSurveyRows(rows, pairId) {
  var matched = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    if (!row) continue;
    if (row.pair_id && pairId && row.pair_id !== pairId) continue;
    matched.push(row);
  }
  if (!matched.length) fail('usage_survey_rows must include at least one row for the scenario pair');
  var weighted = 0;
  var weight = 0;
  var anyCap = false;
  var anyLb90 = false;
  for (var j = 0; j < matched.length; j++) {
    var row = matched[j];
    var level = row.usage_monitoring_level;
    if (!USAGE_CAP.hasOwnProperty(level)) {
      fail('usage_survey_rows.usage_monitoring_level must be mandatory, good_practice or best_practice (SMEC 18)');
    }
    var sample = requireNum(row.cohort_sample_size, 'usage_survey_rows.cohort_sample_size');
    if (sample < 50) fail('usage survey sample size must be at least 50 households per age group (SMEC 18, p. 58)');
    var precisionMet = yesNo(row.precision_90_10_met, 'usage_survey_rows.precision_90_10_met');
    var raw = precisionMet
      ? requireFraction(row.usage_rate_cohort, 'usage_survey_rows.usage_rate_cohort')
      : requireFraction(row.usage_lb90, 'usage_survey_rows.usage_lb90');
    var cap = USAGE_CAP[level];
    var claimed = Math.min(raw, cap);
    anyCap = anyCap || raw > cap;
    anyLb90 = anyLb90 || !precisionMet;
    weighted += sample * claimed;
    weight += sample;
  }
  return {
    usageStat: weighted / weight,
    usageClaimed: weighted / weight,
    usageCapApplied: anyCap,
    usageLb90Applied: anyLb90,
    usageSource: 'usage_survey_rows'
  };
}

function usageAdjusted(pair, docRows) {
  var rows = (pair.usage_survey_rows && pair.usage_survey_rows.length)
    ? pair.usage_survey_rows
    : (docRows && docRows.length ? docRows : null);
  if (rows) return usageFromSurveyRows(rows, pair.pair_id);

  var level = pair.usage_monitoring_level;
  if (!USAGE_CAP.hasOwnProperty(level)) {
    fail('usage_monitoring_level must be mandatory, good_practice or best_practice (SMEC 18)');
  }
  var sample = requireNum(pair.usage_sample_size, 'usage_sample_size');
  if (sample < 50) fail('usage survey sample size must be at least 50 households per age group (SMEC 18, p. 58)');
  var precisionMet = yesNo(pair.usage_precision_90_10_met, 'usage_precision_90_10_met');
  var raw = precisionMet
    ? requireFraction(pair.usage_rate_survey, 'usage_rate_survey')
    : requireFraction(pair.usage_lb90, 'usage_lb90');
  var cap = USAGE_CAP[level];
  var claimed = Math.min(raw, cap);
  return {
    usageStat: raw,
    usageClaimed: claimed,
    usageCapApplied: raw > cap,
    usageLb90Applied: !precisionMet,
    usageSource: 'scenario_pair'
  };
}

// Repeating rows, or the rows of an uploaded CSV table. Guardian exposes a table's rows only
// through its `table` helper, and every CSV cell is text, so blank cells are dropped here
// because Number('') would read as 0.
function tableRows(value) {
  var rows = Array.isArray(value) ? value : (value && typeof table !== 'undefined' ? table.rows(value) : []);
  rows = rows.map(function (row) {
    var clean = {};
    Object.keys(row).forEach(function (key) {
      var cell = typeof row[key] === 'string' ? row[key].trim() : row[key];
      if (cell !== '' && cell !== null && cell !== undefined) clean[key] = cell;
    });
    return clean;
  }).filter(function (row) { return Object.keys(row).length > 0; });
  return rows.length ? rows : null;
}

function consistencyCheck(doc, baseline, hnB) {
  var check = doc.baseline_consistency_check || {};
  var baselineShare = check.baseline_primary_fuel_share != null ? check.baseline_primary_fuel_share : doc.baseline_primary_fuel_share;
  var actualShare = check.actual_primary_fuel_share != null ? check.actual_primary_fuel_share : doc.actual_primary_fuel_share;
  var baselineHn = check.baseline_hn != null ? check.baseline_hn : hnB;
  var actualHn = check.actual_hn != null ? check.actual_hn : doc.actual_hn;
  if (baselineShare == null || actualShare == null || actualHn == null || actualHn === '') {
    fail('section 7.3.2 consistency check requires baseline and actual primary fuel share and the actual average household size');
  }
  baselineShare = requireFraction(baselineShare, 'baseline_primary_fuel_share');
  actualShare = requireFraction(actualShare, 'actual_primary_fuel_share');
  if (!(baselineShare > 0)) fail('baseline_primary_fuel_share must be greater than 0');
  baselineHn = requirePositive(baselineHn, 'baseline_hn');
  actualHn = requirePositive(actualHn, 'actual_hn');
  var fuelDev = actualShare < baselineShare ? (baselineShare - actualShare) / baselineShare : 0;
  var hnDev = actualHn < baselineHn ? (baselineHn - actualHn) / baselineHn : 0;
  var deviation = Math.max(fuelDev, hnDev);
  if (deviation > 0.20) {
    fail('section 7.3.2.3: consistency deviation exceeds 20%; the baseline is invalid for this cohort and a new B-KPT and survey are required');
  }
  return {
    deviation: deviation,
    material: deviation > 0,
    hnUsed: actualHn < hnB ? actualHn : hnB,
    fuelFactor: actualShare < baselineShare ? actualShare / baselineShare : 1,
    baselineShare: baselineShare,
    actualShare: actualShare,
    baselineHn: baselineHn,
    actualHn: actualHn
  };
}

function pairEmissions(n, u, pFuel, ncv, efCo2, fnrb, efNonco2) {
  return n * u * pFuel * ncv * (efCo2 * fnrb + efNonco2);
}

// Eq. 13 / Eq. 14 and the 9.2.3.2 true-up.
// upfront:  units first monitored this year, each deducted once in full.
// amortize: every unit with fewer than five yearly deductions so far, EM_EF / 5 each, so a unit
//           disseminated in any year is deducted in full after five years and not again.
// remaining: tCO2e still undeducted after this year's instalment, due when verification stops.
function embodiedLeakage(units, emef, leakagePath, creditingYear, trueUp, remaining) {
  var ef = (emef === undefined || emef === null || emef === '') ? EMEF_DEFAULT : requirePositive(emef, 'emef');
  var years = leakagePath === 'upfront' ? 1 : AMORTISATION_YRS;
  var hasRemaining = remaining !== undefined && remaining !== null && remaining !== '';
  var due = 0;
  if (trueUp) {
    if (leakagePath === 'upfront') fail('true-up applies only to the yearly deduction (Eq. 14): upfront units are already deducted in full');
    due = requireNum(remaining, 'unamortized_embodied');
    var most = units * ef * (years - 1) / years;
    var least = units * ef * Math.max(0, years - creditingYear) / years;
    if (due > most + TRUE_UP_TOLERANCE || due < least - TRUE_UP_TOLERANCE) {
      fail('unamortized_embodied must be the amount left after this year\'s instalment, between ' + round4(least) + ' and ' + round4(most) + ' tCO2e for the units entered');
    }
  } else if (hasRemaining && requireNum(remaining, 'unamortized_embodied') !== 0) {
    fail('unamortized_embodied is only deducted at the final issuance: set true_up_unamortized or clear the amount');
  }
  return { emef: ef, years: years, trueUp: due, total: units * ef / years + due };
}

function round4(x) {
  return Math.round(x * 10000) / 10000;
}

function hawthorneIndex(heOption, vintageYear, ptcM, ptcKPT) {
  if (heOption === 'option_3_dmrv') return 1.0;
  if (heOption === 'option_2_sums') {
    var kpt = requirePositive(ptcKPT, 'ptc_kpt');
    var m = requireNum(ptcM, 'ptc_m');
    if (m < 0) fail('ptc_m must be >= 0');
    return Math.min(1.0, m / kpt);
  }
  if (heOption === 'option_1_default' || !heOption) return heDefault(vintageYear);
  fail('he_option must be option_1_default, option_2_sums or option_3_dmrv');
}

function cohortWeightedMean(cohorts, stoves) {
  if (!cohorts || !cohorts.length) return null;
  var num = 0;
  var den = 0;
  for (var i = 0; i < cohorts.length; i++) {
    var c = cohorts[i];
    var n = requirePositive(c.n_operational, 'pkpt_cohorts.n_operational');
    var mean = requirePositive(c.pp_mean, 'pkpt_cohorts.pp_mean');
    num += n * mean;
    den += n;
  }
  if (Math.abs(den - stoves) > 1e-6) fail('the stoves in pkpt_cohorts must add up to N_p,y of the scenario pair (section 8.1.2.2.b)');
  return num / den;
}

function erYear(doc) {
  if (!doc) fail('emission reduction document is missing');
  if (doc.er_inputs && !doc.scenario_pairs && !doc.baseline_emissions) {
    fail('pre-adjusted er_inputs are not accepted; enter the SMEC form fields');
  }

  var period = doc.monitoring_period;
  if (period && period.from && period.to && String(period.to) < String(period.from)) {
    fail('monitoring_period.to must not be earlier than monitoring_period.from');
  }
  var vintageYear = vintageFromPeriod(period);
  var daf = requireFraction(doc.daf, 'daf');
  var baseline = doc.baseline_emissions || {};
  var project = doc.project_emissions || {};
  var hawthorne = doc.hawthorne_adjustment || {};
  var leakage = doc.leakage || {};

  var fuel = baseline.fuel_type || doc.fuel_type;
  var option = baseline.baseline_option || doc.baseline_option;
  var hnB = requirePositive(baseline.hn_b, 'hn_b');
  var consistency = consistencyCheck(doc, baseline, hnB);
  hnB = consistency.hnUsed;
  var defaults = emissionFactors(fuel, baseline.wccf || doc.wccf);
  var ncvInfo = applyNcv(defaults, doc.ncv != null ? doc.ncv : baseline.ncv, doc.ncv_justification || baseline.ncv_justification);
  var fnrb = requireFraction(doc.fnrb != null ? doc.fnrb : baseline.fnrb, 'fnrb');

  var precisionA = true;
  var pbMean;
  if (option === 'option_b_msl' || option === 'B') {
    pbMean = MSL[fuel] * hnB;
  } else if (option === 'option_a_renewal_aif') {
    // Section 17.3.3.3: carried forward from the previous crediting period, so there is no new sample to test.
    pbMean = requirePositive(baseline.pb_adj_previous, 'pb_adj_previous') * (1 - AIF);
  } else {
    precisionA = yesNo(baseline.precision_90_10_met, 'baseline precision_90_10_met');
    pbMean = requirePositive(baseline.pb_mean, 'pb_mean');
  }
  var adjB = baselineFuelAdjusted(option, fuel, hnB, pbMean, baseline.pb_lb90, precisionA);

  if (adjB.thresholdJustificationRequired) {
    var just = baseline.threshold_justification || doc.threshold_justification;
    if (!just || String(just).trim() === '') {
      fail('threshold justification is required when P_b,stat exceeds the SMEC 11 threshold');
    }
  }

  var pairs = tableRows(doc.scenario_pairs) || tableRows(doc.scenario_pair_table);
  var usageRows = tableRows(doc.usage_survey_rows) || tableRows(doc.usage_survey_table);
  if (!pairs || !pairs.length) {
    // Single-pair fallback built from the baseline and project sub-forms.
    pairs = [{
      pair_id: 'p1',
      n_p_y: project.n_p_y,
      usage_monitoring_level: project.usage_monitoring_level,
      usage_sample_size: project.usage_sample_size,
      usage_rate_survey: project.usage_rate_survey != null ? project.usage_rate_survey : project.u_p_y,
      usage_precision_90_10_met: project.usage_precision_90_10_met,
      usage_lb90: project.usage_lb90,
      pp_mean_y: project.pp_mean_y,
      pp_ub90_y: project.pp_ub90_y,
      precision_90_10_met: project.precision_90_10_met,
      stacking_nonactivity_fuel: project.stacking_nonactivity_fuel
    }];
  }

  var beUnadj = 0;
  var beUnc = 0;
  var aeY = 0;
  var pairResults = [];
  var anyUsageCap = false;
  var anyUsageLb90 = false;

  for (var i = 0; i < pairs.length; i++) {
    var pair = pairs[i];
    var n = requirePositive(pair.n_p_y, 'scenario_pairs.n_p_y');
    var usage = usageAdjusted(pair, usageRows);
    anyUsageCap = anyUsageCap || usage.usageCapApplied;
    anyUsageLb90 = anyUsageLb90 || usage.usageLb90Applied;

    var ppMean = pair.pkpt_cohorts && pair.pkpt_cohorts.length
      ? cohortWeightedMean(pair.pkpt_cohorts, n)
      : requirePositive(pair.pp_mean_y, 'pp_mean_y');
    var actPrecision = yesNo(pair.precision_90_10_met, 'activity precision_90_10_met');
    var paAdj = activityFuelAdjusted(ppMean, pair.pp_ub90_y, actPrecision);
    var stack = pair.stacking_nonactivity_fuel;
    if (stack !== undefined && stack !== null && stack !== '') {
      paAdj = paAdj + requireNum(stack, 'stacking_nonactivity_fuel');
    }

    var beU = pairEmissions(n, usage.usageClaimed, adjB.pbMean, ncvInfo.ncv, defaults.ef_co2, fnrb, defaults.ef_nonco2);
    var beC = pairEmissions(n, usage.usageClaimed, adjB.pbAdj, ncvInfo.ncv, defaults.ef_co2, fnrb, defaults.ef_nonco2);
    var ae = pairEmissions(n, usage.usageClaimed, paAdj, ncvInfo.ncv, defaults.ef_co2, fnrb, defaults.ef_nonco2);
    beUnadj += beU;
    beUnc += beC;
    aeY += ae;
    pairResults.push({
      pair_id: pair.pair_id || ('p' + (i + 1)),
      n_p_y: n,
      u_p_y: usage.usageClaimed,
      usage_stat: usage.usageStat,
      pb_mean: adjB.pbMean,
      pb_stat: adjB.pbStat,
      pb_adj: adjB.pbAdj,
      pp_mean_y: ppMean,
      pa_adj_y: paAdj,
      be_unadj_y: beU,
      be_unc_y: beC,
      ae_y: ae
    });
  }

  beUnadj = beUnadj * consistency.fuelFactor;
  beUnc = beUnc * consistency.fuelFactor;
  for (var r = 0; r < pairResults.length; r++) {
    pairResults[r].be_unadj_y = pairResults[r].be_unadj_y * consistency.fuelFactor;
    pairResults[r].be_unc_y = pairResults[r].be_unc_y * consistency.fuelFactor;
  }

  var beAdj = beUnc * (1 - daf);
  var bau = beUnc;
  var beY = Math.min(beAdj, bau);
  var deltaY = bau - beY;
  var techLife = requirePositive(leakage.tech_lifetime_yrs != null ? leakage.tech_lifetime_yrs : doc.tech_lifetime_yrs, 'tech_lifetime_yrs');
  var embodiedUnits = requireNum(leakage.embodied_units_y, 'embodied_units_y');
  if (embodiedUnits < 0 || embodiedUnits % 1 !== 0) fail('embodied_units_y must be a whole number of units, 0 or more');
  var creditingYear = requirePositive(leakage.crediting_year != null ? leakage.crediting_year : doc.crediting_year, 'crediting_year');
  var leakagePath = leakage.leakage_path || doc.leakage_path || (techLife < 5 ? 'upfront' : 'amortize');
  if (leakagePath !== 'upfront' && leakagePath !== 'amortize') fail('leakage_path must be upfront or amortize');
  if (techLife < 5 && leakagePath !== 'upfront') fail('short-lived technologies (technical life < 5 years) must use the upfront embodied deduction (Eq. 13)');
  var embodied = embodiedLeakage(embodiedUnits, leakage.emef != null ? leakage.emef : doc.emef, leakagePath, creditingYear, leakage.true_up_unamortized === true, leakage.unamortized_embodied);
  var leEmb = embodied.total;
  var leMarket = (beY - aeY) * MARKET_LEAKAGE;
  var leY = leEmb + leMarket;
  var heOption = hawthorne.he_option || doc.he_option || 'option_1_default';
  var he = hawthorneIndex(heOption, vintageYear, hawthorne.ptc_m != null ? hawthorne.ptc_m : doc.ptc_m, hawthorne.ptc_kpt != null ? hawthorne.ptc_kpt : doc.ptc_kpt);
  var erY = ((beY - aeY) * he) - leY;

  if (erY > MICRO_SCALE_LIMIT) {
    fail('ER_y exceeds the SMEC micro-scale limit of 10,000 tCO2e per year');
  }

  return {
    vintage_year: vintageYear,
    pb_mean: adjB.pbMean,
    pb_stat: adjB.pbStat,
    pb_adj: adjB.pbAdj,
    pa_adj_y: pairResults.length === 1 ? pairResults[0].pa_adj_y : null,
    ncv: ncvInfo.ncv,
    ncv_source: ncvInfo.ncv_source,
    ef_co2: defaults.ef_co2,
    ef_nonco2: defaults.ef_nonco2,
    fnrb: fnrb,
    daf: daf,
    be_unadj_y: beUnadj,
    be_unc_y: beUnc,
    be_adj_y: beAdj,
    bau_y: bau,
    be_y: beY,
    delta_y: deltaY,
    ae_y: aeY,
    embodied_units_y: embodiedUnits,
    emef_applied: embodied.emef,
    embodied_deduction_years: embodied.years,
    true_up_y: embodied.trueUp,
    le_embodied_y: leEmb,
    le_market_y: leMarket,
    le_y: leY,
    he_ind: he,
    he_source: heOption,
    er_y: erY,
    cap_applied: adjB.capApplied,
    daf_applied: daf > 0,
    threshold_exceeded: adjB.thresholdExceeded,
    threshold_justification_required: adjB.thresholdJustificationRequired,
    usage_cap_applied: anyUsageCap,
    usage_lb90_applied: anyUsageLb90,
    scenario_pair_results: pairResults,
    consistency_deviation: consistency.deviation,
    consistency_adjustment_applied: consistency.material,
    consistency_fuel_factor: consistency.fuelFactor,
    consistency_hn_used: consistency.hnUsed,
    micro_scale_ok: erY <= MICRO_SCALE_LIMIT
  };
}

function calc() {
  var credentialSubject = documents[0].document.credentialSubject;
  if (Array.isArray(credentialSubject)) credentialSubject = credentialSubject[0];
  var out = erYear(credentialSubject);
  var stored = {};
  Object.keys(out).forEach(function (key) {
    if (key !== 'scenario_pair_results' && out[key] !== null && out[key] !== undefined) stored[key] = out[key];
  });
  credentialSubject.emission_reduction = stored;
  // Guardian parses uploaded tables before this script runs, but the schema stores them as text.
  ['scenario_pair_table', 'usage_survey_table', 'kpt_measurement_table'].forEach(function (key) {
    var upload = credentialSubject[key];
    if (upload && typeof upload === 'object') credentialSubject[key] = JSON.stringify(upload);
  });
  credentialSubject.pb_stat = out.pb_stat;
  credentialSubject.pb_adj = out.pb_adj;
  if (out.pa_adj_y === null) delete credentialSubject.pa_adj_y;
  else credentialSubject.pa_adj_y = out.pa_adj_y;
  credentialSubject.vintage_year = out.vintage_year;
  // Math block sums Eq. 1, 4 and 11 from these prepared pair rows.
  credentialSubject.scenario_pair_results = {
    type: 'table',
    rows: (out.scenario_pair_results || []).map(function (row) {
      return {
        pair_id: row.pair_id,
        n_p_y: row.n_p_y,
        u_p_y: row.u_p_y,
        pb_mean: row.pb_mean,
        pb_adj: row.pb_adj,
        pa_adj_y: row.pa_adj_y,
        be_unadj_y: row.be_unadj_y,
        be_unc_y: row.be_unc_y,
        ae_y: row.ae_y
      };
    })
  };
  done(credentialSubject);
}

if (typeof documents !== 'undefined') { calc(); }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { erYear: erYear };
}
