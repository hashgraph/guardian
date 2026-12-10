// =============================================================================
// GS4GG Methodology Tool 06 Common Practice Analysis V1.0 - tool calculation
// Part of the Guardian policy published at https://github.com/Climate-Solutions/RECH_v5-Tool7
// Generated file: the same script runs inside the policy bundle.
// =============================================================================
// =============================================================================
// Common helpers shared by the RECH v5.0 and Tool 07 (D-SMART) calculators.
//
// These files are plain scripts (function declarations only, no imports) so
// that the build can concatenate them into a Guardian customLogicBlock
// expression, which runs in a restricted V8 context (no require, no eval).
// =============================================================================

var ENGINE_VERSION = '1.12.0';

/** True for a finite number. */
function isNum(v) {
    return typeof v === 'number' && isFinite(v);
}

/** Coerce to a finite number, or return `fallback` (default: undefined). */
function num(v, fallback) {
    if (isNum(v)) {
        return v;
    }
    if (typeof v === 'string' && v.trim() !== '') {
        var parsed = Number(v);
        if (isFinite(parsed)) {
            return parsed;
        }
    }
    return fallback;
}

/** Always return an array (Guardian delivers single-item arrays as arrays, but be defensive). */
function arr(v) {
    if (Array.isArray(v)) {
        return v;
    }
    if (v === undefined || v === null) {
        return [];
    }
    return [v];
}

/** Round half away from zero to `dp` decimals; non-numbers pass through as undefined. */
function roundTo(v, dp) {
    if (!isNum(v)) {
        return undefined;
    }
    var f = Math.pow(10, dp);
    var r = Math.round(Math.abs(v) * f + 1e-9) / f;
    return v < 0 ? -r : r;
}

/** Case/space-insensitive "starts with" used to read enum codes such as "A - ...". */
function enumIs(value, code) {
    if (typeof value !== 'string') {
        return false;
    }
    return value.trim().toUpperCase().indexOf(String(code).toUpperCase()) === 0;
}

/** Truthy check tolerant of the ways a yes/no answer reaches a script. */
function isYes(v) {
    if (v === true) {
        return true;
    }
    if (typeof v === 'string') {
        var s = v.trim().toLowerCase();
        return s === 'yes' || s === 'true' || s === 'y';
    }
    return false;
}

/** Parse 'YYYY-MM-DD' (or any ISO date-time) to a UTC day number (days since epoch). */
function dayNumber(value) {
    if (value === undefined || value === null || value === '') {
        return undefined;
    }
    var s = String(value);
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    var ms;
    if (m) {
        ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    } else {
        ms = new Date(s).getTime();
    }
    if (!isFinite(ms)) {
        return undefined;
    }
    return Math.floor(ms / 86400000);
}

/** Calendar year of a date string. */
function yearOf(value) {
    var m = /^(\d{4})-/.exec(String(value || ''));
    if (m) {
        return Number(m[1]);
    }
    var d = new Date(value);
    return isFinite(d.getTime()) ? d.getUTCFullYear() : undefined;
}

/** Collects human-readable calculation notes, warnings and errors for the VVB. */
function makeLog() {
    // approvals: requests that the VVB has to approve explicitly (decisions A18 and A19)
    var log = { notes: [], warnings: [], errors: [], approvals: [] };
    log.approval = function (msg) { log.approvals.push(msg); };
    log.note = function (msg) { log.notes.push(msg); };
    log.warn = function (msg) { log.warnings.push(msg); };
    log.error = function (msg) { log.errors.push(msg); };
    return log;
}

/** Prefix every message of a child log and append it to a parent log. */
function mergeLog(parent, child, prefix) {
    var i;
    for (i = 0; i < child.notes.length; i++) { parent.notes.push(prefix + child.notes[i]); }
    for (i = 0; i < child.warnings.length; i++) { parent.warnings.push(prefix + child.warnings[i]); }
    for (i = 0; i < child.errors.length; i++) { parent.errors.push(prefix + child.errors[i]); }
    if (child.approvals && parent.approvals) {
        for (i = 0; i < child.approvals.length; i++) { parent.approvals.push(prefix + child.approvals[i]); }
    }
}

/** Remove duplicate messages while keeping the first occurrence order. */
function uniqueMessages(list) {
    var seen = {};
    var out = [];
    for (var i = 0; i < list.length; i++) {
        if (!seen[list[i]]) {
            seen[list[i]] = true;
            out.push(list[i]);
        }
    }
    return out;
}

