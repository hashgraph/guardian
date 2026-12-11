// =============================================================================
// Gold Standard RECH V5.0 - monitoring report calculation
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


// =============================================================================
// Gold Standard - Reduced Emissions from Cooking and Heating (RECH) V5.0
// GS4GG PAA M400-08, published 05/05/2026 (formerly TPDDTEC).
//
// Core quantification shared by the design (ex-ante) and monitoring (ex-post)
// calculators. Section and equation numbers refer to the methodology.
//
// Units: fuel consumption is entered in kg per unit (household/facility) per
// day and converted to tonnes for the equations; NCV in TJ/tonne; emission
// factors in tCO2(e)/TJ; emissions in tCO2e.
// =============================================================================

var RECH = {
    // ICS 8 to ICS 13 - methodology defaults
    WOOD: { NCV: 0.0156, EF_CO2: 112, EF_NON_CO2: 9.46 },
    CHARCOAL: {
        NCV: 0.0295,
        COMBUSTION: { EF_CO2: 112, EF_NON_CO2: 5.87 },
        WCCF6: { EF_CO2: 355.36, EF_NON_CO2: 89.68 },
        WCCF4: { EF_CO2: 236.91, EF_NON_CO2: 61.74 }
    },
    // Section 7.4.2.3 / ICS 15 - thresholds and caps (tonnes per person per year)
    CAP: {
        FUELWOOD: { THRESHOLD: 0.75, CAP: 1.25, FUEL: 'WOOD', LABEL: 'Primary fuelwood users (single fuel)' },
        CHARCOAL: { THRESHOLD: 0.20, CAP: 0.40, FUEL: 'CHARCOAL', LABEL: 'Primary charcoal users (single fuel)' },
        MIXED: { THRESHOLD: 0.20, CAP: 0.40, FUEL: 'CHARCOAL', LABEL: 'Mixed baseline (charcoal-equivalent useful energy)' }
    },
    // ICS 16 / Annex 1 A1.4.2 - Minimum Service Level (tonnes per capita per year)
    MSL: { WOOD: 0.50, CHARCOAL: 0.13 },
    // Eq. 6: 5% discount on the Minimum Service Level; applied to the Option B default as well
    // (decision of the methodology developer)
    DEFAULT_DISCOUNT: 0.95,
    // Baseline Option B (Section 7.3.7.1.b): conservative default consumption, tonnes per
    // person per year (values confirmed by the methodology developer; ICS 15 gives none).
    OPTION_B_DEFAULT: { WOOD: 0.50, CHARCOAL: 0.13 },
    // Typical thermal efficiency of baseline devices (%), values given by the methodology
    // developer: used to express fuels in useful energy for the cap of mixed baselines
    // (7.4.2.3) and for the precision metric. With them the wood and charcoal caps are the
    // same useful energy (1.25 t x 15.6 x 15% = 2.93 GJ; 0.40 t x 29.5 x 25% = 2.95 GJ).
    BASELINE_EFFICIENCY: { WOOD: 15, CHARCOAL: 25 },
    AIF: 0.05,                          // Section 17.3.5.2
    FUEL_PROVISION_DISCOUNT: 0.20,      // Annex 2, A2.3.2.b (B-KPT households provided with fuel)
    FUEL_PROVISION_MIN_SHARE: 0.40,     // Annex 2, A2.3.2 ("a significant portion (e.g., >40%)")
    SEASON_TEST_ALPHA: 0.05,            // significance level of the test for a difference between seasons
    FUEL_PROVISION_MAX_MJ: 30,          // Annex 2, A2.3.2.c ("e.g., not exceeding 30 MJ/person/day")
    BKPT_STATUS: {
        MEASURED: 'Measured - B-KPT household records',
        TOOL07: 'Measured - Tool 07 Baseline Field Test',
        EXPECTED: 'Expected value - B-KPT due with the first monitoring report',
        NONE: 'Not applicable - default (Option B) or renewal fallback'
    },
    DAYS_PER_YEAR: 365,
    EMEF_DEFAULT: 0.017,                // Section 9.2.2 (tCO2e per unit)
    EMBODIED_AMORTIZATION_YEARS: 5,     // Eq. 19
    MARKET_LEAKAGE_DEFAULT: 0.02,       // Eq. 20
    COMMON_PRACTICE_THRESHOLD: 0.25,    // Section 6.7.3.1
    COMMON_PRACTICE_MAX_DATA_AGE: 5,    // years, Section 6.7.2.b
    VALIDITY_THRESHOLD: 0.20,           // Section 7.3.2.3 (demographic consistency)
    MIN_SAMPLE: 50,                     // Section 14.5.3
    MAX_USEFUL_OUTPUT_KW: 150,          // Section 3.2.2.1
    MIN_EFFICIENCY: { GRIDDLE: 20, WOOD: 25, CHARCOAL: 30 },   // Section 3.2.1.2
    POSITIVE_LIST_VALID_UNTIL: '2031-05-05',   // Annex 4 A4.7.1: five years from publication
    LOCK_IN_SUNSET: '2030-12-31',              // Section 6.4.2.b
    PUBLICATION_DATE: '2026-05-05'
};

/** Table 9: phased default Hawthorne adjustment factor by vintage. */
function rechHawthorneDefault(vintageYear) {
    if (vintageYear >= 2030) { return 0.75; }
    if (vintageYear >= 2028) { return 0.85; }
    return 0.90;
}

function kgToTonnes(kg) {
    return isNum(kg) ? kg / 1000 : undefined;
}

/**
 * Resolve NCV, emission factors and device efficiency of a fuel line. Methodology defaults
 * are written back to the document so that the applied values are always visible.
 *
 * side: 'baseline' or 'activity'. defaultEfficiencyPct: rated efficiency of the activity
 * technology, used for activity fuels without a value of their own.
 */
function rechFuelParameters(line, ctx, log, side, defaultEfficiencyPct) {
    var label = 'Fuel "' + (line.fuel_name || '?') + '"';
    var type = fuelTypeCode(line.fuel_type);
    var out = { type: type, biomass: type !== 'FOSSIL', ncv: undefined, efCo2: undefined, efNonCo2: undefined, eta: undefined };
    if (!type) {
        log.error(label + ': fuel type is required.');
        return out;
    }
    var useDefault = enumIs(line.parameter_source, 'Methodology default');
    if (useDefault && type === 'WOOD') {
        line.ncv_tj_per_t = RECH.WOOD.NCV;
        line.ef_co2_t_per_tj = RECH.WOOD.EF_CO2;
        line.ef_non_co2_t_per_tj = RECH.WOOD.EF_NON_CO2;
    } else if (useDefault && type === 'CHARCOAL') {
        var basis = charcoalBasisCode(line.charcoal_ef_basis);
        if (basis === 'WCCF6' && !ctx.ssaOrLdc) {
            // Table 2 (WCCF) and ICS 17: 6:1 only for Sub-Saharan Africa and LDCs.
            log.error(label + ': the WCCF 6:1 emission factors may only be applied in Sub-Saharan Africa and Least Developed Countries; apply WCCF 4:1 (ICS 17).');
        }
        line.ncv_tj_per_t = RECH.CHARCOAL.NCV;
        line.ef_co2_t_per_tj = RECH.CHARCOAL[basis].EF_CO2;
        line.ef_non_co2_t_per_tj = RECH.CHARCOAL[basis].EF_NON_CO2;
    } else if (useDefault) {
        log.error(label + ': methodology defaults exist only for wood and charcoal; provide documented NCV and emission factors (ICS 11, ICS 12).');
    }
    out.ncv = num(line.ncv_tj_per_t);
    out.efCo2 = num(line.ef_co2_t_per_tj);
    out.efNonCo2 = num(line.ef_non_co2_t_per_tj);
    if (!isNum(out.ncv) || out.ncv <= 0) { log.error(label + ': net calorific value (TJ/tonne) is required.'); }
    if (!isNum(out.efCo2) || out.efCo2 < 0) { log.error(label + ': CO2 emission factor (tCO2/TJ) is required.'); }
    if (!isNum(out.efNonCo2) || out.efNonCo2 < 0) { log.error(label + ': non-CO2 emission factor (tCO2e/TJ) is required.'); }

    // Thermal efficiency of the device the fuel is burnt in (used for useful-energy equivalence).
    var eff = num(line.stove_efficiency_pct);
    if (!isNum(eff)) {
        if (side === 'baseline' && RECH.BASELINE_EFFICIENCY[type] !== undefined) {
            eff = RECH.BASELINE_EFFICIENCY[type];
        } else if (side === 'activity' && isNum(defaultEfficiencyPct)) {
            eff = defaultEfficiencyPct;
        }
        if (isNum(eff)) { line.stove_efficiency_pct = eff; }
    }
    if (isNum(eff) && (eff <= 0 || eff > 100)) {
        log.error(label + ': thermal efficiency of the device must be a percentage above 0 and not above 100.');
        eff = undefined;
    }
    out.eta = isNum(eff) ? eff / 100 : undefined;
    return out;
}

/**
 * KPT household records of a scenario (conventional KPT, without Tool 07): one line per
 * household with its identifier, the number of days measured and the mass of each fuel used
 * over those days (kg), in the order of the fuel lines of the scenario, separated by
 * semicolons, for example:
 *     HH-001; 4; 18.6; 0
 * A household that was provided with fuel during the KPT (Annex 2, A2.3.2) is marked with "yes"
 * after its masses, followed by the quantity of each fuel that was provided over the days
 * measured (kg, same order as the fuel lines; 0 for a fuel that was not provided). A value "no"
 * without quantities is accepted as well:
 *     HH-002; 4; 20.4; 0; yes; 12; 0
 * When the KPT has a season table (Annex 2, A2.3.6), the season of the household is the second
 * value of every line:
 *     HH-003; wet; 4; 22.1; 0
 * Returns null if no records are given, otherwise
 * [{ id, days, masses: [..], provided, given: [..], season }] ([] on error).
 */
function rechParseKptRecords(text, fuelCount, label, log, seasons) {
    if (text === undefined || text === null || String(text).trim() === '') {
        return null;
    }
    var lines = String(text).split(/\r?\n/);
    var rows = [];
    var seen = {};
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (line === '') { continue; }
        if (line.indexOf(',') >= 0) {
            log.error(label + ': KPT record ' + (i + 1) + ' contains a comma; separate values with semicolons and use a point as decimal sign.');
            return [];
        }
        var parts = line.indexOf(';') >= 0 ? line.split(';')
            : (line.indexOf('\t') >= 0 ? line.split('\t') : line.split(/\s+/));
        // With a season table, the season of the household is the second value of its line.
        var season = undefined;      // reset for every line
        if (seasons) {
            var seasonKey = (parts[1] || '').trim().toLowerCase();
            for (var sx = 0; sx < seasons.length; sx++) {
                if (seasons[sx].key === seasonKey) { season = sx; }
            }
            if (season === undefined) {
                log.error(label + ': KPT record ' + (i + 1) + ': the second value has to be the season of the household, as named in the season table ("' + (parts[1] || '').trim() + '" is not one of them).');
                return [];
            }
            parts = [parts[0]].concat(parts.slice(2));
        }
        var provided = false;
        var given = [];
        if (parts.length === fuelCount + 3 || (fuelCount > 0 && parts.length === 2 * fuelCount + 3)) {
            var mark = parts[fuelCount + 2].trim().toLowerCase();
            if (mark === 'yes' || mark === 'y') {
                provided = true;
            } else if (mark !== 'no' && mark !== 'n') {
                log.error(label + ': KPT record ' + (i + 1) + ': the value after the fuel masses marks a household that was provided with fuel and must be "yes" or "no".');
                return [];
            }
            var extra = parts.slice(fuelCount + 3);
            if (provided && extra.length !== fuelCount) {
                log.error(label + ': KPT record ' + (i + 1) + ': after "yes", enter the quantity of each fuel that was provided (kg, one value per fuel line; 0 for a fuel that was not provided).');
                return [];
            }
            if (!provided && extra.length > 0) {
                log.error(label + ': KPT record ' + (i + 1) + ': quantities of fuel provided are entered for a household marked "no".');
                return [];
            }
            var anyGiven = false;
            for (var g = 0; g < extra.length; g++) {
                var gt = extra[g].trim();
                var gv = Number(gt);
                if (gt === '' || !isNum(gv) || gv < 0) {
                    log.error(label + ': KPT record ' + (i + 1) + ': the quantities of fuel provided must be non-negative numbers.');
                    return [];
                }
                if (gv > 0) { anyGiven = true; }
                given.push(gv);
            }
            if (provided && !anyGiven) {
                log.error(label + ': KPT record ' + (i + 1) + ': the household is marked as provided with fuel but every quantity provided is 0.');
                return [];
            }
            parts = parts.slice(0, fuelCount + 2);
        }
        if (parts.length !== fuelCount + 2) {
            log.error(label + ': KPT record ' + (i + 1) + ' has ' + parts.length + ' values; expected ' + (fuelCount + 2) +
                ' (household identifier, days measured, then one mass per fuel line; if fuel was provided, then "yes" and the quantity provided of each fuel).');
            return [];
        }
        var id = parts[0].trim();
        var days = Number(parts[1].trim());
        var masses = [];
        var ok = id !== '' && isNum(days) && days > 0 && parts[1].trim() !== '';
        for (var j = 2; j < parts.length; j++) {
            var t = parts[j].trim();
            var v = Number(t);
            if (t === '' || !isNum(v) || v < 0) { ok = false; }
            masses.push(v);
        }
        if (!ok) {
            log.error(label + ': KPT record ' + (i + 1) + ' is not valid (an identifier, days measured above zero, and a non-negative mass for every fuel are required).');
            return [];
        }
        if (seen[id]) {
            log.error(label + ': household "' + id + '" appears more than once in the KPT records.');
        }
        seen[id] = true;
        rows.push({ id: id, days: days, masses: masses, provided: provided, given: given, season: season });
    }
    return rows;
}

/**
 * Checksum of KPT household records (FNV-1a, 32 bits, as 8 hexadecimal digits) so that the VVB
 * can confirm that later monitoring reports carry the same B-KPT as the first one. The records
 * are normalised first: blank lines dropped, each value trimmed, values joined with ';' and lines
 * with a line feed. When the KPT has a season table, one line "season;<name in lower case>;<days>"
 * per season comes first, in the order of the table. The checksum is computed over the character
 * codes of that text.
 */
function rechKptChecksum(text, seasons) {
    var lines = String(text).split(/\r?\n/);
    var norm = [];
    for (var sn = 0; seasons && sn < seasons.length; sn++) {
        norm.push('season;' + seasons[sn].key + ';' + seasons[sn].days);
    }
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (line === '') { continue; }
        var parts = line.indexOf(';') >= 0 ? line.split(';') : (line.indexOf('\t') >= 0 ? line.split('\t') : line.split(/\s+/));
        for (var j = 0; j < parts.length; j++) { parts[j] = parts[j].trim(); }
        norm.push(parts.join(';'));
    }
    var str = norm.join('\n');
    var h = 0x811c9dc5;
    for (var k = 0; k < str.length; k++) {
        h ^= str.charCodeAt(k);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    var hex = (h >>> 0).toString(16);
    while (hex.length < 8) { hex = '0' + hex; }
    return hex;
}

