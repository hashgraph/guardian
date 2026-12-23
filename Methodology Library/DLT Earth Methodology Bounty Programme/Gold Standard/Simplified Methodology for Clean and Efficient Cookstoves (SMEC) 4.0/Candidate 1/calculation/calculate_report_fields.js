/**
 * SMEC v4.0 monitoring-report projection.
 * Takes every calculated value from the registry-approved ER document of the
 * same project and monitoring period, so the reported ER_y cannot be typed in.
 */
function deepCopy(obj) { return obj == null ? obj : JSON.parse(JSON.stringify(obj)); }
function subjectOf(item) {
    var doc = item && item.document ? item.document : item;
    var cs = doc && doc.credentialSubject;
    if (Array.isArray(cs)) cs = cs[0];
    return cs || {};
}
function statusOf(item) { return (item && item.option && item.option.status) || ''; }
function day(value) { return String(value || '').slice(0, 10); }

function deductionChain(results) {
    var chain = {};
    ['be_unadj_y', 'be_unc_y', 'be_adj_y', 'bau_y', 'be_y', 'ae_y', 'le_embodied_y', 'le_market_y', 'le_y', 'he_ind', 'er_y', 'pb_stat', 'pb_adj', 'pa_adj_y'].forEach(function (key) {
        if (results[key] !== undefined && results[key] !== null) chain[key] = results[key];
    });
    return chain;
}

function calc() {
    var cs = subjectOf(documents[0]);
    var period = cs.monitoring_period || {};
    var er = null;
    for (var i = 0; i < (sources || []).length; i++) {
        var candidate = subjectOf(sources[i]);
        var approvedPeriod = candidate.monitoring_period || {};
        if (statusOf(sources[i]) === 'Registry approved'
            && candidate.gs_project_id === cs.gs_project_id
            && day(approvedPeriod.from) === day(period.from)
            && day(approvedPeriod.to) === day(period.to)) {
            er = candidate;
        }
    }
    if (!er || !er.emission_reduction) {
        throw new Error('No registry-approved emission-reduction document matches this project and monitoring period');
    }

    var report = deepCopy(cs);
    report.monitoring_period = deepCopy(er.monitoring_period);
    report.baseline_emissions = deepCopy(er.baseline_emissions);
    if (er.project_emissions) report.project_emissions = deepCopy(er.project_emissions);
    else delete report.project_emissions;
    report.emission_reduction = deepCopy(er.emission_reduction);
    report.section_e = deductionChain(er.emission_reduction);
    report.er_y = er.emission_reduction.er_y;
    report.report_reference = er.gs_project_id + ' ' + day(er.monitoring_period.from) + ' to ' + day(er.monitoring_period.to);
    if (er.usage_survey_rows && er.usage_survey_rows.length) report.usage_survey_rows = deepCopy(er.usage_survey_rows);
    done(report);
}

calc();
