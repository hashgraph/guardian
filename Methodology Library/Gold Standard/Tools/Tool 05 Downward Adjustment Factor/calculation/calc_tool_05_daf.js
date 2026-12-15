// =============================================================================
// GS4GG Methodology Tool 05 Downward Adjustment Factor Determination V1.0 - tool calculation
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
// GS4GG Methodology Tool 05 - Downward Adjustment Factor Determination, V1.0
// (GS4GG PAA MT400-05, published 22/12/2025).
//
//   Eq. 1  DAF_NetZero = 1 / (Y_NetZero - Y_ref), Y_ref = 2021
//   Eq. 2  Comparison Group Average DAF = sum(DAF_x * GHG_x) / sum(GHG_x)
//   Step 7 applicable DAF (Table 2): the higher of the country DAF and the
//          Ambition Floor; the floor alone without a target; the Absolute DAF
//          Floor of 1.25% without a comparison group and for the listed sectors
//   Eq. 3  BE_adjusted = BE_unc,y * (1 - DAF)      Eq. 4  BR_adjusted = BR_unc,y * (1 + DAF)
//   Table 3: default DAF of each country for the application period 2026 to 2030
//
// The same table and functions serve the stand-alone tool and the RECH policy.
// =============================================================================

var TOOL05 = {
    VERSION: 'GS4GG Methodology Tool 05 V1.0 (MT400-05)',
    REFERENCE_YEAR: 2021,
    ABSOLUTE_FLOOR: 0.0125,
    PERIOD_START: 2026,
    PERIOD_END: 2030,
    OTHER_COUNTRY: 'Other country or territory (not in Table 3 of GS4GG Tool 05)',
    STATUS: {
        'L': 'In law', 'L*': 'In law (not defined as a net-zero target)',
        'D': 'In policy document', 'D*': 'In policy document (not defined as a net-zero target)',
        'G': 'Declaration / pledge', 'P': 'Proposed / in discussion', 'A': 'Achieved (self-declared)', '': 'None stated'
    },
    BASIS: { 'F': 'Ambition Floor (Peer Group)', 'C': 'Country DAF', 'A': 'Absolute Ambition Floor' },
    // Table 3, as published. One line per country:
    // name | net-zero year (0: none) | net-zero status | country DAF % | ambition floor % | default DAF % | basis
    // Three rows do not follow the rule of Step 7 and are kept as published: Guyana (floor 2.56%,
    // default 1.25%: net zero achieved), Russian Federation (default 2.56% below the floor of 3.45%),
    // and rows whose basis reads "Ambition Floor" where the country DAF is not lower.
    TABLE: [
        'Afghanistan|2030|P||3.45|3.45|F',
        'Albania|2030|D*||3.34|3.34|F',
        'Algeria|2030|D*||2.56|2.56|F',
        'Andorra|2050|D|3.45|3.47|3.47|F',
        'Angola|2035|D*||3.45|3.45|F',
        'Antigua and Barbuda|2040|D|5.26|3.45|5.26|C',
        'Argentina|2050|D|3.45|3.34|3.45|F',
        'Armenia|2050|L|3.45|3.34|3.45|C',
        'Australia|2050|L|3.45|3.47|3.47|F',
        'Austria|2040|L|5.26|3.86|5.26|C',
        'Azerbaijan|2050|D*||2.56|2.56|F',
        'Bahrain|2060|G||3.45|3.45|F',
        'Bangladesh|2050|D|3.45|3.45|3.45|C',
        'Barbados|2050|D|3.45|3.34|3.45|C',
        'Belarus|2035|D*||2.56|2.56|F',
        'Belgium|2050|L|3.45|3.47|3.47|F',
        'Belize|2050|D|3.45|3.45|3.45|C',
        'Benin|2030|A|||1.25|A',
        'Bermuda|2050|D|3.45|3.47|3.47|F',
        'Bhutan|2050|A|||1.25|A',
        'Bolivia|0|||2.04|2.04|F',
        'Bosnia and Herzegovina|2050|G||3.34|3.34|F',
        'Botswana|2030|D*||3.45|3.45|F',
        'Brazil|2050|D|3.45|3.34|3.45|C',
        'Brunei Darussalam|2050|D|3.45|3.45|3.45|C',
        'Bulgaria|2050|G||3.34|3.34|F',
        'Burkina Faso|2050|D|3.45|3.45|3.45|C',
        'Burundi|2050|D*||3.45|3.45|F',
        'Cambodia|2050|D|3.45|2.90|3.45|C',
        'Cameroon|2030|D*||3.45|3.45|F',
        'Canada|2050|L|3.45|3.86|3.86|F',
        'Cape Verde|2050|D|3.45|3.45|3.45|C',
        'Cayman Islands|2050|D|3.45|3.47|3.47|F',
        'Central African Republic|2050|P||3.45|3.45|F',
        'Chad|2030|||3.45|3.45|F',
        'Chile|2050|L|3.45|3.45|3.45|C',
        'China|2060|D|2.56|2.56|2.56|C',
        'Colombia|2050|L|3.45|3.45|3.45|C',
        'Comoros|2050|D|3.45|3.45|3.45|C',
        'Congo|2030|G||2.56|2.56|F',
        'Costa Rica|2050|D|3.45|3.34|3.45|C',
        'Côte d\'Ivoire|2030|G||2.56|2.56|F',
        'Croatia|2050|D|3.45|3.47|3.47|F',
        'Cuba|2050|D*||3.45|3.45|F',
        'Cyprus|2050|D|3.45|3.47|3.47|F',
        'Czech Republic|2050|L|3.45|3.47|3.47|F',
        'Dem. Rep. Congo|2030|D*||3.45|3.45|F',
        'Denmark|2045|D|4.17|3.47|4.17|F',
        'Djibouti|2050|P||3.45|3.45|F',
        'Dominica|2030|D|11.11|11.11|11.11|C',
        'Dominican Republic|2050|D|3.45|3.45|3.45|C',
        'Ecuador|2050|P||3.45|3.45|F',
        'Egypt|2030|D*||3.45|3.45|F',
        'El Salvador|2030|D*||3.45|3.45|F',
        'Equatorial Guinea|2050|G||2.56|2.56|F',
        'Eritrea|2030|D*||3.45|3.45|F',
        'Estonia|2050|D|3.45|3.47|3.47|F',
        'Eswatini|2030|D*||2.04|2.04|F',
        'Ethiopia|2050|D|3.45|3.45|3.45|C',
        'Fiji|2050|L|3.45|3.45|3.45|C',
        'Finland|2035|L|7.14|3.86|7.14|C',
        'France|2050|L|3.45|3.47|3.47|F',
        'Gabon|2050|A|||1.25|A',
        'Georgia|2050|D|3.45|3.34|3.45|C',
        'Germany|2045|L|4.17|3.86|4.17|C',
        'Ghana|2060|G||2.76|2.76|F',
        'Greece|2050|L|3.45|3.47|3.47|F',
        'Grenada|2030|D*||3.34|3.34|F',
        'Guatemala|2030|L*||2.04|2.04|F',
        'Guinea|2050|P||3.45|3.45|F',
        'Guinea-Bissau|2030|D*||3.45|3.45|F',
        'Guyana|2050|A||2.56|1.25|A',
        'Haiti|2050|P||3.45|3.45|F',
        'Holy See|0|||3.45|3.45|F',
        'Honduras|2050|D|3.45|3.45|3.45|C',
        'HongKong|0|||3.47|3.47|F',
        'Hungary|2050|L|3.45|3.47|3.47|F',
        'Iceland|2040|L|5.26|3.47|5.26|C',
        'India|2070|L|2.04|2.04|2.04|C',
        'Indonesia|2060|L|2.56|2.90|2.90|F',
        'Iran, Islamic Republic of|2030|D*||2.56|2.56|F',
        'Iraq|2030|D*||2.56|2.56|F',
        'Ireland|2050|L|3.45|3.45|3.45|C',
        'Israel|2050|P||3.86|3.86|F',
        'Italy|2050|L|3.45|3.47|3.47|F',
        'Jamaica|2050|G||3.45|3.45|F',
        'Japan|2050|D|3.45|3.47|3.47|F',
        'Jordan|2050|P||3.34|3.34|F',
        'Kazakhstan|2060|L|2.56|2.56|2.56|C',
        'Kenya|2050|D|3.45|3.45|3.45|C',
        'Kiribati|2050|P||3.45|3.45|F',
        'Kuwait|2060|G||3.45|3.45|F',
        'Kyrgyzstan|2050|P||3.34|3.34|F',
        'Laos|2050|D|3.45|2.90|3.45|C',
        'Latvia|2050|D|3.45|3.47|3.47|F',
        'Lebanon|2050|D|3.45|3.45|3.45|C',
        'Lesotho|2050|G||2.04|2.04|F',
        'Liberia|2050|D|3.45|3.45|3.45|F',
        'Libya|0|||2.56|2.56|F',
        'Liechtenstein|2050|L|3.45|3.45|3.45|F',
        'Lithuania|2050|D|3.45|3.47|3.47|F',
        'Luxembourg|2050|L|3.45|3.47|3.47|F',
        'Macedonia, the former Yugoslav Republic of|2030|D*||3.45|3.45|F',
        'Madagascar|2050|P||3.45|3.45|F',
        'Malawi|2050|G||3.45|3.45|F',
        'Malaysia|2050|D|3.45|3.34|3.45|C',
        'Maldives|2035|L*||3.45|3.45|F',
        'Mali|2030|P||3.45|3.45|F',
        'Malta|2050|D|3.45|3.47|3.47|F',
        'Marshall Islands|2050|D|3.45|3.45|3.45|C',
        'Mauritania|2030|D|11.11|11.11|11.11|C',
        'Mauritius|2070|P||3.45|3.45|F',
        'Mexico|2050|D|3.45|3.34|3.45|C',
        'Micronesia|2025|G||3.45|3.45|F',
        'Moldova, Republic of|2050|L|3.45|3.34|3.45|C',
        'Monaco|2050|D|3.45|3.47|3.47|F',
        'Mongolia|2050|G||2.56|2.56|F',
        'Montenegro|2050|G||3.34|3.34|F',
        'Morocco|2030|D*||3.34|3.34|F',
        'Mozambique|2050|P||3.45|3.45|F',
        'Myanmar|2050|P||3.45|3.45|F',
        'Namibia|2050|D|3.45|3.45|3.45|C',
        'Nauru|2050|P||3.45|3.45|F',
        'Nepal|2045|D|4.17|2.76|4.17|C',
        'Netherlands|2050|L|3.45|3.47|3.47|F',
        'New Zealand|2050|L|3.45|3.47|3.47|F',
        'Nicaragua|2050|P||3.45|3.45|F',
        'Niger|2050|P||3.45|3.45|F',
        'Nigeria|2060|L|2.56|2.76|2.76|F',
        'Niue|2050|G||3.45|3.45|F',
        'North Korea|2030|D*||3.45|3.45|F',
        'Norway|2050|L|3.45|3.86|3.86|F',
        'Oman|2050|D|3.45|3.45|3.45|C',
        'Pakistan|2050|P||3.45|3.45|F',
        'Palau|2050|P||3.45|3.45|F',
        'Palestinian Territory, Occupied|2040|D*||2.04|2.04|F',
        'Panama|2050|D|3.45|3.45|3.45|C',
        'Papua New Guinea|2050|D|3.45|3.45|3.45|C',
        'Paraguay|2030|D*||3.34|3.34|F',
        'Peru|2050|D|3.45|2.90|3.45|C',
        'Philippines|2030|D*||3.45|3.45|F',
        'Poland|2030|D*||3.47|3.47|F',
        'Portugal|2050|L|3.45|3.47|3.47|F',
        'Qatar|2030|D*||3.45|3.45|F',
        'Romania|2050|D|3.45|3.45|3.45|C',
        'Russian Federation|2060|L|2.56|3.45|2.56|C',
        'Rwanda|2035|D*||3.45|3.45|F',
        'Saint Kitts and Nevis|2050|P||3.45|3.45|F',
        'Saint Lucia|2030|D*||3.34|3.34|F',
        'Saint Vincent and the Grenadines|2050|P||3.45|3.45|F',
        'Samoa|2050|P||3.45|3.45|F',
        'San Marino|2030|D*||3.47|3.47|F',
        'Sao Tome and Principe|2050|G||3.45|3.45|F',
        'Saudi Arabia|2060|G||3.45|3.45|F',
        'Senegal|2030|D*||3.45|3.45|F',
        'Serbia|2030|D*||3.45|3.45|F',
        'Seychelles|2050|D|3.45|3.45|3.45|C',
        'Sierra Leone|2050|P||3.45|3.45|F',
        'Singapore|2050|D|3.45|3.47|3.47|F',
        'Slovakia|2050|L|3.45|3.47|3.47|F',
        'Slovenia|2050|D|3.45|3.47|3.47|F',
        'Solomon Islands|2050|D|3.45|3.45|3.45|F',
        'Somalia|2035|D*||3.45|3.45|F',
        'South Africa|2050|D|3.45|3.34|3.45|C',
        'South Korea|2050|L|3.45|3.47|3.47|F',
        'South Sudan|2030|D*||3.45|3.45|F',
        'Spain|2050|L|3.45|3.47|3.47|F',
        'Sri Lanka|2050|D|3.45|3.45|3.45|C',
        'Sudan|2050|P||3.45|3.45|F',
        'Suriname|2050|A|||1.25|A',
        'Sweden|2045|L|4.17|3.47|4.17|C',
        'Switzerland|2050|L|3.45|3.86|3.86|F',
        'Syrian Arab Republic|0|||3.45|3.45|F',
        'Tajikistan|2030|D*||3.45|3.45|F',
        'Tanzania|2050|D|3.45|3.45|3.45|F',
        'Thailand|2050|D|3.45|3.45|3.45|C',
        'The Bahamas|2030|D*||3.47|3.47|F',
        'The Gambia|2050|D|3.45|3.45|3.45|C',
        'Timor-Leste|2050|P||3.45|3.45|F',
        'Togo|2050|P||2.76|2.76|F',
        'Tonga|2050|D|3.45|3.45|3.45|C',
        'Trinidad and Tobago|2050|P||3.45|3.45|F',
        'Tunisia|2050|D|3.45|3.34|3.45|C',
        'Türkiye|2053|D|3.13|3.34|3.34|F',
        'Turkmenistan|2030|||2.56|2.56|F',
        'Tuvalu|2050|D|3.45|3.45|3.45|C',
        'Uganda|2050|D|3.45|3.45|3.45|F',
        'Ukraine|2060|L|2.56|3.34|3.34|F',
        'United Arab Emirates|2050|D|3.45|3.45|3.45|F',
        'United Kingdom|2050|L|3.45|3.86|3.86|F',
        'United States of America|0|||3.47|3.47|F',
        'Uruguay|2050|D|3.45|3.47|3.47|F',
        'Uzbekistan|2050|G||2.56|2.56|F',
        'Vanuatu|2035|D|7.14|7.14|7.14|C',
        'Venezuela, Bolivarian Republic of|2030|D*||3.45|3.45|F',
        'Vietnam|2050|D|3.45|2.90|3.45|C',
        'Yemen|2030|P||3.45|3.45|F',
        'Zambia|2030|D*||3.45|3.45|F',
        'Zimbabwe|2035|D*||3.45|3.45|F'
    ]
};