/**
 * 90/10 rule for the fuel consumption of one scenario (Sections 7.4.2.1 and 8.2.4.1).
 *
 * The rule is evaluated once per scenario on the TOTAL of all fuels, expressed as useful energy
 * or as emissions (the metric chosen for the scenario pair), not fuel by fuel. It is tested on the
 * two-sided 90% interval; if it is not met, every fuel of the scenario is moved by the same
 * factor to the bound of the ONE-SIDED 90% confidence interval of the total: the lower bound for
 * the baseline (Eq. 3, P_b,LB90), the upper bound for the activity (Eq. 15, P_p,UB90).
 *
 * With Tool 07 the result of its field test is used. Otherwise the KPT household records of the
 * scenario are the sample:
 *   c_h,f  = fuel_h,f / days_h                    kg per household per day (ICS 15, ICS 21);
 *                                                 x 0.80 in the B-KPT for a household that was
 *                                                 provided with fuel (Annex 2, A2.3.2.b)
 *   P_mean,f = mean over households of c_h,f      written to the fuel line
 *   T_h    = sum_f c_h,f x w_f                    w_f = NCV x efficiency, or NCV x EF; 1 for one fuel
 *   relative precision = t(0.95, n - 1) x (s_T / sqrt(n)) / mean T,  n = households
 *   bound factor = 1 -/+ t(0.90, n - 1) x (s_T / sqrt(n)) / mean T
 *
 * params: the resolved parameters of the fuel lines (rechFuelParameters), in their order.
 * opts: { metric: 'ENERGY' | 'EMISSIONS', fnrb, tool: { met, relative, factor, sampleSize } }
 * Returns { applies, met, relative, factor, sampleSize }.
 */
function rechScenarioStatistics(scenario, params, direction, opts, log) {
    var out = { applies: false, met: undefined, relative: undefined, factor: 1, sampleSize: undefined };
    var fuels = arr(scenario.fuels);
    var label = direction === 'LOWER' ? 'Baseline KPT' : 'P-KPT';
    var relative;
    var factor;
    if (opts.tool) {
        out.met = !!opts.tool.met;
        relative = opts.tool.relative;
        factor = opts.tool.factor;
        out.sampleSize = opts.tool.sampleSize;
        if (!out.met && !isNum(factor)) {
            out.factor = undefined;
            out.applies = true;
            return out;
        }
    } else {
        // Annex 2, A2.3.6: a KPT conducted in several seasons is weighted by the days of each season.
        var seasons = parseSeasonTable(scenario.kpt_seasons, label, log, opts.daysOfUse);
        if (seasons !== null && seasons.length === 0) {
            // the season table itself is not valid: the records cannot be read against it
            out.applies = true;
            out.factor = undefined;
            return out;
        }
        var records = rechParseKptRecords(scenario.kpt_household_records, fuels.length, label, log, seasons);
        if (records === null) {
            return out;
        }
        out.applies = true;
        var n = records.length;
        out.sampleSize = n;
        scenario.kpt_records_checksum = n > 0 ? rechKptChecksum(scenario.kpt_household_records, seasons) : undefined;

        if (n < 2) {
            log.error(label + ': at least two household records are required to evaluate the 90/10 rule.');
            out.factor = undefined;
            return out;
        }
        // Annex 2, A2.3.2: households provided with fuel are identified with the type and quantity
        // of fuel provided, and their consumption measured in the B-KPT is discounted by 20%. No
        // discount applies to the P-KPT.
        var providedCount = 0;
        var givenTotals = [];
        var maxMj;
        for (var gf = 0; gf < fuels.length; gf++) { givenTotals.push(0); }
        for (var hp = 0; hp < n; hp++) {
            if (!records[hp].provided) { continue; }
            providedCount++;
            var mj = 0;
            var mjKnown = isNum(opts.householdSize) && opts.householdSize > 0;
            for (gf = 0; gf < fuels.length; gf++) {
                givenTotals[gf] += records[hp].given[gf];
                var ncvG = (params[gf] || {}).ncv;
                if (records[hp].given[gf] > 0 && !isNum(ncvG)) { mjKnown = false; }
                mj += records[hp].given[gf] * (isNum(ncvG) ? ncvG * 1000 : 0);        // TJ/t = GJ/kg x 1000 = MJ/kg
            }
            if (mjKnown) {
                mj = mj / records[hp].days / opts.householdSize;
                if (!isNum(maxMj) || mj > maxMj) { maxMj = mj; }
            }
        }
        var declared = isYes(scenario.kpt_fuel_provided);
        if (declared && providedCount === 0) {
            log.error(label + ': fuel is declared as provided to households, but no household is marked in the KPT records (add "yes" and the quantities provided to their lines; Annex 2, A2.3.2.a).');
        } else if (!declared && providedCount > 0) {
            log.error(label + ': ' + providedCount + ' household(s) are marked as provided with fuel in the KPT records; answer "Yes" to the question on fuel provision (Annex 2, A2.3.2).');
        }
        var discount = direction === 'LOWER' ? 1 - RECH.FUEL_PROVISION_DISCOUNT : 1;
        scenario.kpt_fuel_provided_households = providedCount;
        for (gf = 0; gf < fuels.length; gf++) {
            fuels[gf].kpt_fuel_provided_kg = providedCount > 0 ? roundTo(givenTotals[gf], 6) : undefined;
        }
        scenario.kpt_fuel_provided_max_mj_person_day = providedCount > 0 ? roundTo(maxMj, 4) : undefined;
        if (providedCount > 0) {
            log.note(label + ': ' + providedCount + ' of ' + n + ' households were provided with fuel (Annex 2, A2.3.2)' +
                (direction === 'LOWER' ? '; their measured consumption is discounted by 20%.' : '; no discount applies to the P-KPT.'));
            // "only if this situation applies to a significant portion (e.g., >40%) of the KPT sample"
            var share = num(scenario.kpt_daily_collection_share_pct);
            if (!isNum(share) || share < 0 || share > 100) {
                log.error(label + ': fuel was provided, so the share of the sampled households that normally collect fuel daily and cannot store a full day\'s fuel (%) is required (Annex 2, A2.3.2).');
            } else if (share <= RECH.FUEL_PROVISION_MIN_SHARE * 100) {
                log.warn(label + ': ' + share + '% of the sampled households normally collect fuel daily and cannot store it. Annex 2, A2.3.2 allows fuel provision only if this applies to a significant portion of the sample (e.g. more than 40%).');
            }
            // "The amount of fuel provided shall be reasonable (e.g., not exceeding 30 MJ/person/day)"
            if (isNum(maxMj) && maxMj > RECH.FUEL_PROVISION_MAX_MJ + 1e-9) {
                log.warn(label + ': the fuel provided to at least one household is ' + roundTo(maxMj, 1) + ' MJ per person per day with the average household size; Annex 2, A2.3.2.c asks for a reasonable amount (e.g. not exceeding 30 MJ/person/day).');
            }
        }
        // weight of each fuel in the total
        var weights = [];
        for (var f = 0; f < fuels.length; f++) {
            var p = params[f] || {};
            var w;
            if (fuels.length === 1) {
                w = 1;
            } else if (opts.metric === 'EMISSIONS') {
                var share = p.biomass ? opts.fnrb : 1;
                w = isNum(p.ncv) && isNum(p.efCo2) && isNum(p.efNonCo2) && isNum(share) ? p.ncv * (p.efCo2 * share + p.efNonCo2) : undefined;
            } else {
                w = isNum(p.ncv) && isNum(p.eta) ? p.ncv * p.eta : undefined;
            }
            if (!isNum(w)) {
                log.error(label + ' fuel "' + fuels[f].fuel_name + '": ' + (opts.metric === 'EMISSIONS' ? 'NCV and emission factors are' : 'NCV and the thermal efficiency of the device are') +
                    ' required to add the fuels up for the 90/10 rule.');
            }
            weights.push(w);
        }
        // consumption per household and day of each fuel, and the household total in the metric
        var perFuel = [];
        for (f = 0; f < fuels.length; f++) { perFuel.push([]); }
        var totals = [];
        var seasonOf = [];
        for (var h = 0; h < n; h++) {
            var t = 0;
            for (f = 0; f < fuels.length; f++) {
                var c = records[h].masses[f] / records[h].days * (records[h].provided ? discount : 1);
                perFuel[f].push(c);
                t += c * (isNum(weights[f]) ? weights[f] : NaN);
            }
            totals.push(t);
            seasonOf.push(records[h].season);
        }
        var mean;
        var prec;
        scenario.kpt_season_summary = undefined;
        scenario.kpt_season_f_statistic = undefined;
        scenario.kpt_season_p_value = undefined;
        scenario.kpt_season_difference_significant = undefined;
        scenario.kpt_season_precision_met = undefined;
        scenario.kpt_single_season_next = undefined;
        if (seasons) {
            // P_annualised = sum_s P_season,s x Days_s / 365 (Annex 2, A2.3.6)
            var weighted = seasonWeightedMean(totals, seasonOf, seasons);
            var parts = [];
            var seasonsComplete = true;
            for (var sq = 0; sq < seasons.length; sq++) {
                if (weighted.bySeason[sq].n < 2) {
                    seasonsComplete = false;
                    log.error(label + ': season "' + seasons[sq].name + '" has ' + weighted.bySeason[sq].n + ' household(s); at least two are required in every season of the table.');
                }
            }
            for (f = 0; f < fuels.length; f++) {
                var wf = seasonWeightedMean(perFuel[f], seasonOf, seasons);
                fuels[f].p_mean_kg_day = roundTo(wf.mean, 9);
                for (sq = 0; sq < seasons.length; sq++) {
                    parts[sq] = (parts[sq] ? parts[sq] + ', ' : seasons[sq].name + ' (' + seasons[sq].days + ' days, ' + wf.bySeason[sq].n + ' households): ') +
                        fuels[f].fuel_name + ' ' + roundTo(wf.bySeason[sq].mean, 4) + ' kg/day';
                }
            }
            // 90/10 of each season on its own: the seasons are only compared when each of them is
            // measured precisely enough, otherwise "no difference" would be too easy to conclude
            var eachSeasonMet = seasonsComplete;
            for (sq = 0; seasonsComplete && sq < seasons.length; sq++) {
                var ps = meanPrecision(weighted.bySeason[sq].mean, weighted.bySeason[sq].sd, weighted.bySeason[sq].n);
                if (!ps.met) { eachSeasonMet = false; }
                parts[sq] += ', 90/10 precision ' + (isNum(ps.relativePrecision) ? (ps.relativePrecision * 100).toFixed(1) + '%' : 'n/a');
            }
            scenario.kpt_season_summary = parts.join('; ');
            if (!seasonsComplete) {
                out.factor = undefined;
                return out;
            }
            mean = weighted.mean;
            prec = precision9010(weighted.mean, weighted.se, weighted.df);
            scenario.kpt_season_precision_met = eachSeasonMet ? 'Yes' : 'No';
            if (eachSeasonMet) {
                // difference between the seasons: Welch's test on the household totals
                var welch = welchTest(weighted.groups);
                var significant = isNum(welch.p) && welch.p < RECH.SEASON_TEST_ALPHA;
                scenario.kpt_season_f_statistic = roundTo(welch.f, 6);
                scenario.kpt_season_p_value = roundTo(welch.p, 6);
                scenario.kpt_season_difference_significant = significant ? 'Yes' : 'No';
                scenario.kpt_single_season_next = significant ? 'No' : 'Yes';
                if (significant) {
                    log.note(label + ': the consumption differs between the seasons (Welch test, p = ' + roundTo(welch.p, 4) + ' < 0.05); the next KPT is to be conducted across the seasons again.');
                } else {
                    log.note(label + ': every season meets 90/10 and no statistically significant difference between the seasons is detected (Welch test, p = ' + roundTo(welch.p, 4) + ', not below 0.05). The next KPT may be conducted in a single season; this KPT remains weighted by season.');
                }
            } else {
                scenario.kpt_season_difference_significant = 'Not assessed';
                scenario.kpt_single_season_next = 'No';
                log.note(label + ': at least one season does not meet 90/10 on its own, so the seasons are not compared; the next KPT is to be conducted across the seasons again.');
            }
        } else {
            for (f = 0; f < fuels.length; f++) {
                var sumF = 0;
                for (h = 0; h < n; h++) { sumF += perFuel[f][h]; }
                fuels[f].p_mean_kg_day = roundTo(sumF / n, 9);
            }
            mean = 0;
            for (h = 0; h < n; h++) { mean += totals[h]; }
            mean = mean / n;
            var ss = 0;
            for (h = 0; h < n; h++) { ss += (totals[h] - mean) * (totals[h] - mean); }
            var sd = Math.sqrt(ss / (n - 1));
            prec = isNum(mean) && isNum(sd) ? meanPrecision(mean, sd, n) : { relativePrecision: undefined };
        }
        if (!isNum(mean) || !isNum(prec.relativePrecision)) {
            if (!isNum(mean)) { out.factor = undefined; return out; }
        }
        relative = prec.relativePrecision;
        out.met = prec.met;
        if (!isNum(relative) || !(mean > 0)) {
            log.error(label + ': the relative precision cannot be computed (the mean of the sampled total is zero).');
            out.factor = undefined;
            return out;
        }
        factor = direction === 'LOWER' ? Math.max(0, prec.lowerBound90 / mean) : prec.upperBound90 / mean;
    }
    out.applies = true;
    out.relative = relative;
    if (!out.met) {
        out.factor = factor;
        log.note('90/10 precision not met (' + (relative * 100).toFixed(2) + '%); every fuel is set to the ' +
            (direction === 'LOWER' ? 'lower' : 'upper') + ' bound of the one-sided 90% confidence interval (factor ' + roundTo(factor, 6) + ').');
    }
    scenario.kpt_sample_size = out.sampleSize;
    scenario.kpt_relative_precision = roundTo(relative, 6);
    scenario.kpt_precision_met = out.met ? 'Yes' : 'No';
    scenario.kpt_bound_factor = roundTo(out.factor, 9);
    return out;
}

/** Fossil fuels of the activity scenario by name: Section 3.2.5.1 applies their parameters to the baseline too. */
function rechActivityFossilFuels(activity) {
    var map = {};
    var fuels = arr(activity && activity.fuels);
    for (var i = 0; i < fuels.length; i++) {
        if (fuelTypeCode(fuels[i].fuel_type) === 'FOSSIL') {
            map[dsmartFuelKey(fuels[i].fuel_name)] = {
                ncv: num(fuels[i].ncv_tj_per_t),
                efCo2: num(fuels[i].ef_co2_t_per_tj),
                efNonCo2: num(fuels[i].ef_non_co2_t_per_tj)
            };
        }
    }
    return map;
}

/**
 * Baseline scenario b: Steps 2 and 3 of Section 7 up to the adjusted fuel
 * consumption P_b,adj (Eq. 2 to Eq. 7), i.e. everything that does not depend on
 * the monitoring year.
 *
 * ctx: { scale, ssaOrLdc, consistency: { householdFactor, householdSize, fuelFactor: {name: factor} },
 *        activityFossil: {name: {ncv, efCo2, efNonCo2}} }
 * Returns { lines: [...], fnrb, intensityUnadj, intensityUnc } where the
 * intensities are tCO2e per technology-day at 100% usage.
 */