/**
 * Sections of the design document and of the monitoring report. In Guardian the general
 * fields of these documents are grouped into sub-documents so that the form shows them as
 * named sections. The calculators work on a flat view of the document.
 */
var DOCUMENT_SECTIONS = ['key_information', 'report_information', 'adjustment_options', 'monitoring_and_other', 'quality_and_evidence'];

/**
 * Runs a calculator on a document whose general fields are grouped into sections.
 * The calculator sees the section fields as if they were fields of the document itself and
 * writes its results onto that view; the results are then copied to the document. Section
 * contents are never changed and no sub-document is created (Guardian only accepts nested
 * documents that a form created). A document without sections is calculated as it is.
 */
function calculateWithSections(doc, calculate) {
    var view = {};
    var sectionField = {};
    var grouped = false;
    var key;
    var s;
    for (key in doc) {
        if (Object.prototype.hasOwnProperty.call(doc, key)) { view[key] = doc[key]; }
    }
    for (s = 0; s < DOCUMENT_SECTIONS.length; s++) {
        var section = doc[DOCUMENT_SECTIONS[s]];
        if (section !== null && typeof section === 'object' && !Array.isArray(section)) {
            grouped = true;
            delete view[DOCUMENT_SECTIONS[s]];
            for (key in section) {
                if (Object.prototype.hasOwnProperty.call(section, key) && key !== 'type' && key !== '@context') {
                    view[key] = section[key];
                    sectionField[key] = true;
                }
            }
        }
    }
    if (!grouped) {
        return calculate(doc);
    }
    var result = calculate(view);
    for (key in result) {
        if (Object.prototype.hasOwnProperty.call(result, key) && !sectionField[key]) { doc[key] = result[key]; }
    }
    return doc;
}

/**
 * Recursively drop undefined, null and non-finite numeric properties so that the
 * result is a clean JSON document that validates against the output schema.
 */
function pruneDocument(value) {
    if (Array.isArray(value)) {
        var list = [];
        for (var i = 0; i < value.length; i++) {
            var item = pruneDocument(value[i]);
            if (item !== undefined) { list.push(item); }
        }
        return list;
    }
    if (value !== null && typeof value === 'object') {
        var out = {};
        for (var key in value) {
            if (Object.prototype.hasOwnProperty.call(value, key)) {
                var v = pruneDocument(value[key]);
                if (v !== undefined) { out[key] = v; }
            }
        }
        return out;
    }
    if (value === null || value === undefined) {
        return undefined;
    }
    if (typeof value === 'number' && !isFinite(value)) {
        return undefined;
    }
    return value;
}

/** Write the collected messages to the document in the standard output fields. */
function writeLog(doc, log) {
    doc.calculation_errors = uniqueMessages(log.errors);
    doc.calculation_warnings = uniqueMessages(log.warnings);
    doc.calculation_notes = uniqueMessages(log.notes);
}

// =============================================================================
// Enumerations shared by the schemas (drop-down options) and the calculators.
//
// The calculators never compare full strings: each option starts with a short
// stable code and is decoded by the *Code() helpers below, so option wording
// can be edited in the schema without breaking the calculation.
// =============================================================================