var TOOL05_ROWS = null;

/** Table 3 as objects, with the factors as fractions. */
function tool05Rows() {
    if (TOOL05_ROWS) { return TOOL05_ROWS; }
    var rows = [];
    var pct = function (text) { return text === '' ? undefined : roundTo(Number(text) / 100, 6); };
    for (var i = 0; i < TOOL05.TABLE.length; i++) {
        var c = TOOL05.TABLE[i].split('|');
        rows.push({
            name: c[0],
            netZeroYear: Number(c[1]) > 0 ? Number(c[1]) : undefined,
            status: TOOL05.STATUS[c[2]],
            countryDaf: pct(c[3]),
            ambitionFloor: pct(c[4]),
            defaultDaf: pct(c[5]),
            basis: TOOL05.BASIS[c[6]]
        });
    }
    TOOL05_ROWS = rows;
    return rows;
}

/** The row of Table 3 for a country name (as in the drop-down list), or undefined. */
function tool05Country(name) {
    if (typeof name !== 'string') { return undefined; }
    var wanted = name.trim().toLowerCase();
    var rows = tool05Rows();
    for (var i = 0; i < rows.length; i++) {
        if (rows[i].name.toLowerCase() === wanted) { return rows[i]; }
    }
    return undefined;
}

// Host country list of the schemas: the countries of Table 3 and one entry for the others.
ENUMS.HOST_COUNTRY = (function () {
    var names = [];
    var rows = tool05Rows();
    for (var i = 0; i < rows.length; i++) { names.push(rows[i].name); }
    names.push(TOOL05.OTHER_COUNTRY);
    return names;
})();