/** Decision A18: is the technology of the activity scenario one that can be a space heater? */
function rechIsSpaceHeater(activity) {
    var type = activity ? activity.technology_type : undefined;
    return enumIs(type, 'Oven, dryer or space heater') || enumIs(type, 'Solar technology');
}

/**
 * Decision A19: days of use per year of a technology that is used for part of the year only
 * (for example a heating season). 365 unless the scenario pair declares fewer days. Fewer days
 * are conservative as long as no technology-day outside the use period is credited; the
 * declaration needs a justification and the explicit approval of the VVB. The season table of
 * a KPT then adds up to the days of use, and the monitoring report checks the technology-days
 * against them.
 */
function rechDaysOfUse(pair, log) {
    var d = num(pair.days_of_use_per_year);
    if (!isNum(d)) {
        return 365;
    }
    if (!(d >= 1) || d > 365) {
        log.error('Days of use per year: a number between 1 and 365 is required (A19).');
        return 365;
    }
    if (d < 365) {
        if (!(typeof pair.days_of_use_justification === 'string' && pair.days_of_use_justification.trim() !== '')) {
            log.error('Days of use per year below 365: a justification is required (the period of use, its source, and how days outside it are kept out of the technology-days; A19).');
        }
        log.note('Use period of ' + d + ' days per year: the technology-days are limited to the days of use and the season table of a KPT adds up to ' + d +
            ' days; this needs the explicit approval of the VVB (A19).');
        log.approval('Use period of ' + d + ' days per year instead of 365; no technology-days are credited outside it (A19).');
    }
    return d;
}

function rechBaseline(baseline, ctx, log) {
    var option = baselineOptionCode(baseline.baseline_option);
    var fuels = arr(baseline.fuels);
    var result = { option: option, lines: [], fnrb: undefined, intensityUnadj: 0, intensityUnc: 0, energyAdj: 0, valid: true };
    var consistency = ctx.consistency || {};
    var i;

    if (!option) {
        log.error('Baseline option (A, B, C or renewal fallback) is required (Section 7.3.7.1).');
        return result;
    }
    if (fuels.length === 0) {
        log.error('At least one baseline fuel is required.');
        return result;
    }
    var hn = num(baseline.household_size);
    if (!isNum(hn) || hn <= 0) {
        log.error('Average number of individuals per household/unit HN_b (ICS 14) is required.');
        hn = undefined;
    }
    // Section 7.3.2.3.b: a smaller observed household size replaces HN_b.
    var hnApplied = isNum(consistency.householdSize) && isNum(hn) ? consistency.householdSize : hn;

    // fNRB (ICS 20): fraction between 0 and 1; applied to biomass only.
    var fnrb = num(baseline.fnrb);
    var needsFnrb = false;
    for (i = 0; i < fuels.length; i++) {
        if (fuelTypeCode(fuels[i].fuel_type) !== 'FOSSIL') { needsFnrb = true; }
    }
    if (needsFnrb && (!isNum(fnrb) || fnrb < 0 || fnrb > 1)) {
        log.error('fNRB (ICS 20) must be a fraction between 0 and 1.');
        fnrb = undefined;
    }
    result.fnrb = fnrb;
    result.householdSize = hn;
    var omitNonCo2 = isYes(baseline.omit_non_co2);   // Section 5.2.2.a (conservative simplification)

    // Option-specific eligibility (Sections 7.3.5.1.a, 7.3.6.1, 7.3.7.1; Annex 1 A1.2)
    var scale = ctx.scale;
    var endUser = String(baseline.end_user_type || '');
    if (option === 'B' || option === 'C') {
        if (scale === 'LARGE') {
            log.error('Baseline Option ' + option + ' is not available to large-scale activities.');
        }
        if (fuels.length !== 1) {
            log.error('Baseline Option ' + option + ' requires exactly one baseline fuel (wood or charcoal).');
        }
        for (i = 0; i < fuels.length; i++) {
            var t = fuelTypeCode(fuels[i].fuel_type);
            if (t !== 'WOOD' && t !== 'CHARCOAL') {
                log.error('Baseline Option ' + option + ' is only defined for woody biomass (wood or charcoal).');
            }
        }
    }
    if (option === 'C' && (enumIs(endUser, 'Commercial') || enumIs(endUser, 'Industrial'))) {
        log.error('Suppressed demand (Option C) cannot be claimed for commercial or industrial premises (Section 7.3.5.1.a).');
    }

    // --- Per-fuel parameters ------------------------------------------------------------------
    var params = [];
    for (i = 0; i < fuels.length; i++) {
        var fp = rechFuelParameters(fuels[i], ctx, log, 'baseline');
        var same = ctx.activityFossil ? ctx.activityFossil[dsmartFuelKey(fuels[i].fuel_name)] : undefined;
        if (fp.type === 'FOSSIL' && same && isNum(same.ncv) && isNum(same.efCo2) && isNum(same.efNonCo2)) {
            // Section 3.2.5.1: the same fossil fuel has the same emission factor in the baseline
            // and in the activity scenario; the activity values are used for both.
            if (Math.abs(same.ncv - fp.ncv) > 1e-12 || Math.abs(same.efCo2 - fp.efCo2) > 1e-9 || Math.abs(same.efNonCo2 - fp.efNonCo2) > 1e-9) {
                log.note('Fuel "' + fuels[i].fuel_name + '": fossil fuel used in both scenarios - the NCV and emission factors of the activity scenario are applied to the baseline as well (Section 3.2.5.1).');
            }
            fp.ncv = same.ncv;
            fp.efCo2 = same.efCo2;
            fp.efNonCo2 = same.efNonCo2;
        }
        if (omitNonCo2) { fp.efNonCo2 = 0; }
        params.push(fp);
    }

    // --- 90/10 rule on the total of the Baseline KPT (Eq. 2 / Eq. 3) ---------------------
    var stats = { applies: false, factor: 1 };
    if (option === 'A' || option === 'C') {
        stats = rechScenarioStatistics(baseline, params, 'LOWER', { metric: ctx.metric, fnrb: fnrb, householdSize: hn, daysOfUse: ctx.daysOfUse, tool: ctx.toolPrecision && ctx.toolPrecision.baseline }, log);
        if (!stats.applies && ctx.exAnte) {
            // RECH 8.2.2.3 and Annex 2 A2.3.1 (Tool 07 Annex C): the B-KPT may be conducted after
            // design certification, together with the initial P-KPT, before the first verification.
            // The design document then uses the expected consumption entered in the fuel lines.
            stats = { applies: false, factor: 1 };
            baseline.bkpt_status = RECH.BKPT_STATUS.EXPECTED;
            log.note('Baseline KPT: no household records in the design document; the expected baseline consumption entered in the fuel lines is used for the ex-ante estimate. The B-KPT shall be conducted before the first verification and its records submitted with the first monitoring report (Section 8.2.2.3; Annex 2, A2.3.1).');
        } else if (!stats.applies) {
            log.error('Baseline KPT: the household records of the B-KPT are required in the monitoring report (Section 7.4.2.1).');
        } else if (isNum(stats.sampleSize) && stats.sampleSize < RECH.MIN_SAMPLE && !(ctx.toolPrecision && ctx.toolPrecision.baseline)) {
            log.warn('Baseline KPT: ' + stats.sampleSize + ' households, below the minimum of ' + RECH.MIN_SAMPLE + ' (Section 14.5.3).');
        }
        if (stats.applies) {
            baseline.bkpt_status = ctx.toolPrecision && ctx.toolPrecision.baseline ? RECH.BKPT_STATUS.TOOL07 : RECH.BKPT_STATUS.MEASURED;
        }
    } else {
        baseline.bkpt_status = RECH.BKPT_STATUS.NONE;
    }

    // --- Consumption per fuel -----------------------------------------------------------------
    var lines = [];
    for (i = 0; i < fuels.length; i++) {
        var f = fuels[i];
        var p = params[i];
        var key = dsmartFuelKey(f.fuel_name);
        var line = { doc: f, key: key, type: p.type, biomass: p.biomass, ncv: p.ncv, efCo2: p.efCo2, efNonCo2: p.efNonCo2, eta: p.eta };
        if (option === 'A') {
            var mean = num(f.p_mean_kg_day);
            if (!isNum(mean) || mean < 0) {
                log.error('Fuel "' + f.fuel_name + '": mean fuel consumption (kg per unit per day) is required.');
            } else {
                line.mean = mean;
                line.stat = isNum(stats.factor) ? mean * stats.factor : undefined;      // Eq. 2 / Eq. 3
            }
        } else if (option === 'AIF') {
            // Section 17.3.5.2: P_b,mean,renewal = P_b,adj(previous CP) x (1 - AIF)
            var prev = num(f.p_mean_kg_day);
            if (!isNum(prev) || prev < 0) {
                log.error('Fuel "' + f.fuel_name + '": the adjusted baseline consumption of the previous crediting period is required for the renewal fallback.');
            } else {
                line.mean = prev * (1 - RECH.AIF);
                line.stat = line.mean;
            }
        } else if (option === 'B') {
            // Eq. 5: the conservative default, per person, needs no statistical adjustment; the 5%
            // discount of Eq. 6 is applied below.
            var defCapita = RECH.OPTION_B_DEFAULT[p.type];
            if (defCapita !== undefined && isNum(hn)) {
                line.mean = defCapita * hn / RECH.DAYS_PER_YEAR * 1000;
                line.stat = line.mean;
                f.p_mean_kg_day = roundTo(line.mean, 9);
                baseline.default_per_capita_t_yr = defCapita;
            }
        }
        lines.push(line);
    }

    // --- Option C: Minimum Service Level (Eq. 6, Eq. 7) -----------------------------------
    if (option === 'C' && lines.length >= 1) {
        var l0 = lines[0];
        var mslCapita = l0.type === 'CHARCOAL' ? RECH.MSL.CHARCOAL : RECH.MSL.WOOD;
        if (isNum(hn)) {
            var mslHhT = mslCapita * hn / RECH.DAYS_PER_YEAR;              // Eq. 7 (t/household/day)
            var measured = num(l0.doc.p_mean_kg_day);
            // Annex 1 A1.5.2: the B-KPT shall corroborate that measured consumption is below the MSL.
            if (!isNum(measured)) {
                log.error(ctx.exAnte
                    ? 'Option C: the expected baseline consumption is required in the design document when the B-KPT records are not yet available (Annex 1, A1.5.2).'
                    : 'Option C: the measured B-KPT mean consumption is required to corroborate suppressed demand (Annex 1, A1.5.2).');
            } else if (measured / 1000 >= mslHhT) {
                log.error('Option C: measured baseline consumption (' + measured + ' kg/day) is not below the Minimum Service Level (' +
                    roundTo(mslHhT * 1000, 4) + ' kg/day); suppressed demand is not corroborated - apply Option A (Annex 1, A1.5.2).');
            } else if (stats.applies) {
                if (stats.met !== true) {
                    log.error('Option C: the corroborating B-KPT does not meet the 90/10 requirement; suppressed demand shall not be claimed (Annex 1, A1.5.2.c).');
                }
                if (!(ctx.toolPrecision && ctx.toolPrecision.baseline) && (!isNum(stats.sampleSize) || stats.sampleSize < RECH.MIN_SAMPLE)) {
                    log.error('Option C: the corroborating B-KPT needs at least ' + RECH.MIN_SAMPLE + ' households per stratum; otherwise suppressed demand shall not be claimed (Annex 1, A1.5.2.c).');
                }
            }
            l0.mean = mslHhT * 1000;                                       // P_b,mean = P_MSL (A1.5.1)
            l0.stat = l0.mean;
            baseline.msl_per_capita_t_yr = mslCapita;
            baseline.p_msl_hh_kg_day = roundTo(l0.mean, 9);
        }
    }

    // --- Consistency adjustment (Section 7.3.2.3.b), monitoring only ------------------------
    // Every baseline option: the consumption of fuel f is multiplied by (1 - d_HN) x (1 - d_f).
    // For the per-person values of Options B and C the household factor is the same as using
    // the observed household size.
    {
        for (i = 0; i < lines.length; i++) {
            var cf = (isNum(consistency.householdFactor) ? consistency.householdFactor : 1) *
                (consistency.fuelFactor && isNum(consistency.fuelFactor[lines[i].key]) ? consistency.fuelFactor[lines[i].key] : 1);
            if (cf < 1 && isNum(lines[i].stat)) { lines[i].stat = lines[i].stat * cf; }
            if (consistency.report) { lines[i].doc.consistency_factor = roundTo(cf, 9); }
        }
    }

    // --- Capping (Section 7.4.2.2 to 7.4.2.5, Eq. 4) ---------------------------------------
    // A baseline with any secondary fuel is a mixed baseline: the charcoal values apply to the
    // fuel mix expressed in tonnes of charcoal of the same useful energy.
    var capFactor = 1;
    if ((option === 'A' || option === 'AIF') && isNum(hnApplied)) {
        var rule = lines.length > 1 ? RECH.CAP.MIXED
            : (lines[0].type === 'WOOD' ? RECH.CAP.FUELWOOD : (lines[0].type === 'CHARCOAL' ? RECH.CAP.CHARCOAL : RECH.CAP.MIXED));
        var perCapita;
        if (rule !== RECH.CAP.MIXED) {
            // Per-capita consumption (Section 7.3.7.2): P_b,person,yr = P_b x 365 / HN_b
            perCapita = isNum(lines[0].stat) ? lines[0].stat / 1000 * RECH.DAYS_PER_YEAR / hnApplied : undefined;
        } else {
            var useful = 0;
            var complete = true;
            for (i = 0; i < lines.length; i++) {
                if (isNum(lines[i].stat) && isNum(lines[i].ncv) && isNum(lines[i].eta)) {
                    useful += lines[i].stat / 1000 * lines[i].ncv * lines[i].eta;
                } else {
                    complete = false;
                    if (!isNum(lines[i].eta)) {
                        log.error('Fuel "' + lines[i].doc.fuel_name + '": the typical thermal efficiency of the baseline device is required to express a mixed baseline in useful energy (Section 7.4.2.3).');
                    }
                }
            }
            perCapita = complete
                ? useful / (RECH.CHARCOAL.NCV * RECH.BASELINE_EFFICIENCY.CHARCOAL / 100) * RECH.DAYS_PER_YEAR / hnApplied
                : undefined;
        }
        baseline.cap_category_applied = rule.LABEL;
        baseline.p_per_capita_t_yr = roundTo(perCapita, 6);
        baseline.threshold_t_per_capita_yr = rule.THRESHOLD;
        baseline.cap_t_per_capita_yr = rule.CAP;
        var exceedsThreshold = isNum(perCapita) && perCapita > rule.THRESHOLD + 1e-12;
        baseline.threshold_exceeded = exceedsThreshold ? 'Yes' : 'No';
        if (exceedsThreshold) {
            var justified = typeof baseline.threshold_justification === 'string' && baseline.threshold_justification.trim() !== '';
            if (justified) {
                log.note('Baseline consumption (' + roundTo(perCapita, 4) + ' t/person/yr) exceeds the threshold of ' + rule.THRESHOLD +
                    ' t/person/yr; the justification and third-party substantiation shall be assessed by the VVB (Section 7.4.2.4).');
            } else {
                log.error('Baseline consumption (' + roundTo(perCapita, 4) + ' t/person/yr) exceeds the threshold of ' + rule.THRESHOLD +
                    ' t/person/yr: a context-specific justification substantiated by independent third-party studies is required (Section 7.4.2.4).');
            }
        }
        // Decision A18: the threshold and cap of Section 7.4.2.3 were set for cooking. For space
        // heating the developer may ask that the cap is not applied; the request needs a
        // justification and the explicit approval of the VVB.
        var exemptionAsked = isYes(baseline.space_heating_cap_exemption);
        var exemptionGranted = false;
        if (exemptionAsked) {
            var capJustified = typeof baseline.space_heating_cap_justification === 'string' && baseline.space_heating_cap_justification.trim() !== '';
            if (!ctx.spaceHeater) {
                log.error('The request not to apply the cap is only available for space heating: the technology type of the activity scenario is not a space heater (A18).');
            } else if (!capJustified) {
                log.error('Space heating: the request not to apply the cap needs a justification substantiated by independent third-party sources (A18).');
            } else {
                exemptionGranted = true;
            }
        }
        if (isNum(perCapita) && perCapita > rule.CAP) {
            if (exemptionGranted) {
                log.note('Space heating: baseline consumption (' + roundTo(perCapita, 4) + ' t/person/yr) is above the cap of ' + rule.CAP +
                    ' t/person/yr, which was set for cooking. The cap is not applied at the request of the developer; the request needs the explicit approval of the VVB (A18).');
                log.approval('Space heating: baseline consumption of ' + roundTo(perCapita, 4) + ' t/person/yr above the cap of ' + rule.CAP +
                    ' t/person/yr (Section 7.4.2.3); the cap is not applied (A18).');
            } else {
                capFactor = rule.CAP / perCapita;      // Eq. 4: MIN[P_b,stat, P_CAP x HN_b / 365]
                log.note('Baseline consumption capped at ' + rule.CAP + ' t/person/yr (Eq. 4); scaling factor ' + roundTo(capFactor, 6) + '.');
            }
        }
        if (exemptionAsked) {
            baseline.cap_exemption_applied = exemptionGranted && isNum(perCapita) && perCapita > rule.CAP ? 'Yes' : 'No';
        }
        baseline.cap_applied = capFactor < 1 ? 'Yes' : 'No';
        baseline.cap_scaling_factor = roundTo(capFactor, 9);
    }
    for (i = 0; i < lines.length; i++) {
        if (isNum(lines[i].stat)) {
            // Eq. 4: cap factor (1 unless capped); Eq. 6: 5% discount on the Minimum Service Level
            // (Option C) and on the default (Option B)
            lines[i].adj = lines[i].stat * (option === 'B' || option === 'C' ? RECH.DEFAULT_DISCOUNT : capFactor);
        }
    }

    // --- Emission intensities per technology-day (Eq. 1 and Eq. 8 without N x U) ------------
    for (i = 0; i < lines.length; i++) {
        var ln = lines[i];
        var share = ln.biomass ? fnrb : 1;           // "When the fuel is fossil fuel, fNRB = 1"
        var ef = isNum(ln.efCo2) && isNum(share) && isNum(ln.efNonCo2) ? ln.efCo2 * share + ln.efNonCo2 : undefined;
        ln.ef = ef;
        if (!isNum(ln.mean) || !isNum(ln.adj) || !isNum(ef) || !isNum(ln.ncv)) {
            result.valid = false;
            continue;
        }
        result.intensityUnadj += ln.mean / 1000 * ln.ncv * ef;
        result.intensityUnc += ln.adj / 1000 * ln.ncv * ef;
        result.energyAdj += ln.adj / 1000 * ln.ncv;
        ln.doc.p_stat_kg_day = roundTo(ln.stat, 9);
        ln.doc.p_adj_kg_day = roundTo(ln.adj, 9);
        ln.doc.ef_effective_t_per_tj = roundTo(ef, 6);
    }
    result.lines = lines;
    baseline.emission_intensity_unadj_t_day = result.valid ? roundTo(result.intensityUnadj, 12) : undefined;
    baseline.emission_intensity_unc_t_day = result.valid ? roundTo(result.intensityUnc, 12) : undefined;
    return result;
}

