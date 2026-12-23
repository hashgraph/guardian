/**
 * SMEC v4.0 monitoring-report assembly.
 * Uses only the approved ER of the same project. Writes a schema-conformant MR.
 */
function deepCopy(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }

function getVcDocument(source) {
    if (!source) return null;
    if (source.credentialSubject) return source;
    if (source.document && source.document.credentialSubject) return source.document;
    if (source.document && source.document.document && source.document.document.credentialSubject)
        return source.document.document;
    return null;
}
function getCredentialSubject(source) {
    var doc = getVcDocument(source);
    if (!doc || !doc.credentialSubject) return null;
    return Array.isArray(doc.credentialSubject) ? doc.credentialSubject[0] || null : doc.credentialSubject;
}
function statusOf(source) {
    return (source && (source.option && source.option.status || source.status)) || '';
}
function schemaNameOf(source) {
    var doc = getVcDocument(source) || source || {};
    var t = doc.type || (source && source.type) || '';
    if (Array.isArray(t)) t = t.join(' ');
    return String(t);
}

function calc() {
    var reportDoc = documents[0] && documents[0].document ? documents[0].document : documents[0];
    if (!reportDoc || !reportDoc.credentialSubject) { done([]); return; }
    var cs = Array.isArray(reportDoc.credentialSubject) ? reportDoc.credentialSubject[0] : reportDoc.credentialSubject;
    var projectId = cs.gs_project_id;
    var period = cs.monitoring_period || {};

    var erCs = null, pddCs = null;
    for (var i = 0; i < (sources || []).length; i++) {
        var s = sources[i];
        var scs = getCredentialSubject(s);
        if (!scs) continue;
        var name = schemaNameOf(s);
        var sameProject = !projectId || scs.gs_project_id === projectId || scs.gsid === projectId;
        if ((name.indexOf('Emission Reduction Document') >= 0 || scs.emission_reduction) && sameProject) {
            if (statusOf(s) && statusOf(s) !== 'Approved' && statusOf(s) !== 'Registry approved') continue;
            erCs = scs;
        } else if ((name.indexOf('GS PDD') >= 0 || name.indexOf('PDD') >= 0) && sameProject) {
            pddCs = scs;
        }
    }
    if (!erCs || !erCs.emission_reduction) {
        throw new Error('No approved emission-reduction document found for this project');
    }

    var mr = {
        gs_project_id: projectId || (pddCs && pddCs.gsid) || erCs.gs_project_id,
        monitoring_period: deepCopy(period.from ? period : erCs.monitoring_period),
        key_project_information: (pddCs && pddCs.project_title) || '',
        section_a: (pddCs && (pddCs.a1_purpose_description || pddCs.project_title)) || 'See PDD.',
        section_b: 'Implementation follows the registered PDD.',
        section_c: 'Annual usage survey and biennial P-KPT.',
        d1_ex_ante_parameters: 'SMEC 1-15 as recorded in the PDD.',
        d2_monitored_parameters: 'SMEC 16-23 as recorded for this period.',
        d3_comparison: 'Monitored values compared with the PDD.',
        d4_sampling_plan: 'KPT and usage-survey sampling as described in the PDD.',
        d5_reversals: 'SMEC 12: No control.',
        d6_pers: 'None reported.',
        section_e: deepCopy(erCs.emission_reduction),
        section_f: 'Safeguards as in the PDD.',
        section_g: 'Gender as in the PDD.',
        section_h: 'SD contribution as in the PDD.',
        section_i: 'Stakeholder inputs as in the PDD.',
        section_j: 'Benefit sharing as in the PDD.',
        section_k: 'Co-benefits as in the PDD.',
        section_l: 'No double issuance claimed for this period.',
        baseline_emissions: deepCopy(erCs.baseline_emissions),
        project_emissions: deepCopy(erCs.project_emissions),
        emission_reduction: deepCopy(erCs.emission_reduction),
        er_y: erCs.emission_reduction.er_y,
        usage_survey_rows: deepCopy(erCs.usage_survey_rows || cs.usage_survey_rows || [])
    };
    done([mr]);
}

calc();