ENUMS.TOOL05_ACTIVITY = [
    'Emission reduction activity (Eq. 3)',
    'Removal activity (Eq. 4)'
];
ENUMS.TOOL05_FLOOR_SECTOR = [
    'Not one of the sectors below',
    'Removals: Land Use and Forestry (LUF)',
    'Engineered removals',
    'Agriculture',
    'Blue Carbon'
];
ENUMS.TOOL05_DETERMINATION = [
    'Default value - Table 3, application period 2026 to 2030',
    'Calculated - procedure of Section 5 (Steps 4 to 7)',
    'Approved alternative - Section 6.4, or the mechanism of a PACM methodology (4.1.2.b)'
];
ENUMS.TOOL05_APPROACH = [
    'National target-based approach (default)',
    'Sectoral approach (5.1.1.b)'
];

/** Eq. 1: annual DAF of a country or sector from its net-zero target year. */
function tool05TargetDaf(netZeroYear) {
    var y = num(netZeroYear);
    if (!isNum(y) || y <= TOOL05.REFERENCE_YEAR) { return undefined; }
    return 1 / (y - TOOL05.REFERENCE_YEAR);
}

/** Eq. 2: GHG-weighted average DAF of the comparison group. Returns undefined without valid rows. */
function tool05GroupAverage(group, log) {
    var weighted = 0;
    var total = 0;
    var rows = arr(group);
    for (var i = 0; i < rows.length; i++) {
        var daf = tool05TargetDaf(rows[i].net_zero_target_year);
        var ghg = num(rows[i].ghg_emissions);
        if (!isNum(daf) || !isNum(ghg) || ghg <= 0) {
            if (log) { log.error('Comparison group, row ' + (i + 1) + ': a net-zero target year after ' + TOOL05.REFERENCE_YEAR + ' and positive GHG emissions of the reference year are required (Section 5.6).'); }
            return undefined;
        }
        rows[i].daf = roundTo(daf, 6);
        weighted += daf * ghg;
        total += ghg;
    }
    return total > 0 ? weighted / total : undefined;
}