/**
 * Activity scenario p: Eq. 13 to Eq. 16 without N x U.
 * baselineResult provides fNRB for the activity biomass fuels. A fossil fuel is counted with
 * its own emission factor and fNRB = 1 (Section 3.2.5.1).
 */
function rechActivity(activity, baselineResult, ctx, log) {
    var fuels = arr(activity.fuels);
    var result = { lines: [], intensityUnadj: 0, intensity: 0, valid: true, hasFossil: false };
    var i;
    if (fuels.length === 0) {
        // A zero-fuel activity scenario (e.g. solar technology with no stacking measured) must be explicit.
        if (!isYes(activity.zero_fuel_activity)) {
            log.error('At least one activity fuel is required, or confirm that the activity scenario consumes no fuel (solar technology).');
            result.valid = false;
        }
        activity.emission_intensity_unadj_t_day = 0;
        activity.emission_intensity_t_day = 0;
        return result;
    }

    var params = [];
    for (i = 0; i < fuels.length; i++) {
        params.push(rechFuelParameters(fuels[i], ctx, log, 'activity', num(activity.thermal_efficiency_pct)));
    }

    // --- 90/10 rule on the total of the P-KPT (Eq. 14 / Eq. 15) -----------------------------
    var tool = ctx.toolPrecision && ctx.toolPrecision.activity;
    var stats = rechScenarioStatistics(activity, params, 'UPPER', { metric: ctx.metric, fnrb: baselineResult.fnrb, householdSize: baselineResult.householdSize, daysOfUse: ctx.daysOfUse, tool: tool }, log);
    if (!stats.applies && ctx.exAnte) {
        stats = { applies: true, factor: 1 };           // design document: expected consumption, no sample yet
    } else if (!stats.applies) {
        log.error('P-KPT: the household records of the P-KPT are required (Section 8.2.4.1).');
    } else if (isNum(stats.sampleSize) && stats.sampleSize < RECH.MIN_SAMPLE && !tool) {
        log.warn('P-KPT: ' + stats.sampleSize + ' households, below the minimum of ' + RECH.MIN_SAMPLE + ' (Section 14.5.3).');
    }

    for (i = 0; i < fuels.length; i++) {
        var f = fuels[i];
        var p = params[i];
        var mean = num(f.p_mean_kg_day);
        if (!isNum(mean) || mean < 0) {
            log.error('Fuel "' + f.fuel_name + '": mean fuel consumption (kg per unit per day) is required.');
            mean = undefined;
        }
        var share;
        if (p.biomass) {
            share = baselineResult.fnrb;                            // fNRB_adj = baseline fNRB for biomass
            if (!isNum(share)) {
                log.error('Fuel "' + f.fuel_name + '": fNRB of the baseline scenario is required for activity biomass fuels.');
            }
        } else {
            result.hasFossil = true;
            share = 1;
        }
        var ef = isNum(p.efCo2) && isNum(share) && isNum(p.efNonCo2) ? p.efCo2 * share + p.efNonCo2 : undefined;
        var adj = isNum(mean) && stats.applies && isNum(stats.factor) ? mean * stats.factor : undefined;
        var line = { doc: f, key: dsmartFuelKey(f.fuel_name), type: p.type, biomass: p.biomass, ncv: p.ncv, eta: p.eta, mean: mean, adj: adj, ef: ef };
        result.lines.push(line);
        if (!isNum(line.mean) || !isNum(line.adj) || !isNum(ef) || !isNum(p.ncv)) {
            result.valid = false;
            continue;
        }
        // Tool 07 Section 7.1.2.2: methodological caps are never applied to activity consumption.
        result.intensityUnadj += line.mean / 1000 * p.ncv * ef;
        result.intensity += line.adj / 1000 * p.ncv * ef;
        f.p_adj_kg_day = roundTo(line.adj, 9);
        f.ef_effective_t_per_tj = roundTo(ef, 6);
    }
    activity.emission_intensity_unadj_t_day = result.valid ? roundTo(result.intensityUnadj, 12) : undefined;
    activity.emission_intensity_t_day = result.valid ? roundTo(result.intensity, 12) : undefined;
    return result;
}

/** Technology checks of Section 3.2 that can be evaluated deterministically. */
function rechTechnologyChecks(activity, ctx, log) {
    var checks = { efficiency: true, output: true };
    var cls = efficiencyClassCode(activity.efficiency_class);
    var eff = num(activity.thermal_efficiency_pct);
    if (cls !== 'NA') {
        var min = RECH.MIN_EFFICIENCY[cls];
        if (!isNum(eff)) {
            log.error('Rated thermal efficiency (ICS 1) is required for biomass cookstoves (Section 3.2.1.1).');
            checks.efficiency = false;
        } else if (eff < min) {
            if (isYes(activity.efficiency_transition_exemption)) {
                // Section 3.2.2: units distributed on or before 31/12/2027 under activities submitted before V5.0.
                log.note('Thermal efficiency ' + eff + '% is below the V5.0 minimum of ' + min +
                    '%: transition exemption claimed (units distributed on or before 31/12/2027 under an activity submitted before V5.0, Section 3.2.2).');
            } else {
                log.error('Thermal efficiency ' + eff + '% is below the minimum of ' + min + '% (Section 3.2.1.2).');
                checks.efficiency = false;
            }
        }
    }
    var kw = num(activity.useful_energy_output_kw);
    if (!isNum(kw)) {
        log.error('Continuous useful energy output per unit (kW) is required (Section 3.2.2.1).');
        checks.output = false;
    } else if (kw >= RECH.MAX_USEFUL_OUTPUT_KW) {
        log.error('Continuous useful energy output of ' + kw + ' kW is not below 150 kW per unit (Section 3.2.2.1).');
        checks.output = false;
    }
    activity.check_efficiency_threshold = checks.efficiency ? 'Pass' : 'Fail';
    activity.check_useful_energy_output = checks.output ? 'Pass' : 'Fail';
    return checks;
}

/** Emission factor for embodied emissions of the activity device (Section 9.2.2). */
function rechEmef(activity, log) {
    if (enumIs(activity.emef_source, 'Activity-specific')) {
        var v = num(activity.emef_t_per_unit);
        if (!isNum(v) || v < 0) {
            log.error('Activity-specific embodied emission factor (tCO2e per unit) is required.');
            return undefined;
        }
        return v;
    }
    activity.emef_t_per_unit = RECH.EMEF_DEFAULT;
    return RECH.EMEF_DEFAULT;
}

/**
 * Embodied emissions leakage (Section 9.2.3).
 *   Eq. 18 (upfront):    LE = N_disseminated,y x EMEF
 *   Eq. 19 (amortized):  LE = N x EMEF / 5, where N covers the units newly
 *                        disseminated in year y plus units of earlier years whose
 *                        embodied emissions are still being amortized.
 *   9.2.3.2 true-up:     remaining unaccounted embodied emissions are deducted in full.
 */
function rechEmbodiedLeakage(activity, data, log) {
    var emef = rechEmef(activity, log);
    var pathway = embodiedPathwayCode(activity.embodied_pathway);
    var life = num(activity.technical_lifetime_years);
    if (!isNum(life) || life <= 0) {
        log.error('Expected technical life of the activity technology in years (ICS 6) is required.');
    } else if (pathway === 'AMORTIZED' && life < 5) {
        log.error('Embodied emissions shall be deducted upfront for technologies with a technical lifetime below 5 years (Section 9.2.3.1.a).');
    }
    var units = num(data.units_disseminated, 0);
    if (units < 0) {
        log.error('Units disseminated cannot be negative.');
        units = 0;
    }
    if (!isNum(emef)) {
        return undefined;
    }
    var le;
    if (pathway === 'UPFRONT') {
        le = units * emef;                                                   // Eq. 18
    } else {
        var prior = num(data.units_prior_amortizing, 0);
        le = (units + prior) * emef / RECH.EMBODIED_AMORTIZATION_YEARS;       // Eq. 19
        if (isYes(data.final_issuance_true_up)) {
            var cumulative = num(data.cumulative_units_disseminated);
            var deducted = num(data.embodied_deducted_previously_t, 0);
            if (!isNum(cumulative)) {
                log.error('True-up: cumulative units disseminated in the first crediting period are required (Section 9.2.3.2).');
            } else {
                var remaining = Math.max(0, cumulative * emef - deducted);
                if (remaining > le) {
                    log.note('True-up at final issuance: remaining unaccounted embodied emissions deducted in full (Section 9.2.3.2).');
                    le = remaining;
                }
            }
        }
    }
    return le;
}

/**
 * Market and behavioural leakage of one vintage (Section 9.3, Eq. 20 and Eq. 21).
 * vintage / singleVintage: an Option 3 source is counted in the vintage it is entered for;
 * a source without a year is accepted only when the document covers a single vintage.
 */
function rechMarketLeakage(doc, beMinusAe, log, vintage, singleVintage) {
    var opt = optionNumber(doc.market_leakage_option);
    if (opt === 1) {
        if (isYes(doc.market_leakage_condition_1) && isYes(doc.market_leakage_condition_2)) {
            return 0;
        }
        log.note('Market leakage Option 1 requires both conditions to be demonstrated; the 2% conservative default (Option 2) is applied instead (Section 9.3.2.2).');
        opt = 2;
    }
    if (opt === 3) {
        var total = 0;
        var sources = arr(doc.market_leakage_sources);
        if (sources.length === 0) {
            log.error('Market leakage Option 3: at least one assessed leakage source is required (Section 9.3.2.3).');
        }
        for (var i = 0; i < sources.length; i++) {
            var v = num(sources[i].leakage_t);
            var year = num(sources[i].vintage_year);
            if (!isNum(v) || v < 0) {
                log.error('Market leakage source ' + (i + 1) + ': a non-negative quantity (tCO2e) is required.');
            } else if (!isNum(year)) {
                if (singleVintage === false) {
                    log.error('Market leakage source ' + (i + 1) + ': the vintage year is required when the document covers several vintages.');
                } else {
                    total += v;
                }
            } else if (!isNum(vintage) || year === vintage) {
                total += v;
            }
        }
        return total;                                                        // Eq. 21
    }
    if (opt !== 2) {
        log.error('Market leakage option (1, 2 or 3) is required (Section 9.3.2).');
    }
    return Math.max(0, beMinusAe) * RECH.MARKET_LEAKAGE_DEFAULT;             // Eq. 20
}