var ENUMS = {
    YES_NO: ['Yes', 'No'],

    SCALE: [
        'Micro scale (<= 10,000 tCO2e per year)',
        'Small scale (<= 180 GWhth per year energy savings)',
        'Large scale (> 180 GWhth per year energy savings)'
    ],

    END_USER_TYPE: ['Household', 'Institutional', 'Commercial', 'Industrial'],

    TECHNOLOGY: [
        'Improved biomass cookstove',
        'Oven, dryer or space heater (non-solar)',
        'Water heater (non-solar)',
        'Heat retention cooker',
        'Solar technology (oven, dryer, space heater, water heater, cooker)',
        'Improved application of technologies (practice only)',
        'Improved fossil fuel cookstove (grandfathered, design certification submitted before 07/10/2021)'
    ],

    INTERVENTION_TYPE: [
        'Type A - Efficiency improvement, KPT baseline (Option A)',
        'Type B - Efficiency improvement, default or MSL baseline (Option B or C)',
        'Type C - Fuel switch, KPT baseline (Option A)'
    ],

    BASELINE_OPTION: [
        'Option A - Historical consumption (Baseline KPT)',
        'Option B - Default consumption (micro/small scale, woody biomass)',
        'Option C - Suppressed demand (Minimum Service Level)',
        'Renewal fallback - Carry-forward of previous P_b,adj with Autonomous Improvement Factor (Section 17.3.5.2)'
    ],

    FUEL_TYPE: [
        'Wood (fuelwood)',
        'Charcoal',
        'Other biomass (e.g. agricultural residues, dung, pellets, briquettes)',
        'Fossil fuel (e.g. LPG, kerosene, coal)'
    ],

    PARAMETER_SOURCE: [
        'Methodology default (ICS 8 to ICS 13)',
        'Activity-specific or IPCC value documented in the PDD'
    ],

    CHARCOAL_EF_BASIS: [
        'Combustion only (112 tCO2/TJ; 5.87 tCO2e/TJ)',
        'Including charcoal production, WCCF 6:1 (355.36 tCO2/TJ; 89.68 tCO2e/TJ) - Sub-Saharan Africa and LDCs only',
        'Including charcoal production, WCCF 4:1 (236.91 tCO2/TJ; 61.74 tCO2e/TJ)'
    ],

    PRECISION_METRIC: [
        'Total useful energy (fuel x NCV x thermal efficiency of the device)',
        'Total emissions (fuel x NCV x emission factor)'
    ],

    EFFICIENCY_CLASS: [
        'Wood-burning technology with griddle surface (minimum 20%)',
        'Other wood cookstove (minimum 25%)',
        'Charcoal cookstove (minimum 30%)',
        'Not applicable (no minimum thermal efficiency threshold for this technology)'
    ],

    EMBODIED_PATHWAY: [
        'Upfront - full deduction in the first monitoring period of each unit (Eq. 18)',
        'Amortized - distributed evenly over 5 years (Eq. 19; technical lifetime >= 5 years only)'
    ],

    EMEF_SOURCE: [
        'Default - 0.017 tCO2e per unit',
        'Activity-specific lifecycle assessment (validated by VVB)'
    ],

    MARKET_LEAKAGE_OPTION: [
        'Option 1 - Negligible leakage (de minimis, both conditions demonstrated)',
        'Option 2 - Conservative default (2% of BE - AE)',
        'Option 3 - Detailed assessment (sum of quantified sources)'
    ],

    HAWTHORNE_OPTION: [
        'Option 1 - Default adjustment by vintage phase (Table 9)',
        'Option 2 - SUMs-based adjustment (Eq. 24)',
        'Option 3 - Digital MRV / continuous sensor exemption (HE = 1.0)'
    ],

    USAGE_SOURCE: [
        'Usage survey by age cohort (ICS 22)',
        'Tool 07 D-SMART digital usage rate (ownership rate x usage intensity ratio)'
    ],

    USAGE_LEVEL: [
        'Mandatory level (claimable usage rate capped at 75%)',
        'Good practice level (claimable usage rate capped at 90%)',
        'Best practice level - continuous use monitoring (above 90% claimable)'
    ],

    TECHNOLOGY_DAYS_SOURCE: [
        'Direct - total technology-days from the activity database',
        'Batches - computed from commissioning batches (Tool 07 Eq. 3)'
    ],

    ADDITIONALITY_APPROACH: [
        'Positive list (deemed additionality, Annex 4)',
        'Activity-specific assessment'
    ],

    POSITIVE_LIST_LOCATION: [
        'Least Developed Country (LDC) or Small Island Developing State (SIDS)',
        'Lower-Middle-Income Country, activity targets exclusively rural areas or officially recognised Special Underdeveloped Zones',
        'Other (not eligible for the positive list)'
    ],

    FINANCIAL_ANALYSIS: [
        'Investment analysis (A6.4-AMT-002)',
        'Barrier analysis',
        'Combined investment and barrier analysis',
        'Not required (positive list)'
    ],

    ARTICLE6_COMPLIANCE: [
        'Official list review (host country Article 6 framework or eligibility list)',
        'Explicit authorization (Letter of Authorization or No Objection from the DNA)',
        'Confirmation of no exclusion (formal declaration by the activity developer)'
    ],

    LOCK_IN_BASIS: [
        'Full exemption - zero-emission solar technology (6.4.3.1)',
        'Conditional exemption - decentralized thermal technology with technical lifetime of 10 years or less (6.4.3.2)',
        'Conditional exemption - grandfathered fossil fuel technology meeting both conditions (6.4.3.3)',
        'Full lock-in risk assessment conducted (GS4GG Tool - Analysis of lock-in risk)'
    ],

    FNRB_SOURCE: [
        'MoFuSS',
        'A6.4 fNRB tool (default values)',
        'Activity-specific assessment following the selected tool'
    ],

    FNRB_FREQUENCY: [
        'Fixed ex-ante for the crediting period',
        'Updated biennially'
    ],

    DSMART_APPLICATION: [
        'Not applied',
        'Full application - comprehensive dMRV system (Types A and C with Baseline Option A)',
        'Modular application - dKPT and Baseline Field Test guidelines only'
    ],


    MOISTURE_BASIS: ['Wet basis', 'Dry basis'],

    MOISTURE_HANDLING: [
        'As weighed - wet mass used with the wet-basis NCV',
        'Dry mass - converted to 0% moisture; dry-basis NCV applied in the parent methodology',
        'Normalised - converted to dry mass, then back to the reference moisture content of the wet-basis NCV'
    ],

    CSM_DEPLOYMENT: [
        'Method 1 - Universal deployment (100% installation)',
        'Method 2 - Sampled continuous deployment',
        'Method 3 - Biannual batch deployment'
    ],

    KPT_SCHEDULE: [
        'Option 1 - 7 consecutive days in each household',
        'Option 2 - Weekdays only (conservative)',
        'Option 3 - Representative of the week (5 weekdays for 2 weekend days)',
        'Other - justified as conservative by empirical analysis'
    ],

    SAMPLING_DESIGN: [
        'Independent samples (cross-sectional; BFT households selected per Annex D)',
        'Paired design (same households before and after)'
    ],

    BFT_SELECTION: [
        'Method 1 - Low activity saturation (random walk from each PFT household)',
        'Method 2 - High activity saturation (random walk in the closest comparable community)',
        'Alternative statistically valid sampling frame (justified)',
        'Not applicable (paired design)'
    ],

    DECISION: ['Approved', 'Rejected', 'Approved with forward action requests'],

    DOCUMENT_TYPE: ['PDD (stand-alone activity)', 'VPA-DD (activity under a Programme of Activities)']
};