/**
 * Step 7 (Table 2): the applicable DAF from the country DAF (undefined: no net-zero target)
 * and the Ambition Floor (undefined: no comparison group).
 */
function tool05Applicable(countryDaf, ambitionFloor) {
    if (isNum(ambitionFloor)) {
        return isNum(countryDaf) ? Math.max(countryDaf, ambitionFloor) : ambitionFloor;
    }
    return isNum(countryDaf) ? Math.max(countryDaf, TOOL05.ABSOLUTE_FLOOR) : TOOL05.ABSOLUTE_FLOOR;
}

/** True when the calendar year lies in the application period of Table 3. */
function tool05InPeriod(year) {
    return isNum(year) && year >= TOOL05.PERIOD_START && year <= TOOL05.PERIOD_END;
}

function tool05Percent(daf) {
    return roundTo(daf * 100, 2) + '%';
}

/**
 * The DAF of one vintage for a methodology that takes it from Tool 05 by host country and
 * calendar year (RECH V5.0, Section 7.4.6.1; ICS 25).
 *
 *   entered  value given by the developer, or undefined
 *   exAnte   true for the forecast of a design document
 * Returns { daf, tableDaf, basis }; daf is undefined when no value can be applied.
 *
 *   2026 to 2030, country in Table 3: the default of Table 3. A value entered above it is
 *     applied (more conservative); a value below it is an error and the default is applied.
 *   2026 to 2030, country not in Table 3: no comparison group is established for it, so the
 *     Absolute DAF Floor of 1.25% applies (Step 7.b) unless a higher value is entered.
 *   Before 2026: Table 3 is effective from the 2026 vintage (6.2.1.a, 6.2.2): the value
 *     entered, or zero.
 *   After 2030: the next version of the tool gives the value (6.3.1). It has to be entered;
 *     in a forecast the value of 2026 to 2030 is carried forward with a warning.
 */