/** Hawthorne effect adjustment index (Section 10.1.2.3, Eq. 23 and Eq. 24). */
function rechHawthorne(doc, vintageYear, log) {
    var opt = optionNumber(doc.hawthorne_option);
    if (opt === 3) {
        var representative = isYes(doc.hawthorne_continuous_sample_representative);
        var overlapping = isYes(doc.hawthorne_continuous_overlaps_kpt) || isYes(doc.hawthorne_entirely_continuous);
        if (representative && overlapping) {
            return 1;
        }
        log.note('Hawthorne Option 3 conditions are not confirmed (representative 90/10 sample and overlap with the P-KPT, or crediting entirely on continuous monitoring); the default factor is applied.');
        opt = 1;
    }
    if (opt === 2) {
        var m = num(doc.hawthorne_ptc_normal);
        var k = num(doc.hawthorne_ptc_kpt);
        if (isNum(m) && isNum(k) && k > 0 && m >= 0) {
            return Math.min(1, m / k);                                       // Eq. 24
        }
        log.error('Hawthorne Option 2: PTC_m and PTC_KPT (cooking events per day, PTC_KPT > 0) are required (Eq. 24).');
        return rechHawthorneDefault(vintageYear);
    }
    if (opt !== 1) {
        log.error('Hawthorne effect option (1, 2 or 3) is required (Section 10.1.2.3).');
    }
    if (isNum(vintageYear) && vintageYear < 2026) {
        log.warn('Vintage ' + vintageYear + ' precedes Table 9; the Phase 1 default (0.90) is applied.');
    }
    return rechHawthorneDefault(vintageYear);                                // Eq. 23
}

// =============================================================================
// RECH V5.0 - ex-post calculation of one monitoring report.
//
// A monitoring report can cover several calendar years. Emission reductions are
// calculated per vintage (calendar year), because the Downward Adjustment Factor
// (Section 7.4.6.1) and the Hawthorne default (Table 9) are defined per calendar
// year; the report holds one row of results per vintage and credits are issued
// per vintage.
// =============================================================================

/**
 * Cumulative usage rate U_p,y from the usage survey (ICS 22): average over the age
 * cohorts weighted by their units (Section 14.5.4), 90/10 rule with the lower bound
 * if not met (Table 10).
 *
 * Precision: the survey is treated as one simple random sample of the pooled size,
 * SE = sqrt(U (1 - U) / n) with n the total number of households surveyed. A stratified
 * calculation would need the sampling design of each survey.
 */
function rechUsageFromSurvey(cohorts, log) {
    var out = { mean: undefined, applied: undefined };
    if (cohorts.length === 0) {
        log.error('Usage survey results by age cohort are required (ICS 22).');
        return out;
    }
    var total = 0;
    var i;
    for (i = 0; i < cohorts.length; i++) {
        total += num(cohorts[i].units_operational, 0);
    }
    if (!(total > 0)) {
        log.error('Usage survey: the number of units in the age cohorts must be greater than zero.');
        return out;
    }
    var mean = 0;
    var sample = 0;
    for (i = 0; i < cohorts.length; i++) {
        var c = cohorts[i];
        var label = 'Usage cohort ' + (c.cohort_label || (i + 1));
        var units = num(c.units_operational, 0);
        var n = num(c.sample_size, 0);
        var u = num(c.usage_rate);
        if (!isNum(u) || u < 0 || u > 1) {
            log.error(label + ': usage rate must be a fraction between 0 and 1.');
            continue;
        }
        // Section 14.4.4: a data gap on a baseline-side parameter is entered as a usage rate of zero.
        var required = Math.min(RECH.MIN_SAMPLE, units);
        if (n < required) {
            log.warn(label + ': sample size ' + n + ' is below the minimum of ' + required +
                ' (50 households per age group, or all units of a smaller cohort; ICS 22).');
        }
        var w = units / total;
        c.cohort_weight = roundTo(w, 6);
        mean += w * u;
        sample += n;
    }
    if (sample < 2) {
        log.error('Usage survey: a total sample size of at least 2 is required.');
        return out;
    }
    var prec = proportionPrecision(Math.min(1, Math.max(0, mean)), sample);
    out.mean = mean;
    out.relativePrecision = prec.relativePrecision;
    out.met = prec.met;
    out.applied = prec.met ? mean : Math.max(0, prec.lowerBound90);
    if (!prec.met) {
        log.note('Usage rate: 90/10 precision not met; the lower bound of the one-sided 90% confidence interval is applied (Table 10).');
    }
    return out;
}

/**
 * Consistency check between the baseline scenario and the activity households
 * (Section 7.3.2). Only deviations that lower baseline emissions count:
 *   - household size: the activity households are smaller than HN_b;
 *   - prevalence of a fuel: fewer activity households used a baseline fuel (in the 30 days
 *     before they received the activity technology) than the baseline scenario assumes.
 * Up to 20% (relative) the baseline is adjusted: every fuel is reduced by the household-size
 * deviation and each fuel by its own prevalence deviation (fuel consumption is taken to be
 * proportional to the share of households using the fuel). Above 20% the baseline scenario
 * is invalid until it is redefined.
 */
function rechConsistencyCheck(pair, baseline, log) {
    var out = { householdFactor: 1, householdSize: undefined, fuelFactor: {}, invalid: false, report: true };
    var hn = num(baseline.household_size);
    var obsHn = num(pair.observed_household_size);
    var redefined = isYes(pair.baseline_redefined);
    var fuels = arr(baseline.fuels);
    var devHn = 0;
    var worst = 0;
    var reported = isNum(obsHn);
    var i;
    if (isNum(hn) && hn > 0 && isNum(obsHn) && obsHn > 0 && obsHn < hn) {
        devHn = (hn - obsHn) / hn;                         // 7.3.2.2.b: smaller actual household size
    }
    var devFuel = [];
    for (i = 0; i < fuels.length; i++) {
        var est = num(fuels[i].households_using_pct);
        var obs = num(fuels[i].observed_households_using_pct);
        var dev = 0;
        if (isNum(obs)) { reported = true; }
        if (isNum(est) && est > 0 && isNum(obs) && obs >= 0 && obs < est) {
            dev = (est - obs) / est;                       // 7.3.2.2.a: lower prevalence of the fuel
        }
        if (isNum(obs) && !isNum(est)) {
            log.warn('Fuel "' + fuels[i].fuel_name + '": the observed share of households using the fuel is reported but the baseline share is not; the fuel is not checked.');
        }
        devFuel.push(dev);
        fuels[i].prevalence_deviation = roundTo(dev, 6);
        if (dev > worst) { worst = dev; }
    }
    pair.household_size_deviation = roundTo(devHn, 6);
    var material = devHn > 0 || worst > 0;
    pair.material_discrepancy = material ? 'Yes' : 'No';
    if (!reported) {
        log.warn('Consistency check (Section 7.3.2): the observed household size and the observed share of households using each baseline fuel are not reported.');
    }
    if (material && !redefined) {
        if (devHn > RECH.VALIDITY_THRESHOLD + 1e-12 || worst > RECH.VALIDITY_THRESHOLD + 1e-12) {
            // 7.3.2.3.c: > 20% -> the baseline scenario is invalid for this cohort.
            out.invalid = true;
            log.error('Consistency check: the deployed population deviates by more than 20% from the baseline scenario (household size ' +
                (devHn * 100).toFixed(1) + '%, largest fuel prevalence deviation ' + (worst * 100).toFixed(1) +
                '%). The baseline scenario is invalid for this cohort and shall be redefined via a new Baseline KPT and survey (Section 7.3.2.3.c).');
        } else {
            // 7.3.2.3.b: <= 20% -> conservative adjustment to the observed, lower-emitting profile.
            if (devHn > 0) {
                out.householdFactor = obsHn / hn;
                out.householdSize = obsHn;
                log.note('Consistency check: observed household size ' + obsHn + ' is ' + (devHn * 100).toFixed(1) +
                    '% below HN_b; baseline consumption of every fuel is reduced accordingly and the observed size is used per person (Section 7.3.2.3.b).');
            }
            for (i = 0; i < fuels.length; i++) {
                if (devFuel[i] > 0) {
                    out.fuelFactor[dsmartFuelKey(fuels[i].fuel_name)] = 1 - devFuel[i];
                    log.note('Consistency check: fuel "' + fuels[i].fuel_name + '" is used by ' + (devFuel[i] * 100).toFixed(1) +
                        '% fewer households than in the baseline scenario; its baseline consumption is reduced accordingly (Section 7.3.2.3.b).');
                }
            }
        }
    }
    pair.household_size_adjustment_factor = roundTo(out.householdFactor, 9);
    return out;
}

/** Copy the Tool 07 field-test results onto the scenario and fuel lines of the parent methodology. */
function rechApplyDsmartFuels(test, summary, scenario, side, log) {
    var toolFuels = arr(test.fuels);
    var lines = arr(scenario.fuels);
    var byName = {};
    var i;
    for (i = 0; i < lines.length; i++) {
        byName[dsmartFuelKey(lines[i].fuel_name)] = lines[i];
    }
    var matched = {};
    for (i = 0; i < toolFuels.length; i++) {
        var tf = toolFuels[i];
        var key = dsmartFuelKey(tf.fuel_name);
        var line = byName[key];
        if (!line) {
            log.error('Tool 07 ' + side + ' fuel "' + tf.fuel_name + '" has no matching fuel line (NCV and emission factors) in the ' + side + ' scenario.');
            continue;
        }
        matched[key] = true;
        // Tool 07 Section 6.2.3.1: dry-mass results need a dry-basis NCV.
        if (moistureHandlingCode(tf.moisture_handling) === 'DRY' && enumIs(line.parameter_source, 'Methodology default')) {
            log.error('Fuel "' + tf.fuel_name + '": dKPT results are expressed in dry mass, so a dry-basis NCV shall be applied instead of the wet-basis methodology default, or the mass shall be normalised (Tool 07, 6.2.3.1).');
        }
        line.p_mean_kg_day = tf.p_mean_kg_day;
    }
    for (i = 0; i < lines.length; i++) {
        if (!matched[dsmartFuelKey(lines[i].fuel_name)]) {
            log.error('Fuel "' + lines[i].fuel_name + '" of the ' + side + ' scenario was not measured in the Tool 07 field test; the dKPT covers all fuels used by the household.');
        }
    }
    // The 90/10 result of the field test (households as the sample), used for the scenario.
    var precision = (summary && summary.precision) || {};
    return { met: !!precision.met, relative: precision.relative, factor: precision.factor, sampleSize: precision.sampleSize };
}

/** Give the Tool 07 fuel lists the NCV, emission factor and device efficiency of the parent fuel lines. */
function rechPassFuelWeights(test, scenario, side, ctx, fnrb, defaultEfficiencyPct) {
    if (!test) { return; }
    var lines = arr(scenario.fuels);
    var byName = {};
    var scratch = makeLog();
    var i;
    for (i = 0; i < lines.length; i++) {
        byName[dsmartFuelKey(lines[i].fuel_name)] = lines[i];
    }
    var toolFuels = arr(test.fuels);
    for (i = 0; i < toolFuels.length; i++) {
        var line = byName[dsmartFuelKey(toolFuels[i].fuel_name)];
        if (!line) { continue; }
        var p = rechFuelParameters(line, ctx, scratch, side, defaultEfficiencyPct);
        var share = p.biomass ? fnrb : 1;
        if (isNum(p.ncv)) { toolFuels[i].ncv_tj_per_t = p.ncv; }
        if (isNum(p.efCo2) && isNum(p.efNonCo2) && isNum(share)) { toolFuels[i].ef_t_per_tj = roundTo(p.efCo2 * share + p.efNonCo2, 6); }
        if (isNum(p.eta)) { toolFuels[i].stove_efficiency_pct = roundTo(p.eta * 100, 6); }
    }
}

/**
 * One baseline/activity scenario pair (b, p) of a monitoring report.
 * ctx.years: [{ year, start, end, last }] - the vintages of the report with their sub-periods.
 * Returns { years: { <year>: { beUnadj, beUnc, aeUnadj, ae, leEmbodied, he } }, valid }.
 */
