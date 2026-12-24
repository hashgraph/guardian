/**
 * SMEC v4.0 automatic monitoring report.
 * Starts from usage-survey rows received through the external API and writes one
 * schema-conformant report for each registry-approved ER the rows belong to.
 * A period that already has a report which is not rejected is skipped.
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
            var sectionA = pdd.section_a || {};
            var mr = {
                gs_project_id: projectId,
                report_reference: projectId + ' ' + day(period.from) + ' to ' + day(period.to),
                monitoring_period: deepCopy(period),
                key_project_information: pdd.project_title || '',
                section_a: sectionA.a1_purpose_description || pdd.project_title || 'See PDD.',
                section_b: 'Implementation follows the registered PDD.',
                section_c: 'Annual usage survey and biennial P-KPT.',
                d1_ex_ante_parameters: 'SMEC 1-15 as recorded in the PDD.',
                d2_monitored_parameters: 'SMEC 16-23 as recorded for this period.',
                d3_comparison: 'Monitored values compared with the PDD.',
                d4_sampling_plan: 'KPT and usage-survey sampling as described in the PDD.',
                d5_reversals: 'SMEC 12: No control.',
                d6_pers: 'None reported.',
                section_e: deductionChain(er.emission_reduction),
                section_f: 'Safeguards as in the PDD.',
                section_g: 'Gender as in the PDD.',
                section_h: 'SD contribution as in the PDD.',
                section_i: 'Stakeholder inputs as in the PDD.',
                section_j: 'Benefit sharing as in the PDD.',
                section_k: 'Co-benefits as in the PDD.',
                section_l: 'No double issuance claimed for this period.',
                baseline_emissions: deepCopy(er.baseline_emissions),
                emission_reduction: deepCopy(er.emission_reduction),
                er_y: er.emission_reduction.er_y,
                usage_survey_rows: rows
            };
            if (er.project_emissions) mr.project_emissions = deepCopy(er.project_emissions);
            result.push(mr);
        });
    });
    done(result.length ? result : null);
}

calc();