function tool05VintageDaf(country, year, entered, exAnte, log) {
    var row = tool05Country(country);
    var given = num(entered);
    if (isNum(given) && (given < 0 || given > 1)) {
        log.error('The Downward Adjustment Factor is a fraction between 0 and 1.');
        return { daf: undefined, tableDaf: undefined, basis: undefined };
    }
    var where = row ? row.name : (country === TOOL05.OTHER_COUNTRY || !country ? 'a country not in Table 3' : String(country));
    if (!isNum(year)) {
        return { daf: undefined, tableDaf: undefined, basis: undefined };
    }
    if (year < TOOL05.PERIOD_START) {
        if (isNum(given)) {
            return { daf: given, tableDaf: undefined, basis: 'Entered by the developer (the default values of ' + TOOL05.VERSION + ' apply from the 2026 vintage)' };
        }
        log.note('No Downward Adjustment Factor is applied to a vintage before 2026: the default values of GS4GG Tool 05 are effective from the 2026 vintage (Tool 05, Sections 6.2.1 and 6.2.2).');
        return { daf: 0, tableDaf: undefined, basis: 'None: the default values of ' + TOOL05.VERSION + ' apply from the 2026 vintage' };
    }
    var table = row ? row.defaultDaf : TOOL05.ABSOLUTE_FLOOR;
    var tableBasis = row
        ? TOOL05.VERSION + ', Table 3: ' + row.name + ', default DAF ' + tool05Percent(row.defaultDaf) + ' (' + row.basis + '), application period 2026 to 2030'
        : TOOL05.VERSION + ', Step 7.b: Absolute DAF Floor of 1.25% for ' + where + ', which has no comparison group in Table 3';
    if (year > TOOL05.PERIOD_END) {
        if (isNum(given)) {
            return { daf: given, tableDaf: undefined, basis: 'Entered by the developer for a year after the application period 2026 to 2030 of ' + TOOL05.VERSION };
        }
        if (exAnte) {
            log.warn('GS4GG Tool 05 V1.0 gives values for 2026 to 2030. The forecast of a later year carries the value of that period (' + tool05Percent(table) + ') forward; the value of the version in force applies at verification (Tool 05, Section 6.3.1).');
            return { daf: table, tableDaf: undefined, basis: 'Forecast: value of 2026 to 2030 carried forward (' + tableBasis + ')' };
        }
        log.error('GS4GG Tool 05 V1.0 gives values for 2026 to 2030. Enter the Downward Adjustment Factor of the version in force for ' + year + ', with its source (Tool 05, Section 6.3.1).');
        return { daf: undefined, tableDaf: undefined, basis: undefined };
    }
    if (!row) {
        log.warn('The host country is not in Table 3 of GS4GG Tool 05; the Absolute DAF Floor of 1.25% is the minimum (Tool 05, Step 7.b).');
    }
    if (!isNum(given) || Math.abs(given - table) < 1e-9) {
        return { daf: table, tableDaf: table, basis: tableBasis };
    }
    if (given < table) {
        log.error('The Downward Adjustment Factor entered (' + tool05Percent(given) + ') is below the value of GS4GG Tool 05 for ' + where + ' (' + tool05Percent(table) + '). Leave the field empty to apply the Tool 05 value (RECH Section 7.4.6.1).');
        return { daf: table, tableDaf: table, basis: tableBasis };
    }
    log.note('The Downward Adjustment Factor entered (' + tool05Percent(given) + ') is above the value of GS4GG Tool 05 (' + tool05Percent(table) + ') and is applied.');
    return { daf: given, tableDaf: table, basis: 'Entered by the developer, above the value of ' + tableBasis };
}