function rechMonitoringPair(pair, ctx, parentLog) {
    var log = makeLog();
    var name = pair.pair_name || 'pair';
    var baseline = pair.baseline || {};
    var activity = pair.activity || {};
    var result = { years: {}, valid: true };
    var blocked = false;
    var i;
    // The ex-ante forecast belongs to the design document; it is not carried into monitoring results.
    delete pair.forecast;

    // --- Tool 07 (optional add-on) ----------------------------------------------------------
    var app = dsmartApplicationCode(pair.dsmart_application);
    var tool = null;
    var toolRun = null;
    var toolPrecision = {};
    if (app !== 'NONE') {
        tool = pair.dsmart;
        if (!tool) {
            log.error('Tool 07 D-SMART is selected but its data are not provided.');
            app = 'NONE';
        } else {
            tool.application_mode = pair.dsmart_application;
            tool.precision_metric = pair.precision_metric;
            tool.intervention_type = activity.intervention_type;
            tool.baseline_option = baseline.baseline_option;
            tool.monitoring_period_start = ctx.periodStart;
            tool.monitoring_period_end = ctx.periodEnd;
            if (arr(tool.activity_database_batches).length === 0 && arr(pair.batches).length > 0) {
                tool.activity_database_batches = JSON.parse(JSON.stringify(arr(pair.batches)));
            }
            rechPassFuelWeights(tool.baseline_field_test, baseline, 'baseline', ctx, num(baseline.fnrb));
            rechPassFuelWeights(tool.project_field_test, activity, 'activity', ctx, num(baseline.fnrb), num(activity.thermal_efficiency_pct));
            toolRun = dsmartCompute(tool).values;
            mergeLog(log, { notes: tool.calculation_notes, warnings: tool.calculation_warnings, errors: tool.calculation_errors }, 'Tool 07: ');
            blocked = isYes(tool.er_claim_blocked);
            if (tool.baseline_field_test) {
                toolPrecision.baseline = rechApplyDsmartFuels(tool.baseline_field_test, toolRun.baseline, baseline, 'baseline', log);
            }
            if (tool.project_field_test) {
                toolPrecision.activity = rechApplyDsmartFuels(tool.project_field_test, toolRun.activity, activity, 'activity', log);
            }
        }
    }

    // --- Intervention type / baseline option consistency (Section 7.3.6.1) ---------------------
    var type = interventionCode(activity.intervention_type);
    var option = baselineOptionCode(baseline.baseline_option);
    if (!type) {
        log.error('Intervention type (A, B or C) is required.');
    } else if (type === 'B' && !(option === 'B' || option === 'C')) {
        log.error('Intervention Type B uses a default (Option B) or MSL (Option C) baseline.');
    } else if ((type === 'A' || type === 'C') && !(option === 'A' || option === 'AIF')) {
        log.error('Intervention Types A and C use a Baseline KPT (Option A).');
    }
    if (type === 'B' && ctx.scale === 'LARGE') {
        log.error('Intervention Type B is limited to micro- and small-scale activities.');
    }
    if (app === 'NONE' && option !== 'B' && option !== 'AIF' && !pair.precision_metric) {
        log.warn('The metric on which the 90/10 rule of the KPTs is evaluated (total useful energy or total emissions) is not declared.');
    }

    // --- Use period shorter than the year (A19) ---------------------------------------------------
    var daysOfUse = rechDaysOfUse(pair, log);
    if (daysOfUse < 365 && (app === 'FULL' || technologyDaysSourceCode(pair.technology_days_source) === 'BATCHES')) {
        log.error('Days of use per year below 365: technology-days computed from commissioning batches count every calendar day; enter the technology-days of the days of use per vintage year (A19).');
    }

    // --- Baseline and activity fuel consumption -------------------------------------------------
    var consistency = rechConsistencyCheck(pair, baseline, log);
    var bctx = {
        scale: ctx.scale,
        ssaOrLdc: ctx.ssaOrLdc,
        consistency: consistency,
        activityFossil: rechActivityFossilFuels(activity),
        metric: precisionMetricCode(pair.precision_metric),
        toolPrecision: toolPrecision,
        spaceHeater: rechIsSpaceHeater(activity),
        daysOfUse: daysOfUse
    };
    var b = rechBaseline(baseline, bctx, log);
    var a = rechActivity(activity, b, bctx, log);

    // --- ICS 21: P-KPT results are valid for a maximum of two years from data collection -----------
    var kptDay = dayNumber(pair.p_kpt_date);
    var endDay = dayNumber(ctx.periodEnd);
    if (app !== 'NONE' && tool) {
        // Tool 07 D-SMART 1 and 2: field tests are repeated every other year and are valid for two years.
        var tests = [['Baseline Field Test', tool.baseline_field_test], ['Project Field Test', tool.project_field_test]];
        for (i = 0; i < tests.length; i++) {
            var testDay = tests[i][1] ? dayNumber(tests[i][1].test_end_date) : undefined;
            if (isNum(testDay) && isNum(endDay) && endDay - testDay > 731) {
                log.error('The ' + tests[i][0] + ' is older than two years at the end of the monitoring period; a new field test is required (Tool 07, D-SMART 1 and 2).');
            }
        }
    } else if (app === 'NONE') {
        if (!isNum(kptDay)) {
            log.warn('The date of the P-KPT is not reported; P-KPT results are valid for a maximum of two years (ICS 21).');
        } else if (isNum(endDay) && endDay - kptDay > 731) {
            log.error('The P-KPT is older than two years at the end of the monitoring period; a new P-KPT is required (ICS 21).');
        }
    }

    // --- Data by vintage year -----------------------------------------------------------------------
    var rows = {};
    var list = arr(pair.monitoring_years);
    for (i = 0; i < list.length; i++) {
        var ry = num(list[i].year);
        if (!isNum(ry)) {
            log.error('Monitoring data row ' + (i + 1) + ': the vintage year is required.');
        } else if (rows[ry]) {
            log.error('Monitoring data: vintage year ' + ry + ' is entered more than once.');
        } else {
            rows[ry] = list[i];
        }
    }
    var fromBatches = technologyDaysSourceCode(pair.technology_days_source) === 'BATCHES';
    if (fromBatches) {
        if (arr(pair.batches).length === 0) {
            log.error('Technology-days: at least one commissioning batch is required.');
        }
        // writes the technology-days of each batch over the whole monitoring period
        technologyDaysFromBatches(pair.batches, ctx.periodStart, ctx.periodEnd, log);
    } else if (app === 'FULL') {
        log.warn('Tool 07 full application: N_b,p,y shall be calculated from the Digital Sales Platform / Activity Database (Eq. 3); provide commissioning batches.');
    }
    if (app !== 'FULL' && usageSourceCode(pair.usage_source) === 'DSMART') {
        log.error('The digital usage rate is only available with the full application of Tool 07.');
    }
    // ICS 22: the claimable usage rate is capped by the monitoring level. Tool 07 is continuous
    // digital monitoring, so no cap applies to the digital usage rate.
    var cap = app === 'FULL' ? 1 : usageLevelCap(pair.usage_monitoring_level);
    var cohortsAll = arr(pair.usage_cohorts);
    var toolExempt = app === 'FULL' && tool && isYes(tool.hawthorne_exemption_applies);
    if (toolExempt) {
        log.note('Tool 07 full application: the Hawthorne effect index of this pair is 1.0 (Tool 07 Section 9.1.3); the activity-level Hawthorne option is not applied to it.');
    }

    var totals = { days: 0, beUnadj: 0, beUnc: 0, aeUnadj: 0, ae: 0, leEmbodied: 0 };
    var embodiedInReport = 0;
    for (i = 0; i < ctx.years.length; i++) {
        var yr = ctx.years[i];
        var ylog = makeLog();
        var row = rows[yr.year];
        var res = { beUnadj: 0, beUnc: 0, aeUnadj: 0, ae: 0, leEmbodied: 0, he: toolExempt ? 1 : undefined };
        result.years[yr.year] = res;
        if (!row) {
            log.error('Monitoring data for vintage ' + yr.year + ' are missing: add one row per vintage year of the monitoring period.');
            result.valid = false;
            continue;
        }

        // N_b,p,y: technology-days (ICS 19; Tool 07 Eq. 3)
        var nDays;
        if (fromBatches) {
            var copy = JSON.parse(JSON.stringify(arr(pair.batches)));
            nDays = technologyDaysFromBatches(copy, yr.start, yr.end, makeLog());
        } else {
            nDays = num(row.technology_days_direct);
            if (!isNum(nDays) || nDays < 0) {
                ylog.error('Technology-days N_b,p,y (ICS 19) are required.');
                nDays = undefined;
            }
        }
        row.technology_days = roundTo(nDays, 4);

        // U_p,y: cumulative usage rate (ICS 22; Tool 07 Eq. 1)
        var usage;
        var usageMean;
        if (app === 'FULL') {
            usage = toolRun ? toolRun.usageRate : undefined;      // unrounded Tool 07 Eq. 1 result
            usageMean = usage;
            if (!isNum(usage)) {
                ylog.error('Tool 07: the digital usage rate could not be determined.');
            }
        } else {
            var cohorts = [];
            for (var c = 0; c < cohortsAll.length; c++) {
                var cy = num(cohortsAll[c].vintage_year);
                if (!isNum(cy) || cy === yr.year) { cohorts.push(cohortsAll[c]); }
            }
            // A19: with a use period shorter than the year, no unit can have more technology-days
            // in a vintage than the days of use, nor than the days of the vintage in the report
            if (daysOfUse < 365 && isNum(nDays)) {
                var unitsInUse = 0;
                for (var cu = 0; cu < cohorts.length; cu++) { unitsInUse += num(cohorts[cu].units_operational, 0); }
                var vintageDays = dayNumber(yr.end) - dayNumber(yr.start) + 1;
                var ceiling = unitsInUse * Math.min(vintageDays, daysOfUse);
                if (unitsInUse > 0 && nDays > ceiling + 0.5) {
                    ylog.error('Technology-days (' + roundTo(nDays, 4) + ') exceed ' + unitsInUse + ' units x ' + Math.min(vintageDays, daysOfUse) +
                        ' days: with a use period of ' + daysOfUse + ' days per year, days outside it cannot be credited (A19).');
                }
            }
            var survey = rechUsageFromSurvey(cohorts, ylog);
            usage = survey.applied;
            usageMean = survey.mean;
            row.usage_rate_relative_precision = roundTo(survey.relativePrecision, 6);
            row.usage_rate_precision_met = survey.met === undefined ? undefined : (survey.met ? 'Yes' : 'No');
        }
        if (isNum(usage) && usage > cap) {
            ylog.note('Usage rate ' + roundTo(usage, 4) + ' capped at ' + cap + ' by the usage monitoring level (ICS 22).');
            usage = cap;
        }
        if (blocked) {
            usage = 0;
        }
        row.usage_rate_mean = roundTo(usageMean, 6);
        row.usage_rate_applied = roundTo(usage, 6);

        // Emissions (Eq. 1, 8, 13, 16)
        if (b.valid && a.valid && isNum(nDays) && isNum(usage) && !consistency.invalid) {
            var exposure = nDays * usage;
            res.beUnadj = exposure * b.intensityUnadj;                 // Eq. 1
            res.beUnc = exposure * b.intensityUnc;                     // Eq. 8
            res.aeUnadj = exposure * a.intensityUnadj;                 // Eq. 13
            res.ae = exposure * a.intensity;                           // Eq. 16
            // Section 8.2.2.4.b: baseline-fuel equivalent of non-activity improved devices is added to AE.
            var extra = num(row.ae_non_activity_devices_t, 0);
            if (extra < 0) {
                ylog.error('Activity emissions added for non-activity improved devices cannot be negative.');
                extra = 0;
            }
            res.aeUnadj += extra;
            res.ae += extra;
        } else {
            result.valid = false;
        }

        // Embodied emissions (Section 9.2); the true-up is made in the last vintage of the report.
        var le = rechEmbodiedLeakage(activity, {
            units_disseminated: row.units_disseminated,
            units_prior_amortizing: row.units_prior_amortizing,
            final_issuance_true_up: yr.last ? pair.final_issuance_true_up : undefined,
            cumulative_units_disseminated: pair.cumulative_units_disseminated,
            embodied_deducted_previously_t: num(pair.embodied_deducted_previously_t, 0) + embodiedInReport
        }, ylog);
        if (isNum(le)) {
            res.leEmbodied = le;
            embodiedInReport += le;
        } else {
            result.valid = false;
        }

        row.be_unadj_t = roundTo(res.beUnadj, 6);
        row.be_unc_t = roundTo(res.beUnc, 6);
        row.ae_unadj_t = roundTo(res.aeUnadj, 6);
        row.ae_t = roundTo(res.ae, 6);
        row.le_embodied_t = roundTo(res.leEmbodied, 6);
        res.row = row;
        totals.days += isNum(nDays) ? nDays : 0;
        totals.beUnadj += res.beUnadj;
        totals.beUnc += res.beUnc;
        totals.aeUnadj += res.aeUnadj;
        totals.ae += res.ae;
        totals.leEmbodied += res.leEmbodied;
        mergeLog(log, ylog, ctx.years.length > 1 ? yr.year + ': ' : '');
    }
    for (var key in rows) {
        if (Object.prototype.hasOwnProperty.call(rows, key) && !result.years[key]) {
            log.error('Monitoring data are entered for ' + key + ', which is outside the monitoring period.');
        }
    }

    if (log.errors.length > 0) {
        result.valid = false;
    }
    pair.technology_days = roundTo(totals.days, 4);
    pair.be_unadj_t = roundTo(totals.beUnadj, 6);
    pair.be_unc_t = roundTo(totals.beUnc, 6);
    pair.ae_unadj_t = roundTo(totals.aeUnadj, 6);
    pair.ae_t = roundTo(totals.ae, 6);
    pair.le_embodied_t = roundTo(totals.leEmbodied, 6);
    mergeLog(parentLog, log, '[' + name + '] ');
    return result;
}

/** The calendar years of a period with the part of the period that falls in each. */
function rechVintages(startIso, endIso) {
    var first = yearOf(startIso);
    var last = yearOf(endIso);
    var years = [];
    if (!isNum(first) || !isNum(last) || last < first || last - first > 30) {
        return years;
    }
    for (var y = first; y <= last; y++) {
        years.push({
            year: y,
            start: y === first ? startIso : y + '-01-01',
            end: y === last ? endIso : y + '-12-31',
            last: y === last
        });
    }
    return years;
}

/**
 * Main entry point for the monitoring report.
 * Mutates and returns the credential subject with all results (Eq. 1 to Eq. 24).
 */
function rechCalculateMonitoring(doc) {
    return calculateWithSections(doc, rechCalculateMonitoringFlat);
}