// ----------------------------------------------------------------------------
// Decoders
// ----------------------------------------------------------------------------

function scaleCode(v) {
    if (enumIs(v, 'Micro')) { return 'MICRO'; }
    if (enumIs(v, 'Small')) { return 'SMALL'; }
    if (enumIs(v, 'Large')) { return 'LARGE'; }
    return undefined;
}

function interventionCode(v) {
    if (enumIs(v, 'Type A')) { return 'A'; }
    if (enumIs(v, 'Type B')) { return 'B'; }
    if (enumIs(v, 'Type C')) { return 'C'; }
    return undefined;
}

function baselineOptionCode(v) {
    if (enumIs(v, 'Option A')) { return 'A'; }
    if (enumIs(v, 'Option B')) { return 'B'; }
    if (enumIs(v, 'Option C')) { return 'C'; }
    if (enumIs(v, 'Renewal fallback')) { return 'AIF'; }
    return undefined;
}

function fuelTypeCode(v) {
    if (enumIs(v, 'Wood')) { return 'WOOD'; }
    if (enumIs(v, 'Charcoal')) { return 'CHARCOAL'; }
    if (enumIs(v, 'Other biomass')) { return 'OTHER_BIOMASS'; }
    if (enumIs(v, 'Fossil')) { return 'FOSSIL'; }
    return undefined;
}

function charcoalBasisCode(v) {
    if (enumIs(v, 'Including charcoal production, WCCF 6')) { return 'WCCF6'; }
    if (enumIs(v, 'Including charcoal production, WCCF 4')) { return 'WCCF4'; }
    return 'COMBUSTION';
}

function efficiencyClassCode(v) {
    if (enumIs(v, 'Wood-burning technology with griddle')) { return 'GRIDDLE'; }
    if (enumIs(v, 'Other wood')) { return 'WOOD'; }
    if (enumIs(v, 'Charcoal')) { return 'CHARCOAL'; }
    return 'NA';
}

function embodiedPathwayCode(v) {
    return enumIs(v, 'Amortized') ? 'AMORTIZED' : 'UPFRONT';
}

function optionNumber(v) {
    var m = /^\s*(?:Option|Method)\s+(\d)/i.exec(String(v || ''));
    return m ? Number(m[1]) : undefined;
}

function usageSourceCode(v) {
    return enumIs(v, 'Tool 07') ? 'DSMART' : 'SURVEY';
}

function usageLevelCap(v) {
    if (enumIs(v, 'Good practice')) { return 0.90; }
    if (enumIs(v, 'Best practice')) { return 1.0; }
    return 0.75;
}