/** Stand-alone Tool 05: the applicable DAF of a host country and its application to the baseline of each year. */
function tool05Calculate(doc) {
    var log = makeLog();
    var row = tool05Country(doc.host_country);
    var other = !row;
    if (other && doc.host_country !== TOOL05.OTHER_COUNTRY) {
        log.error('Host country: choose a country of Table 3, or the entry for a country not in the table.');
    }
    if (other && !doc.host_country_other) {
        log.warn('Host country not in Table 3: give its name.');
    }
    if (row) {
        doc.table_net_zero_year = row.netZeroYear;
        doc.table_net_zero_status = row.status;
        doc.table_country_daf = row.countryDaf;
        doc.table_ambition_floor = row.ambitionFloor;
        doc.table_default_daf = row.defaultDaf;
        doc.table_basis = row.basis;
    }
    var name = row ? row.name : (doc.host_country_other || 'the host country');
    var removal = enumIs(doc.activity_type, 'Removal');
    var sector = doc.floor_sector && !enumIs(doc.floor_sector, 'Not one') ? doc.floor_sector : null;
    var daf;
    var basis;
    var fromTable = false;

    if (enumIs(doc.determination, 'Approved alternative')) {
        // Section 6.4 and 4.1.2.b: the value approved for the methodology takes precedence
        daf = num(doc.alternative_daf);
        if (!isNum(daf) || daf < 0 || daf > 1) {
            log.error('Approved alternative: the approved Downward Adjustment Factor (fraction between 0 and 1) is required.');
            daf = undefined;
        }
        if (!doc.alternative_reference) {
            log.error('Approved alternative: the reference of the approval, or of the PACM methodology, is required (Section 6.4.1.c).');
        }
        basis = 'Approved alternative: ' + (doc.alternative_reference || 'reference missing');
        var reference = row ? row.defaultDaf : TOOL05.ABSOLUTE_FLOOR;
        if (isNum(daf) && daf < reference) {
            log.warn('The approved alternative (' + tool05Percent(daf) + ') is below the value this tool gives for ' + name + ' (' + tool05Percent(reference) + '): an alternative shall result in an equivalent or greater level of ambition (Section 6.4.1.b).');
        }
    } else if (enumIs(doc.determination, 'Calculated')) {
        // Steps 4 to 7
        var target = num(doc.net_zero_target_year);
        var countryDaf;
        if (isNum(target)) {
            countryDaf = tool05TargetDaf(target);
            if (!isNum(countryDaf)) {
                log.error('Net-zero target year: a year after ' + TOOL05.REFERENCE_YEAR + ' is required (Eq. 1); leave it empty for a country without a net-zero target or that has reached net zero.');
            } else {
                doc.country_daf = roundTo(countryDaf, 6);
            }
        }
        var group = arr(doc.comparison_group);
        var floor;
        if (group.length) {
            floor = tool05GroupAverage(group, log);
            if (isNum(floor)) { doc.comparison_group_average_daf = roundTo(floor, 6); }
        } else {
            log.note('No comparison group is given: the Absolute DAF Floor of 1.25% takes the place of the Ambition Floor (Step 7.b; Table 2, scenario 3).');
        }
        if (!group.length || isNum(floor)) {
            daf = tool05Applicable(countryDaf, floor);
            basis = 'Calculated (Section 5): ' + (isNum(countryDaf) ? 'country DAF ' + tool05Percent(countryDaf) : 'no net-zero target') + ', ' +
                (isNum(floor) ? 'Ambition Floor ' + tool05Percent(floor) : 'Absolute DAF Floor 1.25%');
        }
        if (enumIs(doc.approach, 'Sectoral')) {
            var sectoral = tool05TargetDaf(doc.sector_net_zero_target_year);
            if (!isNum(sectoral)) {
                log.error('Sectoral approach: the net-zero target year of the sector (after ' + TOOL05.REFERENCE_YEAR + ') is required (Section 5.1.1.b).');
                daf = undefined;
            } else if (isNum(daf)) {
                doc.sector_daf = roundTo(sectoral, 6);
                if (sectoral < daf - 1e-12) {
                    log.error('Sectoral approach: the sectoral DAF (' + tool05Percent(sectoral) + ') is below the DAF from the national target (' + tool05Percent(daf) + '). The sectoral approach may only be used if it is equivalent or more ambitious (Section 5.1.1.b).');
                } else {
                    daf = sectoral;
                    basis = 'Calculated (Section 5), sectoral approach: sector DAF ' + tool05Percent(sectoral);
                }
            }
        }
        if (isNum(daf) && row && daf < row.defaultDaf - 1e-9) {
            log.warn('The calculated DAF (' + tool05Percent(daf) + ') is below the default of Table 3 for ' + name + ' (' + tool05Percent(row.defaultDaf) + '). The default values shall be used unless a justified alternative is approved (Section 6.2.1.b).');
        }
    } else {
        // default values of Table 3; without a row no comparison group is established (Step 7.b)
        fromTable = true;
        daf = row ? row.defaultDaf : TOOL05.ABSOLUTE_FLOOR;
        basis = row
            ? 'Table 3: default DAF of ' + row.name + ' (' + row.basis + '), application period 2026 to 2030'
            : 'Step 7.b: Absolute DAF Floor for a country without a comparison group in Table 3';
    }

    // Step 7.c: sectors that apply the Absolute DAF Floor unless the methodology directs otherwise
    if (sector && isNum(daf) && !enumIs(doc.determination, 'Approved alternative')) {
        if (isYes(doc.methodology_directs_otherwise)) {
            log.note('The Absolute DAF Floor of the sector "' + sector + '" is not applied: the methodology directs otherwise (Step 7.c).');
        } else {
            daf = TOOL05.ABSOLUTE_FLOOR;
            basis = 'Step 7.c: Absolute DAF Floor for the sector "' + sector + '"';
        }
    }

    if (isNum(daf)) {
        // the factor is applied as it is reported, to six decimals
        daf = roundTo(daf, 6);
        doc.daf = daf;
        doc.daf_basis = basis;
    }

    // Section 6: application to the baseline of each calendar year
    var years = arr(doc.years);
    var seen = {};
    for (var i = 0; i < years.length; i++) {
        var item = years[i];
        var y = num(item.year);
        if (!isNum(y)) {
            log.error('Years, row ' + (i + 1) + ': the calendar year is required.');
            continue;
        }
        if (seen[y]) {
            log.error('Years: ' + y + ' is entered more than once.');
            continue;
        }
        seen[y] = true;
        var applied = daf;
        if (y < TOOL05.PERIOD_START) {
            applied = 0;
            log.note(y + ': no Downward Adjustment Factor is applied; the values of this tool are effective from 1 January 2026 (Sections 6.2.1 and 6.2.2).');
        } else if (y > TOOL05.PERIOD_END && fromTable) {
            applied = undefined;
            log.error(y + ': the default values of Table 3 are for 2026 to 2030. The values of the next period are published in a later version of the tool (Section 6.3.1).');
        }
        if (!isNum(applied)) { continue; }
        item.daf = roundTo(applied, 6);
        var before = num(item.baseline_before_daf_t);
        if (isNum(before)) {
            // Eq. 3 for emission reductions, Eq. 4 for removals
            item.baseline_adjusted_t = roundTo(before * (removal ? 1 + applied : 1 - applied), 4);
        }
    }
    if (removal) {
        log.note('Removal activity: the baseline removals are adjusted upward (Eq. 4). Where the baseline removal is zero the methodology defines the approach (Section 6.1.4).');
    }

    writeLog(doc, log);
    doc.calculation_valid = log.errors.length === 0 ? 'Yes' : 'No';
    doc.tool_version = TOOL05.VERSION + ' - calculator ' + ENGINE_VERSION;
    return doc;
}

(function () {
    done(documents.map(function (item) {
        return pruneDocument(tool05Calculate(item.document.credentialSubject[0]));
    }));
})();
