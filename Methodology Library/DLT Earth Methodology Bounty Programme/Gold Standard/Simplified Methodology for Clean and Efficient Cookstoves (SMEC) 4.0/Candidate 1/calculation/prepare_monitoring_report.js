/**
 * SMEC v4.0 automatic monitoring report.
 * Starts from usage-survey rows received through the external API and writes one
 * schema-conformant report for each registry-approved ER the rows belong to.
 * A period that already has a report which is not rejected is skipped.
 * Sections that need the developer's own statement (B, F, G, H, I, K and the
 * confirmations in L) are left empty, so nothing is confirmed on their behalf.
 */
function deepCopy(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
function subjectOf(item) {
    var doc = item && item.document ? item.document : item;
    var cs = doc && doc.credentialSubject;
    if (Array.isArray(cs)) cs = cs[0];
    return cs || {};
}
function statusOf(item) { return (item && item.option && item.option.status) || ''; }
function day(value) { return String(value || '').slice(0, 10); }
function ofType(type) {
    return (sources || []).filter(function (item) { return item && item.type === type; });
}
function inPeriod(row, period) {
    var date = day(row.survey_date);
    return !date || (date >= day(period.from) && date <= day(period.to));
}
function samePeriod(a, b) {
    return day((a || {}).from) === day((b || {}).from) && day((a || {}).to) === day((b || {}).to);
}
function surveyRow(cs) {
    var row = deepCopy(cs);
    delete row.id;
    delete row.ref;
    delete row.policyId;
    delete row.guardianVersion;
    return row;
}

function deductionChain(results) {
    var chain = {};
    ['be_unadj_y', 'be_unc_y', 'be_adj_y', 'bau_y', 'be_y', 'ae_y', 'le_embodied_y', 'le_market_y', 'le_y', 'he_ind', 'er_y', 'pb_stat', 'pb_adj', 'pa_adj_y'].forEach(function (key) {
        if (results[key] !== undefined && results[key] !== null) chain[key] = results[key];
    });
    return chain;
}

// The approved ER of the same project with the latest period that ends before this one starts.
function previousOf(er, approved) {
    var start = day((er.monitoring_period || {}).from);
    return approved.filter(function (item) {
        return item.gs_project_id === er.gs_project_id && item.emission_reduction && day((item.monitoring_period || {}).to) < start;
    }).sort(function (a, b) { return day(a.monitoring_period.to) < day(b.monitoring_period.to) ? 1 : -1; })[0] || null;
}
function perPair(er, describe) {
    return (er.scenario_pairs || []).map(function (pair) { return pair.pair_id + ': ' + describe(pair); }).join('; ');
}
function perRow(rows, describe) {
    return rows.map(function (row) { return row.age_cohort + ': ' + describe(row); }).join('; ');
}
// SMEC 17 to 23 as recorded in an approved ER. Values the ER does not hold are left out.
function monitored(er) {
    var results = er.emission_reduction;
    var rows = er.usage_survey_rows || [];
    var usage = rows.length ? perRow(rows, function (row) { return row.usage_rate_cohort; }) : perPair(er, function (pair) { return pair.usage_rate_survey; });
    var size = perRow(rows.filter(function (row) { return row.hn_p_y != null; }), function (row) { return row.hn_p_y; });
    var actual = (er.baseline_consistency_check || {}).actual_hn;
    var list = [
        ['SMEC 17', 'N_p,y', 'Operational activity stoves', 'Stoves', 'Eq. 1, 4, 11', perPair(er, function (pair) { return pair.n_p_y; })],
        ['SMEC 18', 'U_p,y', 'Usage rate from the survey, before the usage cap', 'Fraction', 'Eq. 1, 4, 11', usage],
        ['SMEC 19', 'HN_p,y', 'Household size in the activity', 'Persons per household', 'Section 7.3.2', size || (actual == null ? '' : actual)],
        ['SMEC 20', 'P_a,adj,y', 'Activity fuel consumption after adjustments', 'Tonnes per household per year', 'Eq. 9, 10, 11', results.pa_adj_y],
        ['SMEC 21', 'LE_Market,y', 'Market leakage', 'tCO2e', 'Eq. 15', results.le_market_y],
        ['SMEC 22', 'DAF_NetZero,y', 'Downward adjustment factor', 'Fraction', 'Eq. 5', results.daf],
        ['SMEC 23', 'HE_ind/def', 'Hawthorne effect adjustment', 'Fraction', 'Eq. 16 to 18', results.he_ind]
    ];
    return list.filter(function (item) { return item[5] !== '' && item[5] != null; });
}
function monitoredRows(er) {
    return monitored(er).map(function (item) {
        return { parameter_id: item[0], parameter_name: item[1], description: item[2], unit: item[3], equations: item[4], value: String(item[5]), source: 'Registry-approved emission-reduction document for this period' };
    });
}
function comparisonRows(er, previous) {
    var before = {};
    if (previous) monitored(previous).forEach(function (item) { before[item[1]] = String(item[5]); });
    return monitored(er).map(function (item) {
        return { parameter_name: item[0] + ' ' + item[1], this_period: String(item[5]), previous_period: previous ? before[item[1]] || 'Not recorded' : 'First monitoring period' };
    });
}
function days(period) {
    return Math.round((Date.parse(day(period.to)) - Date.parse(day(period.from))) / 86400000) + 1;
}
// Leaves out empty values, so the report holds no blank fields.
function filled(object) {
    var out = {};
    Object.keys(object).forEach(function (key) { if (object[key] !== undefined && object[key] !== null && object[key] !== '') out[key] = object[key]; });
    return out;
}
function explanations(er, pdd) {
    var r = er.emission_reduction;
    var annual = ((pdd.section_b || {}).b7 || {}).b7_ex_ante_er;
    var length = days(er.monitoring_period);
    var whole = length === 365 || length === 366;
    var out = {
        e1_text: 'BE_y = min(BE_adj,y, BAU_y) = ' + r.be_y + ' tCO2e (SMEC Eq. 1 to 7).',
        e2_text: 'AE_y = ' + r.ae_y + ' tCO2e (SMEC Eq. 9 to 11).',
        e3_text: 'LE_y = LE_embodied,y + LE_market,y = ' + r.le_embodied_y + ' + ' + r.le_market_y + ' = ' + r.le_y + ' tCO2e (SMEC Eq. 12 to 15).',
        e4_text: 'ER_y = ((BE_y - AE_y) x HE_ind) - LE_y = ' + r.er_y + ' tCO2e (SMEC Eq. 16).'
    };
    if (annual != null) {
        out.e5_estimated = whole ? Number(annual) : Number(annual) * length / 365;
        out.e51_explanation = whole ? 'Annual ex ante estimate in PDD B.7.4, for a period of one year.' : 'Annual ex ante estimate in PDD B.7.4 (' + annual + ' tCO2e) x ' + length + ' days / 365.';
    }
    return out;
}

function calc() {
    var received = (Array.isArray(documents) ? documents : [documents]).map(subjectOf);
    var projects = [];
    received.forEach(function (row) {
        if (!row.gs_project_id) throw new Error('Usage survey row is missing gs_project_id');
        if (projects.indexOf(row.gs_project_id) < 0) projects.push(row.gs_project_id);
    });

    var approved = ofType('pp_emission_reductions').filter(function (item) { return statusOf(item) === 'Registry approved'; }).map(subjectOf);
    var pdds = ofType('pp_project_description').map(subjectOf);
    var surveys = ofType('daily_mrv_report').map(subjectOf);
    var reports = ofType('pp_monitoring_report').filter(function (item) { return statusOf(item).indexOf('rejected') < 0; }).map(subjectOf);

    var result = [];
    projects.forEach(function (projectId) {
        var pdd = pdds.filter(function (item) { return item.gsid === projectId; })[0];
        if (!pdd) throw new Error('No registered PDD found for project ' + projectId);
        approved.forEach(function (er) {
            if (er.gs_project_id !== projectId || !er.emission_reduction) return;
            var period = er.monitoring_period || {};
            if (!received.some(function (row) { return row.gs_project_id === projectId && inPeriod(row, period); })) return;
            if (reports.some(function (item) { return item.gs_project_id === projectId && samePeriod(item.monitoring_period, period); })) return;
            var rows = surveys.filter(function (row) { return row.gs_project_id === projectId && inPeriod(row, period); }).map(surveyRow);
            var key = pdd.key_information || {};
            var a = pdd.section_a || {};
            var b = pdd.section_b || {};
            var chapter7 = b.b7 || {};
            var chapter8 = b.b8 || {};
            var previous = previousOf(er, approved);
            var campaigns = rows.map(function (row) { return row.survey_campaign_id; }).filter(function (id, i, all) { return id && all.indexOf(id) === i; });
            var mr = {
                gs_project_id: projectId,
                report_reference: projectId + ' ' + day(period.from) + ' to ' + day(period.to),
                monitoring_period: deepCopy(period),
                key_project_information: filled({
                    project_title: pdd.project_title || projectId,
                    pdd_version: key.pdd_version || 'See PDD',
                    mr_version: '1.0',
                    project_developer: key.project_developer,
                    host_country: key.host_countries,
                    project_scale: key.project_scale,
                    mitigation_activity_type: key.mitigation_activity_type,
                    activity_type: key.activity_type,
                    methodology_applied: key.methodology_applied,
                    product_requirements: deepCopy(key.product_requirements),
                    table1_sd: [{ sdg: '13 Climate Action', impact: 'Emission reductions', amount: String(er.emission_reduction.er_y), unit: 'tCO2e' }]
                }),
                section_a: filled({
                    a1_description: a.a1_project_overview || pdd.project_title || 'See PDD.',
                    a2_location: deepCopy(a.a2_location),
                    a3_methodology: key.methodology_applied,
                    a4_crediting_period: deepCopy((a.a7 || {}).a73_crediting_period)
                }),
                section_c: { c_monitoring_system: chapter8.b83_management_system ? 'As in PDD B.8.3: ' + chapter8.b83_management_system : 'See PDD B.8.3.' },
                section_d: filled({
                    d1_ex_ante_parameters: chapter7.b75_fixed_parameters && chapter7.b75_fixed_parameters.length ? deepCopy(chapter7.b75_fixed_parameters) : null,
                    d2_monitored_parameters: monitoredRows(er),
                    d3_comparison: comparisonRows(er, previous),
                    d4_sampling_plan: 'Usage survey campaigns received for this period: ' + (campaigns.join(', ') || 'none') + '. Planned sampling is in PDD B.8.2.',
                    d5_reversals: 'Not applicable. SMEC section 12.1.3 classifies the activity as "No Control".',
                    d6_pers_issued: 'No'
                }),
                section_e: deductionChain(er.emission_reduction),
                section_e_text: explanations(er, pdd),
                baseline_emissions: deepCopy(er.baseline_emissions),
                emission_reduction: deepCopy(er.emission_reduction),
                er_y: er.emission_reduction.er_y,
                usage_survey_rows: rows
            };
            if ((a.a4 || {}).a43_benefit_sharing) mr.section_j = { j_summary: a.a4.a43_benefit_sharing };
            if (er.project_emissions) mr.project_emissions = deepCopy(er.project_emissions);
            result.push(mr);
        });
    });
    done(result.length ? result : null);
}

calc();