function technologyDaysSourceCode(v) {
    return enumIs(v, 'Batches') ? 'BATCHES' : 'DIRECT';
}

function dsmartApplicationCode(v) {
    if (enumIs(v, 'Full application')) { return 'FULL'; }
    if (enumIs(v, 'Modular application')) { return 'MODULAR'; }
    return 'NONE';
}

function moistureHandlingCode(v) {
    if (enumIs(v, 'Dry mass')) { return 'DRY'; }
    if (enumIs(v, 'Normalised')) { return 'NORMALISED'; }
    return 'AS_WEIGHED';
}

// =============================================================================
// GS4GG Methodology Tool 06 - Common Practice Analysis, V1.0
// (GS4GG PAA MT400-06, published 22/12/2025).
//
//   Eq. 1   F = P_sim / P_all
//   6.6.1   F >= F_max: common practice, not additional; F < F_max: not common practice
//   7.6     F_max from the Technology Maturity Category, the assessment approach and the
//           classification of the area (Tables 3 and 4), unless the methodology specifies it
//   5.2.1   data not older than three years before the submission for validation, unless
//           the methodology specifies otherwise
//   5.3     methodology-level analysis, valid three (up to five) years
//   5.4     deemed additionality of a TMC-1 technology at small or micro scale
//
// The same functions serve the stand-alone tool and the RECH policy, which fixes the
// approach, the indicator, the threshold and the data age (RECH Section 6.7).
// =============================================================================

var TOOL06 = {
    VERSION: 'GS4GG Methodology Tool 06 V1.0 (MT400-06)',
    MAX_DATA_AGE_YEARS: 3,
    METHODOLOGY_VALIDITY_YEARS: 3,
    METHODOLOGY_VALIDITY_MAX_YEARS: 5,
    // Tables 3 and 4: [other countries, LDCs and SIDS]
    F_MAX: {
        STOCK: { 'TMC-1': [0.025, 0.05], 'TMC-2': [0.10, 0.15], 'TMC-3': [0.16, 0.25] },
        FLOW: { 'TMC-1': [0.05, 0.10], 'TMC-2': [0.15, 0.25], 'TMC-3': [0.25, 0.35] }
    }
};

ENUMS.TOOL06_BASIS = [
    'Stepwise analysis by the activity developer (Section 6)',
    'Methodology-level analysis applies (Section 5.3)',
    'Deemed additionality: TMC-1 technology at small or micro scale (Section 5.4)'
];
ENUMS.TOOL06_AGA = [
    'Host country (default)',
    'Sub-national area (7.2.2.a)',
    'Multi-national or regional market (7.2.2.b)'
];
ENUMS.TOOL06_APPROACH = [
    'Stock-based approach (cumulative installed base at a point in time)',
    'Flow-based approach (uptake within a reference period)'
];
ENUMS.TOOL06_INDICATOR = [
    'Count-based (number of units)',
    'Capacity- or output-based'
];
ENUMS.TOOL06_GEOGRAPHY = [
    'LDC or SIDS',
    'Other country'
];
ENUMS.TOOL06_TMC = [
    'TMC-1 (Innovator / Nascent)',
    'TMC-2 (Early Adopter)',
    'TMC-3 (Early Majority - Take-off)'
];
ENUMS.TOOL06_SCALE = ['Micro scale', 'Small scale', 'Large scale'];

/** 'STOCK' or 'FLOW' from the approach option, or undefined. */
function tool06ApproachCode(value) {
    if (enumIs(value, 'Stock')) { return 'STOCK'; }
    if (enumIs(value, 'Flow')) { return 'FLOW'; }
    return undefined;
}

/**
 * Section 7.6: the threshold of Tables 3 and 4.
 * Returns { fMax, basis } or undefined when a choice is missing.
 */
