// =============================================================================
// GS4GG Methodology Tool 07 D-SMART V1.0 - tool calculation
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
// Statistics: Student-t quantiles and the 90/10 confidence/precision rule.
//
// RECH v5.0 Sections 7.4.2, 8.2.4, 13.1.1.2, 14.5.2 and Tool 07 Section 10:
//   - 90/10 rule: the half-width of the two-sided 90% confidence interval shall
//     be within +/-10% of the mean.
//   - If not met (and no supplementary sampling): use the lower bound of the
//     ONE-SIDED 90% confidence interval for baseline-side parameters and the
//     upper bound of the ONE-SIDED 90% confidence interval for activity-side
//     parameters.
//
// The t-distribution is used throughout (CDM sampling standard / guideline);
// it converges to the normal distribution for large samples and is slightly
// more conservative for small ones.
// =============================================================================

/** Natural log of the gamma function (Lanczos approximation, g = 7, n = 9). */
function logGamma(x) {
    var c = [
        0.99999999999980993, 676.5203681218851, -1259.1392167224028,
        771.32342877765313, -176.61502916214059, 12.507343278686905,
        -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7
    ];
    if (x < 0.5) {
        return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
    }
    x -= 1;
    var a = c[0];
    var t = x + 7.5;
    for (var i = 1; i < 9; i++) {
        a += c[i] / (x + i);
    }
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Continued fraction for the incomplete beta function (modified Lentz). */
function betaContinuedFraction(a, b, x) {
    var tiny = 1e-300;
    var qab = a + b;
    var qap = a + 1;
    var qam = a - 1;
    var c = 1;
    var d = 1 - qab * x / qap;
    if (Math.abs(d) < tiny) { d = tiny; }
    d = 1 / d;
    var h = d;
    for (var m = 1; m <= 500; m++) {
        var m2 = 2 * m;
        var aa = m * (b - m) * x / ((qam + m2) * (a + m2));
        d = 1 + aa * d;
        if (Math.abs(d) < tiny) { d = tiny; }
        c = 1 + aa / c;
        if (Math.abs(c) < tiny) { c = tiny; }
        d = 1 / d;
        h *= d * c;
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
        d = 1 + aa * d;
        if (Math.abs(d) < tiny) { d = tiny; }
        c = 1 + aa / c;
        if (Math.abs(c) < tiny) { c = tiny; }
        d = 1 / d;
        var del = d * c;
        h *= del;
        if (Math.abs(del - 1) < 1e-15) {
            break;
        }
    }
    return h;
}

/** Regularized incomplete beta function I_x(a, b). */
function regularizedIncompleteBeta(x, a, b) {
    if (x <= 0) { return 0; }
    if (x >= 1) { return 1; }
    var lnBt = logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x);
    var bt = Math.exp(lnBt);
    if (x < (a + 1) / (a + b + 2)) {
        return bt * betaContinuedFraction(a, b, x) / a;
    }
    return 1 - bt * betaContinuedFraction(b, a, 1 - x) / b;
}

/** Cumulative distribution function of Student's t with `df` degrees of freedom. */
function tCdf(t, df) {
    var x = df / (df + t * t);
    var p = 0.5 * regularizedIncompleteBeta(x, df / 2, 0.5);
    return t >= 0 ? 1 - p : p;
}

/**
 * Quantile of Student's t: returns t such that P(T <= t) = p.
 * Solved by bisection on the CDF (monotone), accurate to ~1e-12.
 */
function tQuantile(p, df) {
    if (!(p > 0 && p < 1) || !(df > 0)) {
        return NaN;
    }
    if (p === 0.5) {
        return 0;
    }
    if (p < 0.5) {
        return -tQuantile(1 - p, df);
    }
    var lo = 0;
    var hi = 1;
    while (tCdf(hi, df) < p) {
        hi *= 2;
        if (hi > 1e12) { return Infinity; }
    }
    for (var i = 0; i < 200; i++) {
        var mid = (lo + hi) / 2;
        if (tCdf(mid, df) < p) { lo = mid; } else { hi = mid; }
        if (hi - lo < 1e-13 * Math.max(1, hi)) { break; }
    }
    return (lo + hi) / 2;
}

/**
 * Evaluate the 90/10 rule for an estimate with a known standard error.
 *
 * @param estimate point estimate (mean, proportion, ratio)
 * @param se       standard error of the estimate
 * @param df       degrees of freedom (n - 1 for a simple random sample)
 * @returns {relativePrecision, met, lowerBound90, upperBound90}
 *          relativePrecision = t(0.95, df) * se / |estimate|   (half-width of the two-sided 90% CI)
 *          lowerBound90      = estimate - t(0.90, df) * se     (lower bound of the one-sided 90% CI)
 *          upperBound90      = estimate + t(0.90, df) * se     (upper bound of the one-sided 90% CI)
 * The 90/10 rule is tested on the two-sided 90% interval (+/-10% of the estimate); when it is not
 * met, the bound of the ONE-SIDED 90% interval is applied (Tool 07 10.1.2.1 and 10.1.2.2; RECH
 * Eq. 3, Eq. 15 and Section 14).
 */
function precision9010(estimate, se, df) {
    var out = { relativePrecision: undefined, met: false, lowerBound90: undefined, upperBound90: undefined };
    if (!isNum(estimate) || !isNum(se) || !(df >= 1) || se < 0) {
        return out;
    }
    var t = tQuantile(0.95, df);
    if (estimate !== 0) {
        out.relativePrecision = t * se / Math.abs(estimate);
    } else {
        out.relativePrecision = se === 0 ? 0 : Infinity;
    }
    out.met = out.relativePrecision <= 0.10 + 1e-12;
    var t1 = tQuantile(0.90, df);
    out.lowerBound90 = estimate - t1 * se;
    out.upperBound90 = estimate + t1 * se;
    return out;
}

/** 90/10 evaluation for a sample mean given sample standard deviation and size. */
function meanPrecision(mean, sd, n) {
    if (!isNum(mean) || !isNum(sd) || !(n >= 2)) {
        return { relativePrecision: undefined, met: false, lowerBound90: undefined, upperBound90: undefined, se: undefined };
    }
    var se = sd / Math.sqrt(n);
    var r = precision9010(mean, se, n - 1);
    r.se = se;
    return r;
}

/** 90/10 evaluation for a sample proportion (binomial standard error, no finite-population correction). */
function proportionPrecision(p, n) {
    if (!isNum(p) || !(n >= 2) || p < 0 || p > 1) {
        return { relativePrecision: undefined, met: false, lowerBound90: undefined, upperBound90: undefined, se: undefined };
    }
    var se = Math.sqrt(p * (1 - p) / n);
    var r = precision9010(p, se, n - 1);
    r.se = se;
    r.lowerBound90 = Math.max(0, r.lowerBound90);
    r.upperBound90 = Math.min(1, r.upperBound90);
    return r;
}

/**
 * Ratio estimator R = sum(y) / sum(x) with its linearised standard error:
 *   var(R) ~= sum((y_i - R x_i)^2) / (n (n - 1) xbar^2)
 * Used by Tool 07 for fuel per Standard Adult Meal and cooking events per
 * household-day, where households contribute different numbers of valid days.
 */
function ratioEstimate(ys, xs) {
    var n = Math.min(ys.length, xs.length);
    var sy = 0;
    var sx = 0;
    var i;
    for (i = 0; i < n; i++) {
        sy += ys[i];
        sx += xs[i];
    }
    var out = { n: n, sumY: sy, sumX: sx, ratio: undefined, se: undefined };
    if (n < 1 || !(sx > 0)) {
        return out;
    }
    var R = sy / sx;
    out.ratio = R;
    if (n >= 2) {
        var xbar = sx / n;
        var ss = 0;
        for (i = 0; i < n; i++) {
            var e = ys[i] - R * xs[i];
            ss += e * e;
        }
        out.se = Math.sqrt(ss / (n * (n - 1))) / xbar;
    }
    return out;
}

