/**
 * SMEC v4.0 monitoring-report projection.
 * Copies computed ER fields into the MR v2.0 section E shape.
 */
function deepCopy(obj) { return obj == null ? obj : JSON.parse(JSON.stringify(obj)); }
function copyIfPresent(source, target, key) {
    if (source && source[key] !== undefined && source[key] !== null) target[key] = source[key];
}

function calc() {
    var document = documents[0].document;
    var cs = document.credentialSubject;
    if (Array.isArray(cs)) cs = cs[0];

    var report = deepCopy(cs) || {};
    report.gs_project_id = cs.gs_project_id;
    if (cs.monitoring_period) report.monitoring_period = deepCopy(cs.monitoring_period);
    if (cs.baseline_emissions) report.baseline_emissions = deepCopy(cs.baseline_emissions);
    if (cs.project_emissions) report.project_emissions = deepCopy(cs.project_emissions);
    if (cs.emission_reduction) {
        report.emission_reduction = deepCopy(cs.emission_reduction);
        report.section_e = deepCopy(cs.emission_reduction);
        report.er_y = cs.emission_reduction.er_y;
    }
    if (!report.section_a) report.section_a = cs.section_a || 'See PDD.';
    if (!report.d2_monitored_parameters) report.d2_monitored_parameters = cs.d2_monitored_parameters || 'SMEC 16-23 monitored parameters are attached to this report.';
    done(report);
}

calc();