function tool06Threshold(doc, log) {
    var approach = tool06ApproachCode(doc.assessment_approach);
    if (!approach) {
        log.error('Common practice: the assessment approach (stock-based or flow-based) is required (Section 7.5).');
        return undefined;
    }
    var tmc;
    var unavailable = isYes(doc.tmc_data_unavailable);
    if (unavailable) {
        // 7.6.8: without recent data the most conservative threshold applies
        tmc = 'TMC-1';
    } else if (enumIs(doc.technology_maturity_category, 'TMC-1')) {
        tmc = 'TMC-1';
    } else if (enumIs(doc.technology_maturity_category, 'TMC-2')) {
        tmc = 'TMC-2';
    } else if (enumIs(doc.technology_maturity_category, 'TMC-3')) {
        tmc = 'TMC-3';
    } else {
        log.error('Common practice: the Technology Maturity Category is required to take the threshold from Tables 3 and 4, unless the methodology specifies the threshold (Section 7.6).');
        return undefined;
    }
    var lowIncome = isYes(doc.low_income_target);
    var ldc;
    if (lowIncome) {
        ldc = true;            // 7.6.4: the LDC and SIDS thresholds, whatever the classification of the country
    } else if (enumIs(doc.geographical_classification, 'LDC')) {
        ldc = true;
    } else if (enumIs(doc.geographical_classification, 'Other')) {
        ldc = false;
    } else {
        log.error('Common practice: the classification of the Applicable Geographical Area (LDC or SIDS, or other country) is required (Section 6.2.1.c).');
        return undefined;
    }
    var fMax = TOOL06.F_MAX[approach][tmc][ldc ? 1 : 0];
    return {
        fMax: fMax,
        tmc: tmc,
        basis: 'Table ' + (approach === 'STOCK' ? '3 (stock-based)' : '4 (flow-based)') + ', ' + tmc +
            (unavailable ? ' applied because recent data for the classification are unavailable (7.6.8)' : '') + ', ' +
            (lowIncome ? 'LDC and SIDS threshold for low-income households or communities (7.6.4)' : (ldc ? 'LDCs and SIDS' : 'other countries'))
    };
}

/**
 * The analysis of one Tool 06 document.
 *
 * `fixed` carries what the applied methodology prescribes when the tool is embedded in a
 * methodology document; every key is optional:
 *   fMax            threshold specified by the methodology (fraction)
 *   maxDataAge      maximum age of the data in years
 *   approach        'STOCK' or 'FLOW' when the methodology prescribes it
 *   countBased      true when the methodology prescribes a count-based indicator
 *   stepwiseOnly    true when the methodology has no methodology-level analysis or TMC-1 class
 *   assessmentDate  date of submission for validation, when the parent document holds it
 *   reference       how the messages name the methodology section
 * Returns true when the document shows that the activity is not common practice.
 */