function rechCalculateMonitoringFlat(doc) {
    var log = makeLog();
    var pairs = arr(doc.scenario_pairs);
    var i;
    var j;

    // --- Monitoring period and vintages ------------------------------------------------------
    var ti = dayNumber(doc.monitoring_period_start);
    var tf = dayNumber(doc.monitoring_period_end);
    var years = [];
    if (!isNum(ti) || !isNum(tf) || tf < ti) {
        log.error('A valid monitoring period is required (start date not after end date).');
    } else {
        years = rechVintages(String(doc.monitoring_period_start).slice(0, 10), String(doc.monitoring_period_end).slice(0, 10));
    }
    var yearNumbers = [];
    for (i = 0; i < years.length; i++) { yearNumbers.push(years[i].year); }
    doc.vintage_years = yearNumbers.join(', ');
    doc.document_title = (doc.activity_title || 'Monitoring report') + ' - monitoring report' +
        (yearNumbers.length ? ', vintage' + (yearNumbers.length > 1 ? 's ' : ' ') + yearNumbers.join(', ') : '');
    doc.monitoring_period_days = isNum(ti) && isNum(tf) ? tf - ti + 1 : undefined;   // both dates inclusive

    var ctx = {
        scale: scaleCode(doc.activity_scale),
        ssaOrLdc: isYes(doc.host_country_ssa_or_ldc),
        periodStart: doc.monitoring_period_start,
        periodEnd: doc.monitoring_period_end,
        years: years
    };
    if (!ctx.scale) {
        log.error('Activity scale (micro, small or large) is required.');
    }
    if (pairs.length === 0) {
        log.error('At least one baseline/activity scenario pair is required.');
    }

    // --- Vintage rows: Downward Adjustment Factor per calendar year (Section 7.4.6, ICS 25) ------
    var vintageRows = {};
    var entered = arr(doc.vintages);
    for (i = 0; i < entered.length; i++) {
        var vy = num(entered[i].year);
        if (!isNum(vy)) {
            log.error('Vintage row ' + (i + 1) + ': the vintage year is required.');
        } else if (vintageRows[vy]) {
            log.error('Vintage year ' + vy + ' is entered more than once.');
        } else if (yearNumbers.indexOf(vy) < 0) {
            log.error('Vintage year ' + vy + ' is outside the monitoring period.');
        } else {
            vintageRows[vy] = entered[i];
        }
    }

    // --- Scenario pairs ----------------------------------------------------------------------------
    var pairResults = [];
    var allValid = true;
    for (i = 0; i < pairs.length; i++) {
        var r = rechMonitoringPair(pairs[i], ctx, log);
        if (!r.valid) { allValid = false; }
        pairResults.push(r);
    }

    // --- Each vintage: Eq. 9 to Eq. 12, leakage, Eq. 22 ----------------------------------------------
    var total = { beUnadj: 0, beUnc: 0, beAdj: 0, bau: 0, be: 0, delta: 0, aeUnadj: 0, ae: 0, leEmbodied: 0, leMarket: 0, le: 0, net: 0, er: 0 };
    var computed = [];
    for (j = 0; j < years.length; j++) {
        var yr = years[j];
        var ylog = makeLog();
        var row = vintageRows[yr.year];
        if (!row) {
            log.error('The Downward Adjustment Factor of vintage ' + yr.year + ' is missing: add one vintage row per calendar year of the monitoring period.');
            allValid = false;
            continue;
        }
        // 7.4.6.1 and ICS 25: the DAF of GS4GG Tool 05 for the host country and the calendar year
        var resolvedDaf = tool05VintageDaf(doc.host_country, yr.year, row.daf, false, ylog);
        var daf = resolvedDaf.daf;
        row.daf_tool05 = resolvedDaf.tableDaf;
        row.daf_applied = isNum(daf) ? roundTo(daf, 6) : undefined;
        row.daf_basis = resolvedDaf.basis;
        var heActivity = rechHawthorne(doc, yr.year, ylog);        // Section 10.1.2, ICS 26
        var beUnadj = 0;
        var beUnc = 0;
        var aeUnadj = 0;
        var ae = 0;
        var leEmbodied = 0;
        var net = 0;            // sum over pairs of (BE - AE) x HE_ind
        for (i = 0; i < pairs.length; i++) {
            var pr = pairResults[i].years[yr.year];
            if (!pr) { continue; }
            var he = isNum(pr.he) ? pr.he : heActivity;
            beUnadj += pr.beUnadj;
            beUnc += pr.beUnc;
            aeUnadj += pr.aeUnadj;
            ae += pr.ae;
            leEmbodied += pr.leEmbodied;
            if (pr.row) { pr.row.he_ind = roundTo(he, 6); }
            if (isNum(daf)) {
                var bePair = Math.min(pr.beUnc * (1 - daf), pr.beUnc);       // Eq. 9 to Eq. 11 for the pair
                if (pr.row) { pr.row.be_t = roundTo(bePair, 6); }
                pairResults[i].be = (pairResults[i].be || 0) + bePair;
                net += (bePair - pr.ae) * he;
            }
        }
        var beAdj = isNum(daf) ? beUnc * (1 - daf) : undefined;            // Eq. 9
        var bau = beUnc;                                                   // Eq. 10
        var be = isNum(beAdj) ? Math.min(beAdj, bau) : undefined;          // Eq. 11
        var delta = isNum(be) ? bau - be : undefined;                      // Eq. 12
        var leMarket = isNum(be) ? rechMarketLeakage(doc, be - ae, ylog, yr.year, years.length === 1) : undefined;   // Eq. 20 / Eq. 21
        var le = isNum(leMarket) ? leEmbodied + leMarket : undefined;      // Eq. 17
        var er = isNum(le) ? net - le : undefined;                         // Eq. 22
        mergeLog(log, ylog, years.length > 1 ? yr.year + ': ' : '');

        row.period_days = dayNumber(yr.end) - dayNumber(yr.start) + 1;
        row.be_unadj_t = roundTo(beUnadj, 4);
        row.be_unc_t = roundTo(beUnc, 4);
        row.be_adj_t = roundTo(beAdj, 4);
        row.bau_t = roundTo(bau, 4);
        row.be_t = roundTo(be, 4);
        row.delta_t = roundTo(delta, 4);
        row.ae_unadj_t = roundTo(aeUnadj, 4);
        row.ae_t = roundTo(ae, 4);
        row.he_ind = roundTo(isNum(be) && Math.abs(be - ae) > 1e-12 ? net / (be - ae) : heActivity, 6);
        row.le_embodied_t = roundTo(leEmbodied, 4);
        row.le_market_t = roundTo(leMarket, 4);
        row.le_t = roundTo(le, 4);
        row.er_t = roundTo(er, 4);
        computed.push({ row: row, er: er });

        total.beUnadj += beUnadj;
        total.beUnc += beUnc;
        total.aeUnadj += aeUnadj;
        total.ae += ae;
        total.leEmbodied += leEmbodied;
        if (isNum(er)) {
            total.beAdj += beAdj;
            total.bau += bau;
            total.be += be;
            total.delta += delta;
            total.leMarket += leMarket;
            total.le += le;
            total.net += net;
            total.er += er;
        } else {
            allValid = false;
        }
    }
    for (i = 0; i < pairs.length; i++) {
        pairs[i].be_t = roundTo(pairResults[i].be, 6);
    }
    if (years.length === 0) { allValid = false; }
    if (log.errors.length > 0) { allValid = false; }

    // Credits are issued per vintage in whole tCO2e, rounded down; nothing is issued while errors remain.
    var issuable = 0;
    for (i = 0; i < computed.length; i++) {
        var q = allValid && isNum(computed[i].er) ? Math.max(0, Math.floor(computed[i].er + 1e-9)) : 0;
        computed[i].row.er_issuable = q;
        issuable += q;
    }

    var complete = computed.length === years.length && years.length > 0;
    doc.be_unadj_y = roundTo(total.beUnadj, 4);
    doc.be_unc_y = roundTo(total.beUnc, 4);
    doc.be_adj_y = complete ? roundTo(total.beAdj, 4) : undefined;
    doc.bau_y = complete ? roundTo(total.bau, 4) : undefined;
    doc.be_y = complete ? roundTo(total.be, 4) : undefined;
    doc.delta_y = complete ? roundTo(total.delta, 4) : undefined;
    doc.ae_unadj_y = roundTo(total.aeUnadj, 4);
    doc.ae_y = roundTo(total.ae, 4);
    doc.le_embodied_y = roundTo(total.leEmbodied, 4);
    doc.le_market_y = complete ? roundTo(total.leMarket, 4) : undefined;
    doc.le_y = complete ? roundTo(total.le, 4) : undefined;
    doc.he_ind = complete && Math.abs(total.be - total.ae) > 1e-12 ? roundTo(total.net / (total.be - total.ae), 6) : undefined;
    doc.er_y = complete ? roundTo(total.er, 4) : undefined;
    doc.er_y_issuable = issuable;
    doc.calculation_valid = allValid ? 'Yes' : 'No';
    writeLog(doc, log);
    doc.vvb_special_approvals = uniqueMessages(log.approvals);
    doc.methodology_version = 'GS4GG RECH V5.0 (PAA M400-08) - calculator ' + ENGINE_VERSION;
    return doc;
}

// =============================================================================
// RECH V5.0 - design stage (PDD / VPA-DD): deterministic applicability and
// additionality checks, baseline determination and ex-ante estimation.
//
// Requirements that need professional judgement (e.g. evidence of regulatory
// surplus, indoor air pollution, double counting) are captured as declarations
// with evidence in the schema and assessed by the VVB; this calculator only
// evaluates the rules that are numerical or logical in the methodology.
// =============================================================================

/** ICS 7: minimum sample size of the Baseline Scenario Survey. */
function rechBaselineSurveyMinimumSample(population) {
    if (!isNum(population) || population <= 0) {
        return undefined;
    }
    if (population < 500) { return Math.min(50, population); }
    if (population <= 1000) { return Math.ceil(0.10 * population); }
    return 100;
}

/** Section 6: additionality determination. Writes results to doc.additionality. */
function rechAdditionality(doc, ctx, log) {
    var add = doc.additionality;
    if (!add) {
        log.error('The additionality section is required (Section 6).');
        return false;
    }
    var scale = ctx.scale;
    var submission = dayNumber(doc.design_certification_submission_date);
    var ok = true;

    // 6.3 Regulatory surplus (mandatory for all activities)
    if (!isYes(add.regulatory_surplus_demonstrated)) {
        log.error('Additionality: regulatory surplus is not demonstrated (Section 6.3).');
        ok = false;
    }
    // 6.3.5 Host country eligibility (Article 6 negative list)
    if (!isYes(add.not_on_host_country_negative_list)) {
        log.error('Additionality: it is not confirmed that the activity type is absent from any host-country negative list (Section 6.3.5).');
        ok = false;
    }

    // 6.4 Lock-in risk
    var lockIn = String(add.lock_in_basis || '');
    var lockOk = true;
    if (enumIs(lockIn, 'Full exemption')) {
        for (var i = 0; i < ctx.technologies.length; i++) {
            if (!enumIs(ctx.technologies[i].type, 'Solar')) {
                lockOk = false;
                log.error('Lock-in risk: the full exemption applies to solar technologies only (Section 6.4.3.1).');
                break;
            }
        }
    } else if (enumIs(lockIn, 'Conditional exemption - decentralized')) {
        for (var j = 0; j < ctx.technologies.length; j++) {
            var life = ctx.technologies[j].lifetime;
            if (!isNum(life) || life > 10) {
                lockOk = false;
                log.error('Lock-in risk: the conditional exemption requires verifiable evidence of a technical lifetime of 10 years or less (Section 6.4.3.2).');
                break;
            }
        }
        if (lockOk && isNum(submission) && submission > dayNumber(RECH.LOCK_IN_SUNSET)) {
            lockOk = false;
            log.error('Lock-in risk: the 10-year exemption is limited to activities submitted for design certification on or before 31/12/2030 (Section 6.4.2.b).');
        }
        if (lockOk && !isYes(add.lock_in_aligned_with_host_strategy)) {
            lockOk = false;
            log.error('Lock-in risk: alignment with the host country sustainable energy strategies shall be confirmed (Section 6.4.2.a).');
        }
    } else if (enumIs(lockIn, 'Conditional exemption - grandfathered')) {
        if (!isYes(add.lock_in_fossil_transitional_fuel) || !isYes(add.lock_in_fossil_existing_infrastructure)) {
            lockOk = false;
            log.error('Lock-in risk: the fossil fuel exemption requires BOTH conditions of Section 6.4.3.3 (transitional fuel in the LT-LEDS/NDC and reliance on existing infrastructure only).');
        }
    } else if (enumIs(lockIn, 'Full lock-in risk assessment')) {
        if (!isYes(add.lock_in_assessment_passed)) {
            lockOk = false;
            log.error('Lock-in risk: the full lock-in risk assessment has not been passed (Section 6.4.4).');
        }
    } else {
        lockOk = false;
        log.error('Lock-in risk: the basis of the lock-in risk analysis is required (Section 6.4).');
    }
    add.check_lock_in_risk = lockOk ? 'Pass' : 'Fail';
    if (!lockOk) { ok = false; }

    // 6.7 Common practice: GS4GG Tool 06 with the parameters RECH prescribes - stock-based approach,
    // count-based indicator, data not older than five years (6.7.2), uniform threshold of 25% (6.7.3)
    var cp = add.common_practice;
    var cpOk = false;
    if (!cp || typeof cp !== 'object') {
        log.error('Common practice: the analysis by GS4GG Tool 06 is required for all activities, including those on the Positive List (Section 6.7.1).');
    } else {
        cpOk = tool06Evaluate(cp, {
            fMax: RECH.COMMON_PRACTICE_THRESHOLD,
            maxDataAge: RECH.COMMON_PRACTICE_MAX_DATA_AGE,
            approach: 'STOCK',
            countBased: true,
            stepwiseOnly: true,
            assessmentDate: doc.design_certification_submission_date,
            reference: 'RECH Section 6.7'
        }, log);
        cp.tool_version = TOOL06.VERSION + ' - calculator ' + ENGINE_VERSION;
    }
    add.check_common_practice = cpOk ? 'Pass' : 'Fail';
    if (!cpOk) { ok = false; }

    // 6.2 Approach: positive list (Annex 4) or activity-specific assessment
    var positive = enumIs(add.additionality_approach, 'Positive list');
    if (positive) {
        var plOk = true;
        if (enumIs(add.positive_list_location, 'Other') || !add.positive_list_location) {
            plOk = false;
            log.error('Positive list: the activity is not located in an LDC/SIDS, or in rural areas or Special Underdeveloped Zones of an LMIC (Annex 4, criterion 1).');
        }
        if (scale === 'LARGE') {
            plOk = false;
            log.error('Positive list: large-scale activities are ineligible (Annex 4, criterion 2).');
        }
        if (!isYes(add.no_government_subsidy_programme)) {
            plOk = false;
            log.error('Positive list: absence of an active, comprehensively funded government clean cooking subsidy programme is not demonstrated (Annex 4, criterion 3).');
        }
        if (isNum(submission) && submission > dayNumber(RECH.POSITIVE_LIST_VALID_UNTIL)) {
            plOk = false;
            log.error('Positive list: the list is valid for five years from the publication of Version 5.0 (until 05/05/2031) (Annex 4, A4.7).');
        }
        add.check_positive_list = plOk ? 'Pass' : 'Fail';
        if (!plOk) { ok = false; }
    } else if (enumIs(add.additionality_approach, 'Activity-specific')) {
        add.check_positive_list = 'Not applicable';
        var fin = String(add.financial_analysis_type || '');
        var investment = enumIs(fin, 'Investment') || enumIs(fin, 'Combined');
        var barrier = enumIs(fin, 'Barrier') || enumIs(fin, 'Combined');
        if (!investment && !barrier) {
            log.error('Activity-specific assessment: an investment analysis and/or a barrier analysis is required (Section 6.2.3).');
            ok = false;
        }
        if (scale === 'LARGE' && !investment) {
            // 6.5.2.1 and 6.5.2.3: large scale -> investment analysis (barrier analysis only in combination).
            log.error('Large-scale activities shall use the investment analysis; a barrier analysis may only be used in combination with it (Section 6.5.2).');
            ok = false;
        }
        if (investment && !isYes(add.investment_analysis_passed)) {
            log.error('Investment analysis: it is not demonstrated that the activity is financially unviable without, and viable with, carbon revenues (Section 6.5.3).');
            ok = false;
        }
        if (barrier && !isYes(add.barrier_analysis_passed)) {
            log.error('Barrier analysis: at least one barrier shall be substantiated with verifiable evidence (Section 6.6.1).');
            ok = false;
        }
    } else {
        log.error('Additionality approach (positive list or activity-specific assessment) is required (Section 6.2).');
        ok = false;
    }
    add.additionality_demonstrated = ok ? 'Yes' : 'No';
    return ok;
}

/**
 * Main entry point for the design document (PDD / VPA-DD).
 * Mutates and returns the credential subject.
 */
function rechCalculateDesign(doc) {
    return calculateWithSections(doc, rechCalculateDesignFlat);
}