/**
 * Precision of an estimate from a sample that is treated as one simple random sample although
 * it was collected in groups (age cohorts). The groups' observations are pooled:
 *   s^2 = [ sum (n_g - 1) s_g^2 + sum n_g (m_g - m)^2 ] / (n - 1),  m = sum n_g m_g / n
 *   SE  = s / sqrt(n),  degrees of freedom n - 1
 * groups: [{ n, mean, sd }]. Returns { n, se, df } (se undefined if it cannot be computed).
 */
function pooledStandardError(groups) {
    var n = 0;
    var sum = 0;
    var i;
    for (i = 0; i < groups.length; i++) {
        if (!(groups[i].n >= 1) || !isNum(groups[i].mean)) { return { n: 0, se: undefined, df: 0 }; }
        n += groups[i].n;
        sum += groups[i].n * groups[i].mean;
    }
    if (n < 2) { return { n: n, se: undefined, df: 0 }; }
    var m = sum / n;
    var ss = 0;
    for (i = 0; i < groups.length; i++) {
        var g = groups[i];
        if (g.n >= 2 && !isNum(g.sd)) { return { n: n, se: undefined, df: n - 1 }; }
        ss += (g.n - 1) * (g.n >= 2 ? g.sd * g.sd : 0) + g.n * (g.mean - m) * (g.mean - m);
    }
    return { n: n, se: Math.sqrt(ss / (n - 1) / n), df: n - 1 };
}

/**
 * Upper tail of the F distribution: P(F(d1, d2) > f).
 * P = I_x(d2 / 2, d1 / 2) with x = d2 / (d2 + d1 f).
 */
function fUpperTail(f, d1, d2) {
    if (!isNum(f) || !(d1 > 0) || !(d2 > 0)) { return undefined; }
    if (f <= 0) { return 1; }
    return regularizedIncompleteBeta(d2 / (d2 + d1 * f), d2 / 2, d1 / 2);
}

/**
 * Welch's test for a difference between the means of several groups of values (the seasons of
 * a KPT) without assuming equal variances. With two groups it is Welch's two-sample t-test
 * (F = t^2, two-sided p); with more it is Welch's analysis of variance:
 *   w_g = n_g / s_g^2,  W = sum w_g,  m = sum w_g m_g / W
 *   L   = sum (1 - w_g / W)^2 / (n_g - 1)
 *   F   = [ sum w_g (m_g - m)^2 / (k - 1) ] / [ 1 + 2 (k - 2) L / (k^2 - 1) ]
 *   df1 = k - 1,  df2 = (k^2 - 1) / (3 L),  p = P(F(df1, df2) > F)
 * groups: [[values], ...]. Returns { f, df1, df2, p } (undefined values if it cannot be computed:
 * fewer than two groups, or a group with fewer than two values). When the values of a group do
 * not vary, p is 0 if the group means differ (f is then undefined) and 1 if they do not.
 */
function welchTest(groups) {
    var out = { f: undefined, df1: undefined, df2: undefined, p: undefined };
    var k = groups.length;
    var g;
    var i;
    if (k < 2) { return out; }
    var means = [];
    var vars = [];
    var flat = false;
    for (g = 0; g < k; g++) {
        var n = groups[g].length;
        if (n < 2) { return out; }
        var m = 0;
        for (i = 0; i < n; i++) {
            if (!isNum(groups[g][i])) { return out; }
            m += groups[g][i];
        }
        m = m / n;
        var ss = 0;
        for (i = 0; i < n; i++) { ss += (groups[g][i] - m) * (groups[g][i] - m); }
        means.push(m);
        vars.push(ss / (n - 1));
        if (!(vars[g] > 0)) { flat = true; }
    }
    out.df1 = k - 1;
    if (flat) {
        var differ = false;
        for (g = 1; g < k; g++) { if (Math.abs(means[g] - means[0]) > 1e-12 * Math.max(1, Math.abs(means[0]))) { differ = true; } }
        out.f = differ ? undefined : 0;
        out.p = differ ? 0 : 1;
        return out;
    }
    var W = 0;
    var mw = 0;
    for (g = 0; g < k; g++) {
        var w = groups[g].length / vars[g];
        W += w;
        mw += w * means[g];
    }
    mw = mw / W;
    var between = 0;
    var lambda = 0;
    for (g = 0; g < k; g++) {
        var wg = groups[g].length / vars[g];
        between += wg * (means[g] - mw) * (means[g] - mw);
        lambda += (1 - wg / W) * (1 - wg / W) / (groups[g].length - 1);
    }
    out.f = (between / (k - 1)) / (1 + 2 * (k - 2) * lambda / (k * k - 1));
    out.df2 = (k * k - 1) / (3 * lambda);
    out.p = fUpperTail(out.f, out.df1, out.df2);
    return out;
}

/**
 * Season table of a KPT or field test (RECH Annex 2, A2.3.6): one line per season with its name
 * and its number of days in the year, separated by a semicolon, for example
 *     dry; 245
 *     wet; 120
 * The days add up to 365, or to totalDays when the technology is used for part of the year only
 * (decision A19: the days of use per year declared for the scenario pair). Returns null if no
 * table is given, otherwise [{ name, key, days, weight }] with weight = days / total ([] on error).
 */
function parseSeasonTable(text, label, log, totalDays) {
    var required = isNum(totalDays) ? totalDays : 365;
    if (text === undefined || text === null || String(text).trim() === '') {
        return null;
    }
    var lines = String(text).split(/\r?\n/);
    var seasons = [];
    var seen = {};
    var total = 0;
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (line === '') { continue; }
        var parts = line.indexOf(';') >= 0 ? line.split(';') : (line.indexOf('\t') >= 0 ? line.split('\t') : line.split(/\s+/));
        var name = (parts[0] || '').trim();
        var days = parts.length === 2 ? Number(parts[1].trim()) : NaN;
        if (name === '' || !isNum(days) || !(days > 0) || isNum(Number(name))) {
            log.error(label + ': season ' + (i + 1) + ' is not valid (a name that is not a number, a semicolon, then its number of days in the year).');
            return [];
        }
        var key = name.toLowerCase();
        if (seen[key]) {
            log.error(label + ': season "' + name + '" is listed more than once.');
            return [];
        }
        seen[key] = true;
        total += days;
        seasons.push({ name: name, key: key, days: days });
    }
    if (seasons.length < 2) {
        log.error(label + ': a season table needs at least two seasons; leave it empty for a KPT that is not weighted by season.');
        return [];
    }
    if (Math.abs(total - required) > 1e-9) {
        log.error(label + ': the days of the seasons add up to ' + roundTo(total, 4) + '; they have to add up to ' + required +
            (required === 365 ? ' (Annex 2, A2.3.6).' : ', the days of use per year declared for the scenario pair (Annex 2, A2.3.6; A19).'));
        return [];
    }
    for (var s = 0; s < seasons.length; s++) { seasons[s].weight = seasons[s].days / required; }
    return seasons;
}

/**
 * Season-weighted mean of values that carry a season index (RECH Annex 2, A2.3.6):
 *   mean = sum_s w_s m_s,   SE = sqrt( sum_s w_s^2 s_s^2 / n_s ),   df = n - (number of seasons)
 * values[i] belongs to season index seasonOf[i]; seasons: [{ weight }].
 * Returns { mean, se, df, n, bySeason: [{ n, mean, sd }], groups } (se undefined if a season has
 * fewer than two values; mean undefined if a season has none).
 */