function tool06Evaluate(doc, fixed, log) {
    fixed = fixed || {};
    var passed = false;
    var submission = fixed.assessmentDate || doc.assessment_date;
    var submissionYear = yearOf(submission);

    if (!doc.applicable_geographical_area) {
        log.error('Common practice: the Applicable Geographical Area is required (Section 7.2).');
    }
    if (enumIs(doc.aga_scope, 'Sub-national') || enumIs(doc.aga_scope, 'Multi-national')) {
        if (!doc.aga_justification) {
            log.error('Common practice: an area other than the host country needs a justification by the criteria of Section 7.2.2.');
        }
    }

    // --- Section 5.4: deemed additionality ---------------------------------------------------
    if (enumIs(doc.analysis_basis, 'Deemed')) {
        if (fixed.stepwiseOnly) {
            log.error('Common practice: the applied methodology does not classify the technology as TMC-1; the stepwise analysis is required' + (fixed.reference ? ' (' + fixed.reference + ')' : '') + '.');
        } else {
            var ok = true;
            if (!(enumIs(doc.activity_scale, 'Micro') || enumIs(doc.activity_scale, 'Small'))) {
                ok = false;
                log.error('Deemed additionality: only small-scale and micro-scale activities qualify (Section 5.4.1.a).');
            }
            if (!doc.methodology_analysis_reference) {
                ok = false;
                log.error('Deemed additionality: the reference to the TMC-1 classification of the methodology is required (Section 5.4.1.b.iii).');
            }
            if (!isYes(doc.activity_within_methodology_scope)) {
                ok = false;
                log.error('Deemed additionality: the activity shall fall within the scope of the TMC-1 classification, including its area (Section 5.4.1.b.i).');
            }
            if (isYes(doc.tmc_data_unavailable)) {
                ok = false;
                log.error('Deemed additionality: a TMC-1 threshold applied for lack of data is not a TMC-1 classification (Section 7.6.8).');
            }
            if (!tool06WithinValidity(doc, submission, log, 'Deemed additionality')) { ok = false; }
            passed = ok;
            doc.conclusion = ok
                ? 'Deemed additional: TMC-1 technology at small or micro scale (Section 5.4); no stepwise analysis required'
                : 'The conditions of deemed additionality are not met';
        }
        doc.check_common_practice = passed ? 'Pass' : 'Fail';
        return passed;
    }

    // --- Section 5.3: methodology-level analysis ---------------------------------------------
    if (enumIs(doc.analysis_basis, 'Methodology-level')) {
        if (fixed.stepwiseOnly) {
            log.error('Common practice: the applied methodology holds no methodology-level analysis; the stepwise analysis is required' + (fixed.reference ? ' (' + fixed.reference + ')' : '') + '.');
        } else {
            var valid = true;
            var mf = num(doc.methodology_f);
            var mfMax = num(doc.methodology_f_max);
            if (!doc.methodology_analysis_reference) {
                valid = false;
                log.error('Methodology-level analysis: the reference to the analysis in the methodology is required (Section 5.3.4.c).');
            }
            if (!isYes(doc.activity_within_methodology_scope)) {
                valid = false;
                log.error('Methodology-level analysis: the activity shall fall within the scope defined by the methodology (Section 5.3.4.c).');
            }
            if (!isNum(mf) || !isNum(mfMax)) {
                valid = false;
                log.error('Methodology-level analysis: F and F_max of the methodology are required (Section 5.3.2).');
            } else {
                doc.common_practice_factor = roundTo(mf, 6);
                doc.common_practice_threshold = roundTo(mfMax, 6);
                doc.threshold_basis = 'Methodology-level analysis';
                if (!(mf < mfMax)) {
                    valid = false;
                    log.error('Methodology-level analysis: F is not below F_max, so the exemption does not apply (Section 5.3.4.a).');
                }
            }
            if (!tool06WithinValidity(doc, submission, log, 'Methodology-level analysis')) { valid = false; }
            passed = valid;
            doc.common_practice = valid ? 'No' : undefined;
            doc.conclusion = valid
                ? 'Not common practice: valid methodology-level analysis with F below F_max (Section 5.3.4)'
                : 'The methodology-level analysis cannot be relied on; the stepwise analysis is required';
        }
        doc.check_common_practice = passed ? 'Pass' : 'Fail';
        return passed;
    }

    // --- Section 6: stepwise analysis ----------------------------------------------------------
    var complete = true;

    // Step 1: parameters prescribed by the methodology
    var approach = tool06ApproachCode(doc.assessment_approach);
    if (fixed.approach && approach && approach !== fixed.approach) {
        complete = false;
        log.error('Common practice: the ' + (fixed.approach === 'STOCK' ? 'stock-based' : 'flow-based') + ' approach shall be applied' + (fixed.reference ? ' (' + fixed.reference + ')' : '') + '.');
    }
    if (fixed.countBased && doc.indicator_type && !enumIs(doc.indicator_type, 'Count')) {
        complete = false;
        log.error('Common practice: a count-based indicator shall be applied' + (fixed.reference ? ' (' + fixed.reference + ')' : '') + '.');
    }
    if ((approach || fixed.approach) === 'FLOW') {
        var period = num(doc.reference_period_years);
        if (!isNum(period) || period <= 0) {
            complete = false;
            log.error('Common practice: the flow-based approach needs its reference period in years (Section 7.5.4.a).');
        } else if (period > 5) {
            complete = false;
            log.error('Common practice: the reference period of the flow-based approach is at most five years (Section 7.5.4.a).');
        } else if (period !== 3) {
            log.warn('Common practice: the reference period is ' + period + ' years; a period other than the most recent three years needs a justification (Section 7.5.4.a).');
        }
    }

    // Step 5 threshold: specified by the methodology, or Tables 3 and 4
    var fMax;
    var given = isNum(fixed.fMax) ? fixed.fMax : num(doc.methodology_threshold);
    if (isNum(given)) {
        if (given <= 0 || given > 1) {
            complete = false;
            log.error('Common practice: the threshold specified by the methodology is a fraction between 0 and 1.');
        } else {
            fMax = given;
            doc.threshold_basis = 'Specified by the applied methodology' + (fixed.reference ? ' (' + fixed.reference + ')' : '');
        }
    } else {
        var threshold = tool06Threshold(doc, log);
        if (threshold) {
            fMax = threshold.fMax;
            doc.threshold_basis = threshold.basis;
        } else {
            complete = false;
        }
    }
    if (isNum(fMax)) { doc.common_practice_threshold = fMax; }

    // 5.2.2: activities supported by carbon revenue or climate finance are left out of P_sim
    if (!isYes(doc.carbon_finance_excluded)) {
        complete = false;
        log.error('Common practice: P_sim shall exclude activities registered under a carbon market scheme or substantially supported by international climate finance or ODA; confirm the exclusion (Section 5.2.2).');
    }

    // Steps 2 to 4: F = P_sim / P_all
    var pSim = num(doc.p_sim);
    var pAll = num(doc.p_all);
    var f;
    if (!isNum(pSim) || !isNum(pAll) || pAll <= 0 || pSim < 0 || pSim > pAll) {
        complete = false;
        log.error('Common practice: P_sim and P_all are required, in the same indicator, with P_sim not above P_all (Sections 6.3 and 6.4).');
    } else {
        f = pSim / pAll;                                                     // Eq. 1
        doc.common_practice_factor = roundTo(f, 6);
    }

    // 5.2.1: age of the data
    var maxAge = isNum(fixed.maxDataAge) ? fixed.maxDataAge : num(doc.max_data_age_years, TOOL06.MAX_DATA_AGE_YEARS);
    var dataYear = num(doc.data_year);
    if (!isNum(dataYear)) {
        complete = false;
        log.error('Common practice: the year of the data is required (Section 5.2.1).');
    } else if (!isNum(submissionYear)) {
        complete = false;
        log.error('Common practice: the date of submission for validation is required to check the age of the data (Section 5.2.1).');
    } else {
        doc.data_age_years = submissionYear - dataYear;
        if (submissionYear - dataYear > maxAge) {
            complete = false;
            doc.check_data_age = 'Fail';
            log.error('Common practice: data from ' + dataYear + ' are older than ' + maxAge + ' years before the submission for validation' + (fixed.reference ? ' (' + fixed.reference + ')' : ' (Section 5.2.1)') + '.');
        } else {
            doc.check_data_age = 'Pass';
        }
    }

    // Step 5
    if (isNum(f) && isNum(fMax)) {
        var common = f >= fMax;                                              // 6.6.1
        doc.common_practice = common ? 'Yes' : 'No';
        if (common) {
            log.error('Common practice: F = ' + roundTo(f * 100, 2) + '% is not below the threshold of ' + roundTo(fMax * 100, 2) + '%; the activity is common practice and not additional (Tool 06, Section 6.6.1).');
            doc.conclusion = 'Common practice: not additional';
        } else {
            doc.conclusion = complete ? 'Not common practice' : 'F is below the threshold, but the analysis is incomplete';
        }
        passed = complete && !common;
    } else {
        doc.conclusion = 'The analysis is incomplete';
    }
    doc.check_common_practice = passed ? 'Pass' : 'Fail';
    return passed;
}