function rechCalculateDesignFlat(doc) {
    var log = makeLog();
    var pairs = arr(doc.scenario_pairs);
    var annual = arr(doc.annual_parameters);
    var i;
    var j;

    var ctx = {
        scale: scaleCode(doc.activity_scale),
        ssaOrLdc: isYes(doc.host_country_ssa_or_ldc),
        technologies: []
    };
    if (!ctx.scale) {
        log.error('Activity scale (micro, small or large) is required.');
    }
    if (pairs.length === 0) {
        log.error('At least one baseline/activity scenario pair is required.');
    }

    // --- Crediting period (Table 1) ---------------------------------------------------------
    var cpStart = dayNumber(doc.crediting_period_start);
    var cpEnd = dayNumber(doc.crediting_period_end);
    if (isNum(cpStart) && isNum(cpEnd)) {
        var years = (cpEnd - cpStart + 1) / 365.25;
        if (years > 5.01) {
            log.error('The crediting period shall not exceed five years (renewable twice) (Table 1).');
        }
        if (cpEnd < cpStart) {
            log.error('The crediting period end date precedes its start date.');
        }
    }

    // --- Scenario pairs: applicability and baseline determination ---------------------------------
    var prepared = [];
    var applicable = true;
    for (i = 0; i < pairs.length; i++) {
        var pair = pairs[i];
        var plog = makeLog();
        var baseline = pair.baseline || {};
        var activity = pair.activity || {};
        var type = interventionCode(activity.intervention_type);
        var option = baselineOptionCode(baseline.baseline_option);

        // Section 7.3.6.1: intervention type vs. baseline approach
        if (!type) {
            plog.error('Intervention type (A, B or C) is required.');
        } else if (type === 'B' && !(option === 'B' || option === 'C')) {
            plog.error('Intervention Type B uses a default (Option B) or MSL (Option C) baseline.');
        } else if ((type === 'A' || type === 'C') && !(option === 'A' || option === 'AIF')) {
            plog.error('Intervention Types A and C use a Baseline KPT (Option A).');
        }
        if (type === 'B' && ctx.scale === 'LARGE') {
            plog.error('Intervention Type B is limited to micro- and small-scale activities.');
        }
        // Table 3 note: fossil fuel cookstoves only for activities submitted before 07/10/2021.
        if (enumIs(activity.technology_type, 'Improved fossil fuel')) {
            plog.warn('Improved fossil fuel cookstoves are only eligible for activities submitted for design certification before 07/10/2021 (Table 3 note).');
        }
        // Tool 07 applicability (Tool 07 Section 2.2.3)
        if (dsmartApplicationCode(pair.dsmart_application) === 'FULL' && !((type === 'A' || type === 'C') && option === 'A')) {
            plog.error('Tool 07 full application is only applicable to Intervention Types A and C with Baseline Option A.');
        }
        // ICS 7: Baseline Scenario Survey sample size
        var population = num(baseline.target_population);
        var surveyN = num(baseline.baseline_survey_sample_size);
        var required = rechBaselineSurveyMinimumSample(population);
        if (isNum(required)) {
            baseline.baseline_survey_minimum_sample = required;
            if (isNum(surveyN) && surveyN < required) {
                plog.error('Baseline Scenario Survey sample (' + surveyN + ') is below the minimum of ' + required + ' for a target population of ' + population + ' (ICS 7).');
            }
        }

        var checks = rechTechnologyChecks(activity, ctx, plog);
        // exAnte: the activity fuel consumption of a design document is an expectation, not a sample
        var sctx = { scale: ctx.scale, ssaOrLdc: ctx.ssaOrLdc, exAnte: true, activityFossil: rechActivityFossilFuels(activity), metric: precisionMetricCode(pair.precision_metric),
            spaceHeater: rechIsSpaceHeater(activity), daysOfUse: rechDaysOfUse(pair, plog) };
        var b = rechBaseline(baseline, sctx, plog);
        var a = rechActivity(activity, b, sctx, plog);

        // Section 3.2.6 / ICS 6: technical life shorter than the crediting period needs replacement measures.
        var life = num(activity.technical_lifetime_years);
        if (isNum(life) && life < 5 && !isYes(activity.replacement_measures_documented)) {
            plog.warn('Technical life (' + life + ' years) is shorter than the crediting period: no emission reductions may be claimed after the end of technical life unless replacement or retrofit measures are documented and verified (Section 3.2.6.1).');
        }
        ctx.technologies.push({ type: activity.technology_type, lifetime: life });

        if (plog.errors.length > 0 || !checks.efficiency || !checks.output) {
            applicable = false;
        }
        prepared.push({ pair: pair, baseline: b, activity: a, valid: b.valid && a.valid && plog.errors.length === 0 });
        mergeLog(log, plog, '[' + (pair.pair_name || 'pair ' + (i + 1)) + '] ');
    }

    // --- Declared applicability conditions (Section 3.2) ---------------------------------------------
    var app = doc.applicability;
    if (!app) {
        log.error('The applicability section is required (Section 3.2).');
        app = {};
        applicable = false;
    }
    var declarations = [
        ['technology_tested_to_standard', 'Technology performance is tested to ISO 19867-1, an equivalent national standard or the WBT protocol (Section 3.2.1.1).'],
        ['no_individual_participants', 'Individual households and institutions do not act as activity participants (Section 3.2.3.1).'],
        ['double_counting_measures_in_place', 'Measures for the avoidance of double counting are in place (Section 3.2.7.1; ICS 2, ICS 3, ICS 18).'],
        ['iap_not_worsened', 'Indoor air pollution (PM2.5 and CO) is not worsened compared to the baseline (Section 3.2.8; ICS 4).'],
        ['gs4gg_requirements_met', 'GS4GG Principles & Requirements, Safeguarding Principles and Community Services Activity Requirements are adhered to (Section 3.2.9.1).'],
        ['regulatory_compliance', 'The activity does not undermine or conflict with national, sub-national or local regulations (Section 3.2.9.2; ICS 5).'],
        ['monitoring_data_access_established', 'Access to all required monitoring data and supporting documentation is established (Section 3.2.9.4).']
    ];
    for (i = 0; i < declarations.length; i++) {
        if (!isYes(app[declarations[i][0]])) {
            log.error('Applicability not confirmed: ' + declarations[i][1]);
            applicable = false;
        }
    }
    // Section 3.2.7.2 and 3.2.7.3: overlaps need documented measures.
    if (isYes(app.overlap_with_safe_water_supply) && !isYes(app.safe_water_overlap_measures)) {
        log.error('Overlap with a safe water supply intervention: measures preventing double counting of fuel savings are required (Section 3.2.7.2).');
        applicable = false;
    }
    if (isYes(app.overlap_with_jurisdictional_redd) && !isYes(app.redd_overlap_resolved)) {
        log.error('Overlap with a jurisdictional REDD+ programme that accounts for subsistence fuelwood: an accounting exclusion or attribution agreement is required (Section 3.2.7.3).');
        applicable = false;
    }
    app.applicability_conditions_met = applicable ? 'Yes' : 'No';

    // --- Additionality (Section 6) --------------------------------------------------------------------
    var additional = rechAdditionality(doc, ctx, log);

    // --- Renewal of the crediting period (Sections 6.8 and 17) ---------------------------------------------
    var cpNumber = num(doc.crediting_period_number, 1);
    if (cpNumber > 3) {
        log.error('The crediting period is renewable twice only (maximum three crediting periods, Table 1).');
    }
    if (cpNumber > 1) {
        if (!isYes(doc.renewal_baseline_reassessed)) {
            log.error('Renewal: the baseline scenario and baseline fuel consumption shall be reassessed (Sections 17.2 and 17.3).');
        }
        if (!isYes(doc.renewal_fnrb_updated)) {
            log.error('Renewal: fNRB shall be updated with the latest approved standardized tool (Section 17.3.6).');
        }
        if (!isYes(doc.renewal_regulatory_analysis_updated)) {
            log.error('Renewal: the regulatory surplus analysis shall be updated (Section 17.4.1).');
        }
        if (!isYes(doc.renewal_ongoing_financial_need)) {
            log.error('Renewal: ongoing financial need shall be demonstrated unless the positive list exemption applies (Section 6.8).');
        }
    }

    // --- Ex-ante estimation by vintage year --------------------------------------------------------------
    // Results are written back onto the annual parameter rows entered by the developer
    // (one row per vintage year), so no new sub-documents are created by the script.
    var dafByYear = {};
    var rowByYear = {};
    for (i = 0; i < annual.length; i++) {
        var y = num(annual[i].year);
        if (!isNum(y)) {
            log.error('Annual parameters: the vintage year is required.');
            continue;
        }
        if (rowByYear[y]) {
            log.error('Annual parameters: vintage year ' + y + ' is entered more than once.');
            continue;
        }
        // 7.4.6.1 and ICS 25: the DAF of GS4GG Tool 05 for the host country and the calendar year
        var dafLog = makeLog();
        var resolved = tool05VintageDaf(doc.host_country, y, annual[i].daf, true, dafLog);
        mergeLog(log, dafLog, annual.length > 1 ? y + ': ' : '');
        annual[i].daf_tool05 = resolved.tableDaf;
        annual[i].daf_applied = isNum(resolved.daf) ? roundTo(resolved.daf, 6) : undefined;
        annual[i].daf_basis = resolved.basis;
        dafByYear[y] = resolved.daf;
        rowByYear[y] = annual[i];
    }
    var byYear = {};
    var yearList = [];
    for (i = 0; i < prepared.length; i++) {
        var pr = prepared[i];
        var forecast = arr(pr.pair.forecast);
        if (forecast.length === 0) {
            log.error('[' + (pr.pair.pair_name || 'pair ' + (i + 1)) + '] An ex-ante forecast by year is required.');
        }
        for (j = 0; j < forecast.length; j++) {
            var row = forecast[j];
            var yr = num(row.year);
            var days = num(row.technology_days);
            var usage = num(row.usage_rate);
            var units = num(row.units_disseminated, 0);
            var flog = makeLog();
            if (!isNum(yr) || !isNum(days) || days < 0 || !isNum(usage) || usage < 0 || usage > 1) {
                log.error('[' + (pr.pair.pair_name || 'pair ' + (i + 1)) + '] Forecast row ' + (j + 1) +
                    ': year, technology-days and usage rate (fraction between 0 and 1) are required.');
                continue;
            }
            // ICS 22; no cap applies to the digital usage rate of Tool 07 (continuous monitoring)
            var capU = dsmartApplicationCode(pr.pair.dsmart_application) === 'FULL' ? 1 : usageLevelCap(pr.pair.usage_monitoring_level);
            if (usage > capU) {
                flog.note('Forecast usage rate ' + usage + ' capped at ' + capU + ' by the planned usage monitoring level (ICS 22).');
                usage = capU;
            }
            if (!byYear[yr]) {
                byYear[yr] = { year: yr, beUnadj: 0, beUnc: 0, aeUnadj: 0, ae: 0, leEmbodied: 0, net: 0, valid: true };
                yearList.push(yr);
            }
            var acc = byYear[yr];
            var exposure = days * usage;
            var beUnadj = pr.valid ? exposure * pr.baseline.intensityUnadj : 0;     // Eq. 1
            var beUnc = pr.valid ? exposure * pr.baseline.intensityUnc : 0;         // Eq. 8
            var aeUnadj = pr.valid ? exposure * pr.activity.intensityUnadj : 0;     // Eq. 13
            var ae = pr.valid ? exposure * pr.activity.intensity : 0;               // Eq. 16
            var le = rechEmbodiedLeakage(pr.pair.activity || {}, {
                units_disseminated: units,
                units_prior_amortizing: row.units_prior_amortizing
            }, flog);
            if (!pr.valid || !isNum(le)) { acc.valid = false; }
            row.be_unc_t = roundTo(beUnc, 4);
            row.ae_t = roundTo(ae, 4);
            row.le_embodied_t = roundTo(le, 4);
            acc.beUnadj += beUnadj;
            acc.beUnc += beUnc;
            acc.aeUnadj += aeUnadj;
            acc.ae += ae;
            acc.leEmbodied += isNum(le) ? le : 0;
            // Hawthorne index per pair: Tool 07 full application is exempt (Tool 07 Section 9.1.3).
            acc.pairs = acc.pairs || [];
            acc.pairs.push({ beUnc: beUnc, ae: ae, dsmartFull: dsmartApplicationCode(pr.pair.dsmart_application) === 'FULL' });
            mergeLog(log, flog, '[' + (pr.pair.pair_name || 'pair ' + (i + 1)) + ', ' + yr + '] ');
        }
    }
    yearList.sort(function (p, q) { return p - q; });
    var results = [];
    var totalEr = 0;
    var estimateValid = true;
    for (i = 0; i < yearList.length; i++) {
        var acc2 = byYear[yearList[i]];
        var daf = dafByYear[acc2.year];
        if (!isNum(daf)) {
            log.error('No Downward Adjustment Factor is provided for vintage ' + acc2.year + ' (GS4GG Tool 05, ICS 25).');
            estimateValid = false;
            continue;
        }
        var ylog = makeLog();
        var heActivity = rechHawthorne(doc, acc2.year, ylog);
        var beAdj = acc2.beUnc * (1 - daf);                                   // Eq. 9
        var bau = acc2.beUnc;                                                 // Eq. 10
        var be = Math.min(beAdj, bau);                                        // Eq. 11
        var net = 0;
        for (j = 0; j < acc2.pairs.length; j++) {
            var pp = acc2.pairs[j];
            net += (pp.beUnc * (1 - daf) - pp.ae) * (pp.dsmartFull ? 1 : heActivity);
        }
        var leMarket = rechMarketLeakage(doc, be - acc2.ae, ylog, acc2.year, yearList.length === 1);   // Eq. 20 / Eq. 21
        var leTotal = acc2.leEmbodied + leMarket;                             // Eq. 17
        var er = net - leTotal;                                               // Eq. 22
        mergeLog(log, ylog, '');      // duplicates across years are removed by writeLog
        if (!acc2.valid) { estimateValid = false; }
        totalEr += er;
        var out = rowByYear[acc2.year];
        out.be_unadj_t = roundTo(acc2.beUnadj, 4);
        out.be_unc_t = roundTo(acc2.beUnc, 4);
        out.be_adj_t = roundTo(beAdj, 4);
        out.bau_t = roundTo(bau, 4);
        out.be_t = roundTo(be, 4);
        out.delta_t = roundTo(bau - be, 4);                                  // Eq. 12
        out.ae_unadj_t = roundTo(acc2.aeUnadj, 4);
        out.ae_t = roundTo(acc2.ae, 4);
        out.he_ind = roundTo(Math.abs(be - acc2.ae) > 1e-12 ? net / (be - acc2.ae) : heActivity, 6);
        out.le_embodied_t = roundTo(acc2.leEmbodied, 4);
        out.le_market_t = roundTo(leMarket, 4);
        out.le_t = roundTo(leTotal, 4);
        out.er_t = roundTo(er, 4);
        results.push(out);
    }
    doc.document_title = (doc.activity_title || 'Design document') + ' - design document' + (doc.pdd_version ? ' ' + doc.pdd_version : '');
    doc.ex_ante_total_er_t = roundTo(totalEr, 4);
    doc.ex_ante_average_annual_er_t = results.length > 0 ? roundTo(totalEr / results.length, 4) : undefined;

    // Table 1: micro scale is limited to 10,000 tCO2e per year.
    if (ctx.scale === 'MICRO') {
        for (i = 0; i < results.length; i++) {
            if (results[i].er_t > 10000) {
                log.error('Ex-ante emission reductions of ' + results[i].er_t + ' tCO2e in ' + results[i].year + ' exceed the micro-scale limit of 10,000 tCO2e per year (Table 1).');
            }
        }
    }

    var valid = log.errors.length === 0 && estimateValid;
    doc.design_assessment_passed = applicable && additional && valid ? 'Yes' : 'No';
    doc.calculation_valid = valid ? 'Yes' : 'No';
    writeLog(doc, log);
    doc.vvb_special_approvals = uniqueMessages(log.approvals);
    doc.methodology_version = 'GS4GG RECH V5.0 (PAA M400-08) - calculator ' + ENGINE_VERSION;
    return doc;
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
    var subject = documents[0].document.credentialSubject[0];
    delete subject['@context'];
    delete subject.type;
    delete subject.id;
    // Registered design document of the report: the document the report was added to ("ref"),
    // or, for a revision, whose "ref" is the rejected report, the design document of that report
    // (the block's sources are the proponent's reports). Set here, never taken from the form.
    var designId = subject.ref;
    var previous = typeof sources !== 'undefined' && sources ? sources : [];
    for (var i = 0; i < previous.length; i++) {
        var replaced = previous[i] && previous[i].document && previous[i].document.credentialSubject[0];
        if (replaced && subject.ref && replaced.id === subject.ref) {
            designId = replaced.report_information && replaced.report_information.design_document_id;
            break;
        }
    }
    if (subject.report_information && typeof subject.report_information === 'object') {
        delete subject.report_information.design_document_id;
        if (designId) { subject.report_information.design_document_id = designId; }
    }
    done(pruneDocument(rechCalculateMonitoring(subject)));
})();