function seasonWeightedMean(values, seasonOf, seasons) {
    var groups = [];
    var s;
    for (s = 0; s < seasons.length; s++) { groups.push([]); }
    for (var i = 0; i < values.length; i++) { groups[seasonOf[i]].push(values[i]); }
    var out = { mean: 0, se: 0, df: values.length - seasons.length, n: values.length, bySeason: [], groups: groups };
    var variance = 0;
    for (s = 0; s < seasons.length; s++) {
        var g = groups[s];
        var m;
        var sd;
        if (g.length >= 1) {
            m = 0;
            for (i = 0; i < g.length; i++) { m += g[i]; }
            m = m / g.length;
        }
        if (g.length >= 2) {
            var ss = 0;
            for (i = 0; i < g.length; i++) { ss += (g[i] - m) * (g[i] - m); }
            sd = Math.sqrt(ss / (g.length - 1));
        }
        out.bySeason.push({ n: g.length, mean: m, sd: sd });
        if (isNum(m) && isNum(out.mean)) { out.mean += seasons[s].weight * m; } else { out.mean = undefined; }
        if (isNum(sd) && isNum(variance)) { variance += seasons[s].weight * seasons[s].weight * sd * sd / g.length; } else { variance = undefined; }
    }
    out.se = isNum(variance) ? Math.sqrt(variance) : undefined;
    return out;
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
// GS4GG Methodology Tool 07 - Digital Stove Monitoring, Analysis and Reporting
// Tool (D-SMART), Version 1.0 (GS4GG PAA MT400-07, published 05/05/2026).
//
// The tool is a data-collection framework: it produces the empirical inputs
// that are fed into the parent methodology equations (RECH V5.0). It never
// replaces the parent's caps, DAF or leakage rules (Tool 07 Sections 2.2.2, 9.1.1).
//
// Implemented here:
//   Eq. 1  U_p,y   = OR_p,y x min(1, CE_p,y / CE_KPT,p)                 (9.1.2)
//   Eq. 2  P_x,mean = (sum Fuel_x / sum SAM_x) x SAM_avg,p               (9.1.4)
//   Eq. 3  N_p,b,y = sum_n min(t_f - t_i, t_f - t_sale,n)                (9.1.5)
//   Section 9.1.3   Hawthorne exemption HE_ind = 1.0 (full application)
//   Section 10      90/10 rule on the household total per Standard Adult Meal, directional bounds
//   Section 11.4.d  CSM usage safeguard (CE_KPT,p < 0.14 CE/day -> no ER)
//   Annex A.1.1.2   age-cohort weighting of long-term usage intensity
//   Annex A.3 fn 13 algorithm error-rate discount (> 5%)
//   Annex A.4.1.1.c penalty for CSM loss rate > 20% (lower bound for CE_p,y)
//   Annex B.2.2     zero-consumption days are kept
//   Annex B.4.2     moisture content -> dry mass conversion, NCV alignment (6.2.3.1)
//   Annex B.5       Standard Adult equivalence factors
//   Annex B.7.2.2.c households with fewer than 3 valid days are removed
//   Annex D.4       Baseline Field Test household eligibility
// =============================================================================

var DSMART = {
    MIN_VALID_DAYS: 3,                 // Annex B.3.1.1, B.7.2.2.c
    SEASON_TEST_ALPHA: 0.05,           // significance level of the test for a difference between seasons
    FUEL_PROVISION_DISCOUNT: 0.20,     // RECH Annex 2, A2.3.2.b, applied to the Baseline Field Test
    FUEL_PROVISION_MIN_SHARE: 0.40,    // RECH Annex 2, A2.3.2 ("a significant portion (e.g., >40%)")
    MIN_SAMPLE_HOUSEHOLDS: 50,         // Sections 11.2.1.a, 11.2.1.3.c, 11.7.1
    CSM_USAGE_SAFEGUARD: 0.14,         // Section 11.4.d (cooking events per day)
    CSM_LOSS_RATE_LIMIT: 0.20,         // Annex A.4.1.1.c
    ALGORITHM_ERROR_LIMIT: 0.05,       // Annex A.3 footnote 13
    SOCIOECONOMIC_TOLERANCE: 0.20,     // Annex D.4.1.1.c (+/- 20%)
    SA_CHILD: 0.5,                     // Annex B.5: child 0-14 years
    SA_FEMALE: 0.8,                    // female over 14 years
    SA_MALE: 1.0,                      // male 15-59 years
    SA_ELDER_MALE: 0.8,                // male over 59 years
    // Defaults used to weight fuels in the precision metric when the fuel list gives none
    // (RECH ICS 8 to ICS 13; charcoal with production emissions at WCCF 4:1; typical
    // baseline device efficiency). The parent methodology passes its own values.
    FUEL_DEFAULTS: {
        WOOD: { NCV: 0.0156, EF: 121.46, EFFICIENCY: 15 },
        CHARCOAL: { NCV: 0.0295, EF: 298.65, EFFICIENCY: 25 }
    }
};

/** Annex B.5: Standard Adult Meals of one household over its valid measurement days. */
function dsmartHouseholdSam(h) {
    var direct = num(h.standard_adult_meals);
    if (isNum(direct)) {
        return direct;
    }
    var c = num(h.child_meals);
    var f = num(h.female_meals);
    var m = num(h.male_meals);
    var e = num(h.elder_male_meals);
    if (!isNum(c) && !isNum(f) && !isNum(m) && !isNum(e)) {
        return undefined;
    }
    return DSMART.SA_CHILD * (c || 0) + DSMART.SA_FEMALE * (f || 0) +
        DSMART.SA_MALE * (m || 0) + DSMART.SA_ELDER_MALE * (e || 0);
}

/**
 * Annex B.4.2 and Section 6.2.3.1: convert an as-weighed fuel mass according
 * to the declared moisture handling.
 *   wet basis: Fuel_dry = Fuel_wet x (1 - MC_wet)
 *   dry basis: Fuel_dry = Fuel_wet / (1 + MC_dry)
 *   normalised: Fuel_ref = Fuel_dry / (1 - MC_ref,wet)
 */
function dsmartConvertMass(massKg, fuel, householdMoisturePct, log) {
    var handling = moistureHandlingCode(fuel.moisture_handling);
    if (handling === 'AS_WEIGHED') {
        return massKg;
    }
    var mcPct = num(householdMoisturePct, num(fuel.moisture_content_pct));
    if (!isNum(mcPct) || mcPct < 0) {
        log.error('Fuel "' + fuel.fuel_name + '": moisture content is required for the selected moisture handling.');
        return massKg;
    }
    var mc = mcPct / 100;
    var dry;
    if (enumIs(fuel.moisture_basis, 'Dry')) {
        dry = massKg / (1 + mc);
    } else {
        if (mc >= 1) {
            log.error('Fuel "' + fuel.fuel_name + '": wet-basis moisture content must be below 100%.');
            return massKg;
        }
        dry = massKg * (1 - mc);
    }
    if (handling === 'DRY') {
        return dry;
    }
    var refPct = num(fuel.reference_moisture_content_pct);
    if (!isNum(refPct) || refPct < 0 || refPct >= 100) {
        log.error('Fuel "' + fuel.fuel_name + '": reference moisture content (wet basis) of the NCV is required to normalise dry mass.');
        return dry;
    }
    return dry / (1 - refPct / 100);
}

function dsmartFuelKey(name) {
    return String(name || '').trim().toLowerCase();
}

/**
 * Process one field test (BFT or PFT): validate households and aggregate fuel and Standard
 * Adult Meals. Each valid household gives one pair (fuel of each fuel type, Standard Adult
 * Meals) for Eq. 2 and its 90/10 test.
 *
 * @param test    field test document (mutated: outputs are written back)
 * @param kind    'BFT' or 'PFT'
 * @returns summary used by dsmartCalculate
 */
function dsmartProcessFieldTest(test, kind, log) {
    var fuels = arr(test.fuels);
    var households = arr(test.households);
    var summary = {
        kind: kind,
        fuels: fuels,
        householdsValid: 0,
        householdsExcluded: 0,
        sumSam: 0,
        householdDays: 0,
        perFuel: {},
        ce: undefined
    };
    var i;
    var j;

    if (fuels.length === 0) {
        log.error(kind + ': at least one fuel type must be declared.');
    }
    for (i = 0; i < fuels.length; i++) {
        summary.perFuel[dsmartFuelKey(fuels[i].fuel_name)] = { ys: [], sum: 0, fuel: fuels[i] };
    }
    {
        var sams = [];
        var days = [];
        var events = [];
        var eventsAvailable = true;
        // RECH Annex 2, A2.3.2 applied to the digital KPT: households provided with fuel are
        // identified with the type and quantity provided; in the Baseline Field Test their
        // consumption is discounted by 20%.
        var providedCount = 0;
        var providedKg = {};
        // RECH Annex 2, A2.3.6: a field test conducted in several seasons is weighted by the days
        // of each season. The season of each household is one of the season table.
        var seasons = parseSeasonTable(test.seasons, kind, log);
        var seasonsOk = seasons !== null && seasons.length > 0;
        var seasonBlocked = seasons !== null && seasons.length === 0;
        var seasonOf = [];
        var retail = num(test.activity_technology_retail_price);
        var wtpRequired = isYes(test.wtp_assessment_required);
        for (i = 0; i < households.length; i++) {
            var h = households[i];
            var label = kind + ' household ' + (h.household_id || (i + 1));
            var validDays = num(h.valid_measurement_days, 0);
            var reason = null;

            // Annex B.7.2.2.c: fewer than 3 valid days -> the whole household is removed.
            if (validDays < DSMART.MIN_VALID_DAYS) {
                reason = 'fewer than ' + DSMART.MIN_VALID_DAYS + ' valid measurement days';
            }
            if (!reason && kind === 'BFT') {
                // Annex D.4.1.1: deterministic eligibility criteria of BFT households.
                if (isYes(h.owns_activity_technology)) {
                    reason = 'owns the activity technology (Annex D.4.1.1.b)';
                }
                var score = num(h.socioeconomic_score);
                var matched = num(h.matched_pft_socioeconomic_score);
                if (!reason && isNum(score) && isNum(matched) && matched !== 0 &&
                    Math.abs(score - matched) / Math.abs(matched) > DSMART.SOCIOECONOMIC_TOLERANCE + 1e-12) {
                    reason = 'socioeconomic score outside +/-20% of the matched PFT household (Annex D.4.1.1.c)';
                }
                if (!reason && wtpRequired) {
                    var wtp = num(h.willingness_to_pay);
                    if (!isNum(wtp) || !isNum(retail)) {
                        reason = 'willingness to pay or retail price missing (Annex D.4.1.1.d)';
                    } else if (wtp < retail) {
                        reason = 'willingness to pay below the retail price (Annex D.4.1.1.d)';
                    }
                }
            }
            if (!reason && kind === 'PFT' && h.owns_activity_technology !== undefined &&
                h.owns_activity_technology !== null && h.owns_activity_technology !== '' &&
                !isYes(h.owns_activity_technology)) {
                // Section 11.2.1.1.c: the PFT is only carried out in households that still own their stove.
                reason = 'does not own the activity technology (Section 11.2.1.1.c)';
            }
            var sam = dsmartHouseholdSam(h);
            if (!reason && !isNum(sam)) {
                reason = 'Standard Adult Meals not provided';
            }
            if (reason) {
                summary.householdsExcluded++;
                log.note(label + ' excluded: ' + reason + '.');
                h.included_in_analysis = 'No';
                h.exclusion_reason = reason;
                continue;
            }
            h.included_in_analysis = 'Yes';
            h.exclusion_reason = '';
            var seasonName = h.season === undefined || h.season === null ? '' : String(h.season).trim();
            if (seasonsOk) {
                var seasonIndex = undefined;   // reset for every household
                for (j = 0; j < seasons.length; j++) {
                    if (seasons[j].key === seasonName.toLowerCase()) { seasonIndex = j; }
                }
                if (seasonIndex === undefined) {
                    log.error(label + ': the season of the household ("' + seasonName + '") is not one of the season table of the field test.');
                    seasonBlocked = true;
                }
                seasonOf.push(seasonIndex);
            } else if (seasonName !== '' && seasons === null) {
                log.error(label + ': a season is entered for the household, but the field test has no season table.');
                seasonBlocked = true;
            }
            h.standard_adult_meals_applied = roundTo(sam, 4);
            summary.householdsValid++;
            sams.push(sam);
            days.push(validDays);
            summary.sumSam += sam;
            summary.householdDays += validDays;
            if (!(sam > 0)) {
                log.error(label + ': Standard Adult Meals must be greater than zero.');
            }

            // Fuel masses (zero-consumption households stay in the data set, Annex B.2.2).
            var seen = {};
            var consumption = arr(h.fuel_consumption);
            var wasProvided = isYes(h.fuel_provided);
            var givenHere = 0;
            for (j = 0; j < consumption.length; j++) {
                var key = dsmartFuelKey(consumption[j].fuel_name);
                var bucket = summary.perFuel[key];
                if (!bucket) {
                    log.error(label + ': fuel "' + consumption[j].fuel_name + '" is not declared in the fuel list of the field test.');
                    continue;
                }
                var mass = num(consumption[j].fuel_mass_kg);
                if (!isNum(mass)) {
                    log.error(label + ': the mass of "' + consumption[j].fuel_name + '" is missing; enter 0 for a fuel that was not used.');
                    continue;
                }
                if (mass < 0) {
                    log.error(label + ': negative fuel mass for "' + consumption[j].fuel_name + '".');
                    mass = 0;
                }
                seen[key] = (seen[key] || 0) + dsmartConvertMass(mass, bucket.fuel, consumption[j].moisture_content_pct, log);
                var given = num(consumption[j].fuel_provided_kg);
                if (isNum(given) && given < 0) {
                    log.error(label + ': negative quantity of fuel provided for "' + consumption[j].fuel_name + '".');
                } else if (isNum(given) && given > 0) {
                    if (!wasProvided) {
                        log.error(label + ': a quantity of "' + consumption[j].fuel_name + '" provided is entered, but the household is not marked as provided with fuel.');
                    } else {
                        givenHere += given;
                        providedKg[key] = (providedKg[key] || 0) + given;
                    }
                }
            }
            if (wasProvided) {
                providedCount++;
                if (!(givenHere > 0)) {
                    log.error(label + ': the household is marked as provided with fuel; enter the quantity provided for each fuel concerned (RECH Annex 2, A2.3.2).');
                }
            }
            var provisionFactor = wasProvided && kind === 'BFT' ? 1 - DSMART.FUEL_PROVISION_DISCOUNT : 1;
            for (j = 0; j < fuels.length; j++) {
                var k = dsmartFuelKey(fuels[j].fuel_name);
                var y = (seen[k] || 0) * provisionFactor;
                summary.perFuel[k].ys.push(y);
                summary.perFuel[k].sum += y;
            }
            if (kind === 'PFT') {
                var ev = num(h.cooking_events);
                if (isNum(ev)) {
                    events.push(ev);
                } else {
                    eventsAvailable = false;
                }
            }
        }
        summary.sams = sams;
        summary.days = days;
        if (seasonsOk && !seasonBlocked) {
            var perSeason = [];
            for (i = 0; i < seasons.length; i++) { perSeason.push({ n: 0, sam: 0, days: 0 }); }
            for (i = 0; i < seasonOf.length; i++) {
                perSeason[seasonOf[i]].n++;
                perSeason[seasonOf[i]].sam += sams[i];
                perSeason[seasonOf[i]].days += days[i];
            }
            var samPerDay = 0;
            for (i = 0; i < seasons.length; i++) {
                if (perSeason[i].n < 2) {
                    log.error(kind + ': season "' + seasons[i].name + '" has ' + perSeason[i].n + ' valid household(s); at least two are required in every season of the table.');
                    seasonBlocked = true;
                } else {
                    samPerDay += seasons[i].weight * perSeason[i].sam / perSeason[i].days;
                }
            }
            if (!seasonBlocked) {
                summary.seasons = seasons;
                summary.seasonOf = seasonOf;
                summary.samPerDay = samPerDay;        // season-weighted Standard Adult Meals per household-day
            }
        }
        summary.seasonBlocked = seasonBlocked;
        var declaredProvided = isYes(test.fuel_provided);
        if (declaredProvided && providedCount === 0) {
            log.error(kind + ': fuel is declared as provided to households, but no valid household is marked as provided with fuel (RECH Annex 2, A2.3.2.a).');
        } else if (!declaredProvided && providedCount > 0) {
            log.error(kind + ': ' + providedCount + ' household(s) are marked as provided with fuel; answer "Yes" to the question on fuel provision of the field test (RECH Annex 2, A2.3.2).');
        }
        test.fuel_provided_households = providedCount;
        for (i = 0; i < fuels.length; i++) {
            fuels[i].fuel_provided_kg_total = providedCount > 0 ? roundTo(providedKg[dsmartFuelKey(fuels[i].fuel_name)] || 0, 6) : undefined;
        }
        if (providedCount > 0) {
            log.note(kind + ': ' + providedCount + ' of ' + summary.householdsValid + ' valid households were provided with fuel (RECH Annex 2, A2.3.2)' +
                (kind === 'BFT' ? '; their measured consumption is discounted by 20%.' : '; no discount applies to the Project Field Test.'));
            var shareDaily = num(test.daily_collection_share_pct);
            if (!isNum(shareDaily) || shareDaily < 0 || shareDaily > 100) {
                log.error(kind + ': fuel was provided, so the share of the sampled households that normally collect fuel daily and cannot store a full day\'s fuel (%) is required (RECH Annex 2, A2.3.2).');
            } else if (shareDaily <= DSMART.FUEL_PROVISION_MIN_SHARE * 100) {
                log.warn(kind + ': ' + shareDaily + '% of the sampled households normally collect fuel daily and cannot store it. RECH Annex 2, A2.3.2 allows fuel provision only if this applies to a significant portion of the sample (e.g. more than 40%).');
            }
        }
        if (kind === 'PFT' && eventsAvailable && events.length > 0) {
            // D-SMART 5: "mean value ... across the sampled households" - mean of the household
            // daily rates (the same estimator as the long-term CE_p,y across CSMs).
            var rates = [];
            var rateSum = 0;
            for (i = 0; i < events.length; i++) {
                rates.push(events[i] / days[i]);
                rateSum += events[i] / days[i];
            }
            var rateMean = rateSum / rates.length;
            var rateSs = 0;
            for (i = 0; i < rates.length; i++) {
                rateSs += (rates[i] - rateMean) * (rates[i] - rateMean);
            }
            summary.ce = {
                ratio: rateMean,
                n: rates.length,
                df: rates.length - 1,
                se: rates.length >= 2 ? Math.sqrt(rateSs / (rates.length - 1) / rates.length) : undefined
            };
            if (summary.seasons) {
                // the Project Field Test is weighted by season, so is its cooking-event rate
                var ceSeason = seasonWeightedMean(rates, summary.seasonOf, summary.seasons);
                summary.ce = { ratio: ceSeason.mean, n: rates.length, df: ceSeason.df, se: ceSeason.se };
            }
        }
    }

    if (summary.householdsValid < DSMART.MIN_SAMPLE_HOUSEHOLDS) {
        log.warn(kind + ': ' + summary.householdsValid + ' valid households; the minimum sample size is ' +
            DSMART.MIN_SAMPLE_HOUSEHOLDS + ' households per credited stratum or age cohort (Section 11.2.1.3.c).');
    }
    if (!(summary.sumSam > 0)) {
        log.error(kind + ': total Standard Adult Meals must be greater than zero.');
    }

    test.households_valid = summary.householdsValid;
    test.households_excluded = summary.householdsExcluded;
    test.sum_standard_adult_meals = roundTo(summary.sumSam, 4);
    test.household_days = roundTo(summary.householdDays, 4);
    test.sam_per_household_day = isNum(summary.samPerDay) ? roundTo(summary.samPerDay, 6)
        : (summary.householdDays > 0 ? roundTo(summary.sumSam / summary.householdDays, 6) : undefined);
    return summary;
}

/** Which household total the 90/10 rule is evaluated on. */
function precisionMetricCode(v) {
    return enumIs(v, 'Total emissions') ? 'EMISSIONS' : 'ENERGY';
}

/**
 * Weight of one kg of a fuel in the precision metric:
 *   useful energy: NCV x thermal efficiency of the device (baseline: typical value of the
 *                  baseline device; activity: documented efficiency of the activity device)
 *   emissions:     NCV x emission factor
 * Returns undefined if a value is missing.
 */
function dsmartFuelWeight(fuel, metric, kind) {
    var type = fuelTypeCode(fuel.fuel_type);
    var def = DSMART.FUEL_DEFAULTS[type] || {};
    var ncv = num(fuel.ncv_tj_per_t, def.NCV);
    if (!isNum(ncv)) { return undefined; }
    if (metric === 'EMISSIONS') {
        var ef = num(fuel.ef_t_per_tj, def.EF);
        return isNum(ef) ? ncv * ef : undefined;
    }
    // A typical efficiency exists for baseline devices only; the activity device is documented.
    var eff = num(fuel.stove_efficiency_pct, kind === 'BFT' ? def.EFFICIENCY : undefined);
    return isNum(eff) && eff > 0 ? ncv * eff / 100 : undefined;
}

/**
 * Eq. 2 for every fuel of a field test, with the Section 10 uncertainty rule.
 * direction: 'LOWER' for the baseline (BFT), 'UPPER' for the activity (PFT).
 *
 *   P_x,mean,f = (sum Fuel_x,f / sum SAM_x) x SAM_avg,p                       (Eq. 2)
 *
 * SAM_avg,p is a fixed value of the target population: its sampling variation is not part of
 * the uncertainty of P_x,mean.
 *
 * The 90/10 rule is evaluated once per field test on the estimator of Eq. 2 applied to the
 * TOTAL of all fuels, with the HOUSEHOLDS as the sample (one pair per household):
 *   Y_h = sum_f Fuel_h,f x w_f    useful energy (w_f = NCV x efficiency) or emissions
 *                                 (w_f = NCV x EF); for a single fuel Y_h = Fuel_h (w = 1)
 *   X_h = SAM_h
 *   R   = sum Y_h / sum X_h       (ratio of sums, as Eq. 2)
 *   SE(R) = sqrt( sum (Y_h - R X_h)^2 / (n (n - 1)) ) / mean X     (linearised ratio estimator)
 *   relative precision = t(0.95, n - 1) x SE(R) / R,  n = valid households
 * SAM_avg,p multiplies R and cancels out of the relative precision. If the rule is not met,
 * every fuel is multiplied by the same factor: the bound of the one-sided 90% confidence
 * interval of R divided by R, i.e. 1 - t(0.90, n - 1) x SE(R) / R for the baseline and
 * 1 + t(0.90, n - 1) x SE(R) / R for the activity (Section 10.1.2.1 and 10.1.2.2).
 */
function dsmartFuelResults(summary, test, samAvgP, direction, metric, log) {
    var fuels = summary.fuels;
    var kind = summary.kind;
    var i;
    for (i = 0; i < fuels.length; i++) {
        fuels[i].sum_fuel_kg = roundTo(summary.perFuel[dsmartFuelKey(fuels[i].fuel_name)].sum, 6);
    }
    if (!(summary.sumSam > 0) || !isNum(samAvgP)) {
        return;
    }

    var met;
    var relative;
    var factor;
    var ratio;
    var seasonTest;
    var seasonsCompared = false;
    var eachSeasonMet = true;
    var seasonPrecision = [];
    var n = summary.sams ? summary.sams.length : 0;
    // weights of the fuels in the total (with one fuel the weight cancels out)
    var weights = [];
    var weightsKnown = true;
    for (i = 0; i < fuels.length; i++) {
        var w = fuels.length === 1 ? 1 : dsmartFuelWeight(fuels[i], metric, kind);
        if (!isNum(w)) {
            weightsKnown = false;
            log.error(kind + ' fuel "' + fuels[i].fuel_name + '": ' +
                (metric === 'EMISSIONS' ? 'NCV and emission factor are' : 'NCV and the thermal efficiency of the device are') +
                ' required to add the fuels up for the 90/10 rule.');
        }
        weights.push(w);
    }
    if (weightsKnown && n > 0) {
        var ys = [];
        for (var u = 0; u < n; u++) {
            var total = 0;
            for (i = 0; i < fuels.length; i++) {
                total += summary.perFuel[dsmartFuelKey(fuels[i].fuel_name)].ys[u] * weights[i];
            }
            ys.push(total);
        }
        var est = ratioEstimate(ys, summary.sams);
        var prec = precision9010(est.ratio, est.se, n - 1);
        if (summary.seasons) {
            // R = sum_s w_s R_s, with R_s the ratio of sums of season s (Eq. 2 within the season);
            // SE = sqrt(sum_s w_s^2 SE(R_s)^2), n - (number of seasons) degrees of freedom
            var k = summary.seasons.length;
            var bySeason = [];
            var s;
            for (s = 0; s < k; s++) { bySeason.push({ ys: [], xs: [], r: [] }); }
            for (u = 0; u < n; u++) {
                var sidx = summary.seasonOf[u];
                bySeason[sidx].ys.push(ys[u]);
                bySeason[sidx].xs.push(summary.sams[u]);
                bySeason[sidx].r.push(ys[u] / summary.sams[u]);
            }
            var rW = 0;
            var varW = 0;
            var groups = [];
            for (s = 0; s < k; s++) {
                var es = ratioEstimate(bySeason[s].ys, bySeason[s].xs);
                // 90/10 of the season on its own
                var ps = precision9010(es.ratio, es.se, bySeason[s].ys.length - 1);
                if (!ps.met) { eachSeasonMet = false; }
                seasonPrecision.push(ps.relativePrecision);
                rW += summary.seasons[s].weight * es.ratio;
                varW += summary.seasons[s].weight * summary.seasons[s].weight * es.se * es.se;
                groups.push(bySeason[s].r);
            }
            est = { ratio: rW, se: Math.sqrt(varW) };
            prec = precision9010(est.ratio, est.se, n - k);
            seasonTest = eachSeasonMet ? welchTest(groups) : null;
            seasonsCompared = true;
        }
        ratio = est.ratio;
        met = prec.met;
        relative = prec.relativePrecision;
        if (summary.seasonBlocked) {
            met = false;
            relative = undefined;
        } else if (!isNum(est.se) || !(est.ratio > 0)) {
            log.error(kind + ': the standard error cannot be computed (at least two valid households with fuel consumption are required).');
        } else {
            factor = met ? 1 : (direction === 'LOWER' ? Math.max(0, prec.lowerBound90 / est.ratio) : prec.upperBound90 / est.ratio);
        }
    }
    summary.precision = { met: !!met, relative: relative, factor: factor, sampleSize: n };
    test.precision_sample_size = n;
    test.precision_metric_per_sam = roundTo(ratio, 9);
    test.relative_precision = roundTo(relative, 6);
    test.precision_met = met ? 'Yes' : 'No';
    test.bound_factor = roundTo(factor, 9);
    if (!met) {
        log.note(kind + ': 90/10 precision not met (' + (isNum(relative) ? (relative * 100).toFixed(2) + '%' : 'n/a') +
            '); every fuel is set to the ' + (direction === 'LOWER' ? 'lower' : 'upper') +
            ' bound of the one-sided 90% confidence interval (factor ' + roundTo(factor, 6) + ').');
    }

    var seasonParts = [];
    for (i = 0; i < fuels.length; i++) {
        var fuel = fuels[i];
        var bucket = summary.perFuel[dsmartFuelKey(fuel.fuel_name)];
        var perSam = bucket.sum / summary.sumSam;          // sum Fuel_x / sum SAM_x
        if (summary.seasons) {
            // annualised: sum_s (Days_s / 365) x (sum Fuel_s / sum SAM_s)   (RECH Annex 2, A2.3.6)
            perSam = 0;
            for (var q = 0; q < summary.seasons.length; q++) {
                var fuelS = 0;
                var samS = 0;
                for (var hq = 0; hq < summary.sams.length; hq++) {
                    if (summary.seasonOf[hq] === q) { fuelS += bucket.ys[hq]; samS += summary.sams[hq]; }
                }
                perSam += summary.seasons[q].weight * fuelS / samS;
                seasonParts[q] = (seasonParts[q] ? seasonParts[q] + ', ' : summary.seasons[q].name + ' (' + summary.seasons[q].days + ' days): ') +
                    fuel.fuel_name + ' ' + roundTo(fuelS / samS, 6) + ' kg/SAM';
            }
        }
        var mean = perSam * samAvgP;                       // Eq. 2 (kg/household/day)
        var applied = isNum(factor) ? mean * factor : undefined;
        bucket.result = { mean: mean, applied: applied };
        fuel.fuel_per_sam_kg = roundTo(perSam, 9);
        fuel.p_mean_kg_day = roundTo(mean, 9);
        // Section 10.1.2: mean if 90/10 is met, otherwise the conservative bound.
        fuel.p_applied_kg_day = roundTo(applied, 9);
    }
    // Difference between the seasons: Welch's test on the household totals per SAM. The seasons
    // are only compared when each of them meets 90/10 on its own.
    for (var sp = 0; summary.seasons && sp < summary.seasons.length; sp++) {
        if (seasonParts[sp] !== undefined && isNum(seasonPrecision[sp])) {
            seasonParts[sp] += ', 90/10 precision ' + (seasonPrecision[sp] * 100).toFixed(1) + '%';
        }
    }
    test.season_summary = summary.seasons ? seasonParts.join('; ') : undefined;
    test.season_precision_met = undefined;
    test.season_f_statistic = undefined;
    test.season_p_value = undefined;
    test.season_difference_significant = undefined;
    test.single_season_next = undefined;
    if (summary.seasons && seasonsCompared) {
        test.season_precision_met = eachSeasonMet ? 'Yes' : 'No';
        if (seasonTest) {
            var significant = isNum(seasonTest.p) && seasonTest.p < DSMART.SEASON_TEST_ALPHA;
            test.season_f_statistic = roundTo(seasonTest.f, 6);
            test.season_p_value = roundTo(seasonTest.p, 6);
            test.season_difference_significant = significant ? 'Yes' : 'No';
            test.single_season_next = significant ? 'No' : 'Yes';
            if (significant) {
                log.note(kind + ': the consumption per Standard Adult Meal differs between the seasons (Welch test, p = ' + roundTo(seasonTest.p, 4) + ' < 0.05); the next field test is to be conducted across the seasons again.');
            } else {
                log.note(kind + ': every season meets 90/10 and no statistically significant difference between the seasons is detected (Welch test, p = ' + roundTo(seasonTest.p, 4) + ', not below 0.05). The next field test may be conducted in a single season; this field test remains weighted by season.');
            }
        } else {
            test.season_difference_significant = 'Not assessed';
            test.single_season_next = 'No';
            log.note(kind + ': at least one season does not meet 90/10 on its own, so the seasons are not compared; the next field test is to be conducted across the seasons again.');
        }
    }
}

/**
 * Eq. 3: number of activity technology-days from commissioning batches.
 *   N_p,b,y = sum_n min(t_f - t_i, t_f - t_sale,n)
 * Day-count convention:
 *   - the monitoring period start and end dates are both inclusive, so a unit already
 *     in place counts every day of the period (365 for 1 January to 31 December);
 *   - a unit commissioned during the period counts from the day AFTER its commissioning
 *     date, i.e. t_f - t_sale,n exactly as in Eq. 3 (consistent with the conservative
 *     monthly batching of RECH ICS 19, where the batch date is the last day of the month);
 *   - units commissioned after the period contribute zero;
 *   - t_end,n (optional) is the date the unit left the database: end of technical life
 *     without replacement (RECH ICS 19) or replacement by a new unit (Tool 07 footnote 8);
 *     the unit is not counted on or after that date.
 *   days_n = max(0, min(t_f + 1, t_end,n) - max(t_i, t_sale,n + 1))
 */
function technologyDaysFromBatches(batches, periodStart, periodEnd, log) {
    var ti = dayNumber(periodStart);
    var tf = dayNumber(periodEnd);
    if (!isNum(ti) || !isNum(tf) || tf < ti) {
        log.error('Technology-days: a valid monitoring period (start date not after end date) is required.');
        return undefined;
    }
    tf = tf + 1;      // end date is inclusive
    var total = 0;
    var list = arr(batches);
    for (var i = 0; i < list.length; i++) {
        var b = list[i];
        var label = 'Batch ' + (b.batch_label || (i + 1));
        var units = num(b.units, 0);
        var sale = dayNumber(b.commissioning_date);
        if (!isNum(sale)) {
            log.error(label + ': commissioning date is missing or invalid.');
            continue;
        }
        if (units < 0) {
            log.error(label + ': number of units cannot be negative.');
            continue;
        }
        var end = dayNumber(b.end_date);
        var stop = isNum(end) ? Math.min(tf, end) : tf;
        var days = Math.max(0, stop - Math.max(ti, sale + 1));
        b.technology_days = units * days;
        total += units * days;
    }
    return total;
}

/**
 * Annex A.1.1.2: long-term usage intensity CE_p,y as the fleet-weighted average
 * of the age cohorts, with the Section 10 / Annex A.4 uncertainty treatment.
 */
function dsmartLongTermUsage(doc, log) {
    var cohorts = arr(doc.usage_cohorts);
    var out = { mean: undefined, applied: undefined, met: false, lossRate: undefined };
    if (cohorts.length === 0) {
        log.error('Long-term usage intensity: at least one age cohort with CSM data is required.');
        return out;
    }
    var fleet = 0;
    var deployed = 0;
    var valid = 0;
    var i;
    for (i = 0; i < cohorts.length; i++) {
        fleet += num(cohorts[i].fleet_units, 0);
        deployed += num(cohorts[i].sensors_deployed, 0);
        valid += num(cohorts[i].sensors_valid, 0);
    }
    if (!(fleet > 0)) {
        log.error('Long-term usage intensity: the operational fleet of the age cohorts must be greater than zero.');
        return out;
    }
    var mean = 0;
    var groups = [];
    var seKnown = true;
    for (i = 0; i < cohorts.length; i++) {
        var c = cohorts[i];
        var label = 'Usage cohort ' + (c.cohort_label || (i + 1));
        var w = num(c.fleet_units, 0) / fleet;
        var m = num(c.mean_cooking_events_per_day);
        var sd = num(c.sd_cooking_events_per_day);
        var n = num(c.sensors_valid, 0);
        if (!isNum(m)) {
            log.error(label + ': mean cooking events per day is required.');
            continue;
        }
        c.fleet_weight = roundTo(w, 6);
        mean += w * m;
        if (isNum(sd) && n >= 2) {
            groups.push({ n: n, mean: m, sd: sd });
        } else {
            seKnown = false;
        }
        if (n < DSMART.MIN_SAMPLE_HOUSEHOLDS) {
            log.warn(label + ': ' + n + ' households with valid CSM data; the minimum is ' +
                DSMART.MIN_SAMPLE_HOUSEHOLDS + ' per operational age cohort (Annex A.1.1.1).');
        }
        if (num(c.sensors_deployed, 0) < n) {
            log.error(label + ': sensors with valid data cannot exceed sensors deployed.');
        }
    }
    out.mean = mean;
    // Precision as for one simple random sample of all valid CSMs (the cohorts are pooled);
    // the estimate itself stays weighted by the fleet of each age cohort (Annex A.1.1.2).
    var pooled = seKnown ? pooledStandardError(groups) : { se: undefined, df: 0 };
    var se = pooled.se;
    var prec = precision9010(mean, se, pooled.df);
    out.se = se;
    out.relativePrecision = prec.relativePrecision;
    out.met = prec.met;
    out.lowerBound = isNum(prec.lowerBound90) ? Math.max(0, prec.lowerBound90) : undefined;
    out.lossRate = deployed > 0 ? 1 - valid / deployed : undefined;

    var useLower = !prec.met;
    if (isNum(out.lossRate) && out.lossRate > DSMART.CSM_LOSS_RATE_LIMIT + 1e-12) {
        // Annex A.4.1.1.c
        useLower = true;
        log.note('CSM loss rate ' + (out.lossRate * 100).toFixed(1) + '% exceeds 20%: the lower bound of the one-sided 90% ' +
            'confidence interval applies to CE_p,y and a mitigation plan shall be documented (Annex A.4.1.1.c).');
    }
    if (useLower && !isNum(out.lowerBound)) {
        log.error('Long-term usage intensity: the lower bound cannot be computed (standard deviation and at least two valid sensors per cohort are required).');
    }
    var applied = useLower ? out.lowerBound : mean;
    if (!prec.met) {
        log.note('CE_p,y: 90/10 precision not met; the lower bound of the one-sided 90% confidence interval applies (Section 10.1.2.1).');
    }
    // Annex A.3 footnote 13: discount by the audited algorithm error rate when it exceeds 5%.
    var err = num(doc.algorithm_error_rate, 0);
    out.errorDiscount = 0;
    if (err > DSMART.ALGORITHM_ERROR_LIMIT + 1e-12) {
        out.errorDiscount = err;
        if (isNum(applied)) {
            applied = applied * (1 - err);
        }
        log.note('Cooking-event algorithm error rate ' + (err * 100).toFixed(1) + '% exceeds 5%: CE_p,y is discounted by the error rate (Annex A.3).');
    }
    out.applied = applied;
    return out;
}

/**
 * Tool 07 calculation. Mutates the D-SMART document with all derived parameters and
 * returns { doc, values }, where `values` holds the unrounded results for the parent
 * methodology (document fields are rounded for display only).
 */
function dsmartCompute(doc) {
    var log = makeLog();
    var mode = dsmartApplicationCode(doc.application_mode);
    var full = mode === 'FULL';

    if (mode === 'NONE') {
        log.error('Tool 07: the application mode (full or modular) is not selected.');
    }

    // --- Applicability (Section 1 "Limitations", Section 2.2.3) ----------------
    if (full) {
        var type = interventionCode(doc.intervention_type);
        var option = baselineOptionCode(doc.baseline_option);
        if (!((type === 'A' || type === 'C') && option === 'A')) {
            log.error('Tool 07 full application is only applicable to Intervention Types A and C with Baseline Option A (Section 2.2.3).');
        }
    }

    // --- Eq. 3: technology-days -------------------------------------------------
    var batches = arr(doc.activity_database_batches);
    var nDays;
    if (batches.length > 0) {
        nDays = technologyDaysFromBatches(batches, doc.monitoring_period_start, doc.monitoring_period_end, log);
        doc.technology_days = roundTo(nDays, 4);
    } else if (full) {
        log.error('Tool 07: the activity database batches are required to calculate N_b,p,y (Eq. 3).');
    }

    // --- Field tests (Eq. 2) -----------------------------------------------------
    var bft = doc.baseline_field_test || null;
    var pft = doc.project_field_test || null;
    var pftSummary = null;
    var bftSummary = null;
    if (!pft) {
        log.error('Tool 07: the Project Field Test (PFT) data are required.');
    } else {
        pftSummary = dsmartProcessFieldTest(pft, 'PFT', log);
    }
    if (!bft) {
        log.error('Tool 07: the Baseline Field Test (BFT) data are required.');
    } else {
        bftSummary = dsmartProcessFieldTest(bft, 'BFT', log);
    }

    // SAM_avg,p: average Standard Adult Meals per household per day of the target
    // population of activity scenario p. Used for BOTH the baseline and the
    // activity normalisation (Eq. 2 uses SAM_avg,p for x = b and x = p). It is a fixed
    // value of the population: declared, or taken from the Project Field Test.
    var samAvg = num(doc.sam_avg_target_population);
    if (isNum(samAvg)) {
        log.note('SAM_avg,p declared for the representative target population: ' + samAvg + ' SAM/household/day.');
    } else if (pftSummary && pftSummary.householdDays > 0) {
        // weighted by season when the Project Field Test has a season table
        samAvg = isNum(pftSummary.samPerDay) ? pftSummary.samPerDay : pftSummary.sumSam / pftSummary.householdDays;
    }
    if (!isNum(samAvg) || !(samAvg > 0)) {
        log.error('Tool 07: SAM_avg,p cannot be determined (no valid PFT household-days and no declared value).');
        samAvg = undefined;
    }
    doc.sam_avg_p = roundTo(samAvg, 9);
    var metric = precisionMetricCode(doc.precision_metric);
    if (bftSummary) { dsmartFuelResults(bftSummary, bft, samAvg, 'LOWER', metric, log); }
    if (pftSummary) { dsmartFuelResults(pftSummary, pft, samAvg, 'UPPER', metric, log); }

    // Section 11.2.1.3.a / Annex D.1.1.1.a: temporal alignment of BFT and PFT.
    if (bft && pft && bft.test_start_date && pft.test_start_date) {
        var gap = Math.abs(dayNumber(bft.test_start_date) - dayNumber(pft.test_start_date));
        if (isNum(gap) && gap > 92) {
            log.warn('BFT and PFT start dates are ' + gap + ' days apart; both tests shall be carried out during the same period/season (Annex D.1.1.1.a).');
        }
    }

    // --- Ownership rate OR_p,y (Section 11.2.1.1, D-SMART 9) -----------------------
    var orMean;
    var orApplied;
    if (full) {
        var visited = num(doc.ownership_households_visited);
        var present = num(doc.ownership_households_stove_present);
        if (!isNum(visited) || !isNum(present) || visited <= 0 || present < 0 || present > visited) {
            log.error('Ownership survey: households visited and households with the stove physically present are required (present <= visited).');
        } else {
            orMean = present / visited;
            var orPrec = proportionPrecision(orMean, visited);
            orApplied = orPrec.met ? orMean : orPrec.lowerBound90;
            doc.ownership_rate = roundTo(orMean, 9);
            doc.ownership_rate_relative_precision = roundTo(orPrec.relativePrecision, 6);
            doc.ownership_rate_precision_met = orPrec.met ? 'Yes' : 'No';
            doc.ownership_rate_applied = roundTo(orApplied, 9);
            if (!orPrec.met) {
                log.note('OR_p,y: 90/10 precision not met; the lower bound of the one-sided 90% confidence interval applies (Section 10.1.2.1).');
            }
            if (pftSummary && visited < pftSummary.householdsValid) {
                log.warn('Ownership survey sample (' + visited + ') is smaller than the PFT sample (' + pftSummary.householdsValid + ') (Section 11.2.1.1.c).');
            }
        }
    }

    // --- Short-term usage intensity CE_KPT,p (D-SMART 5) ----------------------------
    var ceKptMean;
    var ceKptApplied;
    var blocked = false;
    if (pftSummary && pftSummary.ce && isNum(pftSummary.ce.ratio)) {
        ceKptMean = pftSummary.ce.ratio;
        var kptPrec = precision9010(ceKptMean, pftSummary.ce.se, isNum(pftSummary.ce.df) ? pftSummary.ce.df : (pftSummary.ce.n || 0) - 1);
        var ub = kptPrec.upperBound90;
        // Section 10.1.2.2: upper bound for the short-term usage intensity if 90/10 is not met.
        ceKptApplied = kptPrec.met ? ceKptMean : ub;
        if (!kptPrec.met && !isNum(ub)) {
            log.error('CE_KPT,p: the upper bound cannot be computed (standard error required).');
        }
        doc.ce_kpt_mean = roundTo(ceKptMean, 9);
        doc.ce_kpt_relative_precision = roundTo(kptPrec.relativePrecision, 6);
        doc.ce_kpt_precision_met = kptPrec.met ? 'Yes' : 'No';
        doc.ce_kpt_applied = roundTo(ceKptApplied, 9);
        if (!kptPrec.met) {
            log.note('CE_KPT,p: 90/10 precision not met; the upper bound of the one-sided 90% confidence interval applies (Section 10.1.2.2).');
        }
        // Section 11.4.d: CSM usage safeguard on the mean value.
        if (ceKptMean < DSMART.CSM_USAGE_SAFEGUARD) {
            blocked = true;
            log.error('CSM usage safeguard: mean CE_KPT,p = ' + ceKptMean.toFixed(4) + ' CE/day is below ' +
                DSMART.CSM_USAGE_SAFEGUARD + ' CE/day; no emission reductions may be claimed for this scenario (Section 11.4.d).');
        }
    } else if (full) {
        log.error('CE_KPT,p: cooking events recorded by CSMs during the PFT are required for the full application.');
    }

    // --- Long-term usage intensity CE_p,y and Eq. 1 -----------------------------------
    var usageRate;
    if (full) {
        var lt = dsmartLongTermUsage(doc, log);
        doc.ce_long_term_mean = roundTo(lt.mean, 9);
        doc.ce_long_term_relative_precision = roundTo(lt.relativePrecision, 6);
        doc.ce_long_term_precision_met = lt.met ? 'Yes' : 'No';
        doc.csm_loss_rate = roundTo(lt.lossRate, 6);
        doc.ce_long_term_applied = roundTo(lt.applied, 9);
        if (isNum(lt.applied) && isNum(ceKptApplied) && ceKptApplied > 0 && isNum(orApplied)) {
            var ratio = Math.min(1, lt.applied / ceKptApplied);
            usageRate = orApplied * ratio;                      // Eq. 1
            doc.usage_intensity_ratio = roundTo(ratio, 9);
            doc.usage_rate = roundTo(usageRate, 9);
        }
    }

    // --- Section 9.1.3: Hawthorne effect exemption ---------------------------------------
    var compliant = full && log.errors.length === 0 && !blocked;
    doc.he_ind = compliant ? 1 : undefined;
    doc.hawthorne_exemption_applies = compliant ? 'Yes' : 'No';
    if (!full) {
        log.note('Modular application: the Hawthorne exemption (HE_ind = 1.0) is not granted by this tool; the parent methodology option applies (Section 2.3.1.b.iii).');
    }

    doc.er_claim_blocked = blocked ? 'Yes' : 'No';
    doc.calculation_valid = log.errors.length === 0 ? 'Yes' : 'No';
    writeLog(doc, log);
    doc.tool_version = 'GS4GG Methodology Tool 07 D-SMART v1.0 (MT400-07) - calculator ' + ENGINE_VERSION;
    return { doc: doc, values: { usageRate: usageRate, technologyDays: nDays, baseline: bftSummary, activity: pftSummary } };
}

/** Main entry point of the stand-alone tool: returns the completed D-SMART document. */
function dsmartCalculate(doc) {
    return dsmartCompute(doc).doc;
}


(function () {
    done(documents.map(function (item) {
        return pruneDocument(dsmartCalculate(item.document.credentialSubject[0]));
    }));
})();