/** 5.3.3: the methodology's analysis or classification is valid three years from publication, at most five. */
function tool06WithinValidity(doc, submission, log, label) {
    var published = dayNumber(doc.methodology_publication_date);
    var submitted = dayNumber(submission);
    var years = num(doc.methodology_validity_years, TOOL06.METHODOLOGY_VALIDITY_YEARS);
    if (!isNum(published) || !isNum(submitted)) {
        log.error(label + ': the publication date of the methodology and the date of submission for validation are required (Section 5.3.3).');
        return false;
    }
    if (years > TOOL06.METHODOLOGY_VALIDITY_MAX_YEARS) {
        log.error(label + ': the validity period is at most five years (Section 5.3.3.a).');
        return false;
    }
    if (years > TOOL06.METHODOLOGY_VALIDITY_YEARS) {
        log.warn(label + ': a validity period above three years needs the justification of the methodology (Section 5.3.3.a).');
    }
    var start = new Date(published * 86400000);
    var end = Date.UTC(start.getUTCFullYear() + Math.floor(years), start.getUTCMonth(), start.getUTCDate()) / 86400000 +
        Math.round((years - Math.floor(years)) * 365);
    doc.validity_end_date = new Date(end * 86400000).toISOString().slice(0, 10);
    if (submitted > end) {
        log.error(label + ': the activity is submitted for validation after the validity period, which ended on ' + doc.validity_end_date + ' (Section 5.3.4.b).');
        return false;
    }
    return true;
}

/** Stand-alone Tool 06. */
function tool06Calculate(doc) {
    var log = makeLog();
    tool06Evaluate(doc, null, log);
    writeLog(doc, log);
    doc.calculation_valid = log.errors.length === 0 ? 'Yes' : 'No';
    doc.tool_version = TOOL06.VERSION + ' - calculator ' + ENGINE_VERSION;
    return doc;
}

(function () {
    done(documents.map(function (item) {
        return pruneDocument(tool06Calculate(item.document.credentialSubject[0]));
    }));
})();
