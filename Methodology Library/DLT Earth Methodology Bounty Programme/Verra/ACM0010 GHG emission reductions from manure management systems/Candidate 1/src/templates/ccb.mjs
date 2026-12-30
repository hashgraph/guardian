/**
 * Templates of the CCB Program v3.0 for projects that do not use the VCS Program.
 *
 * Verra publishes them as documents and the library has no version in Guardian format, so their sections are defined
 * here. Every field names the section or the indicator of the CCB Standards v3.0 that it answers.
 */
import { compile, date, group, schema, text } from '../tools/schema.mjs';

const opt = { optional: true };
const code = (indicator) => indicator.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
/** rows: [indicator or section number, title, options] */
const section = (key, name, description, rows) => schema(`ccb-${key}`, name, description, rows.map(([id, title, options]) => text(`s_${code(id)}`, `${id} ${title}`, options)));
const gold = (key, name, rows) => section(key, name, 'Optional: only for the Gold Level', rows.map(([id, title]) => [id, title, opt]));

const cover = (extra) => [
    text('projectTitle', 'Project title'), text('documentVersion', 'Version'), date('dateOfIssue', 'Date of issue'), text('preparedBy', 'Prepared by'), text('contact', 'Contact information', opt), ...extra,
];
const projectCover = (body) => [
    text('projectLocation', 'Project location', { help: 'Country and sub-national jurisdictions' }), text('projectProponents', 'Project proponents'), text('auditBody', body),
    text('projectLifetime', 'Project lifetime'), text('ghgAccountingPeriod', 'GHG accounting period'), text('ccbStatusHistory', 'History of CCB status'), text('goldLevelCriteria', 'Gold Level criteria', { help: 'Criteria that apply and how they are met, or none' }),
];

const summary = section('summary', '1 Summary of project benefits', 'Section 1', [['1.1', 'Unique project benefits'], ['1.2', 'Standardized benefit metrics', { help: 'For example emission reductions, training, employment, livelihoods, health, water and biodiversity. State when a metric does not apply' }]]);
const engagement = [['G3.1', 'Access to information'], ['G3.2', 'Information on costs, risks and benefits'], ['G3.3', 'Information on the audit and the site visit'], ['G3.4', 'Consultation and adaptive management'], ['G3.5', 'Consultation channels'], ['G3.6', 'Participation in decisions'],
    ['G3.7', 'Measures against discrimination'], ['G3.8', 'Grievance procedure'], ['G3.9', 'Training of workers'], ['G3.10', 'Employment opportunities'], ['G3.11', 'Laws on workers\' rights'], ['G3.12', 'Occupational safety']];

const pd = schema('ccb-pd', 'CCB Project Description v3.0', 'Project description under the CCB Program alone', [
    ...cover([...projectCover('Validation body'), text('verificationSchedule', 'Expected verification schedule')]),
    group('summaryOfBenefits', '1 Summary of project benefits', summary),
    group('goalsAndDesign', '2.1 Project goals, design and long-term viability', section('pd-goals', '2.1 Project goals, design and long-term viability', 'Criterion G1', [
        ['G1.1', 'Project proponent'], ['G1.2', 'Climate, community and biodiversity objectives'], ['G1.3', 'Physical and social parameters'], ['G1.4 to G1.7', 'Project zone, boundaries and map'], ['G1.5', 'Identification of stakeholders'], ['G1.6', 'Description of stakeholders'],
        ['G1.8', 'Activities and theory of change'], ['G1.9', 'Assessment periods and implementation schedule'], ['G1.10', 'Risks and mitigation'], ['G1.11', 'Permanence of the benefits'], ['G1.12', 'Financial sustainability'], ['G1.13', 'Grouped projects: areas and communities', opt], ['G1.14', 'Grouped projects: eligibility criteria', opt], ['G1.15', 'Grouped projects: scalability limits', opt]])),
    group('withoutProject', '2.2 Scenario without the project and additionality', section('pd-scenario', '2.2 Scenario without the project and additionality', 'Criterion G2', [['G2.1', 'Land-use scenarios without the project'], ['G2.2', 'Additionality']])),
    group('engagement', '2.3 Stakeholder engagement', section('pd-engagement', '2.3 Stakeholder engagement', 'Criterion G3', engagement)),
    group('management', '2.4 Management capacity', section('pd-management', '2.4 Management capacity', 'Criterion G4', [['G4.1', 'Governance structures'], ['G4.2', 'Skills and experience'], ['G4.3', 'Financial health and measures against corruption']])),
    group('legal', '2.5 Legal status and property rights', section('pd-legal', '2.5 Legal status and property rights', 'Criterion G5', [['G5.1', 'Property rights'], ['G5.2', 'Free, prior and informed consent'], ['G5.3', 'Protection from relocation'], ['G5.4', 'Illegal activities'], ['G5.5', 'Disputes'], ['G5.6', 'National and local laws'], ['G5.7', 'Approvals'], ['G5.8', 'Right to claim the benefits'], ['G5.9', 'Other programs and double counting']])),
    group('climate', '3 Climate', section('pd-climate', '3 Climate', 'Criteria CL1 to CL4. Use the ex-ante calculation of the policy', [['CL1.1', 'Emissions without the project (BE_y)'], ['CL2.1', 'Emissions with the project (PE_y)'], ['CL2.2', 'Net positive climate impact'], ['CL3.1', 'Leakage: types and quantity (LE_y)'], ['CL3.2', 'Mitigation of leakage'], ['CL3.3', 'Leakage of other gases'], ['CL4.1', 'Monitoring plan'], ['CL4.2', 'Dissemination']])),
    group('community', '4 Community', section('pd-community', '4 Community', 'Criteria CM1 to CM4', [['CM1.1', 'Communities at the start of the project'], ['CM1.2', 'High Conservation Values for communities'], ['CM1.3', 'Community scenario without the project'], ['CM2.1', 'Expected impacts per community group'], ['CM2.2', 'Mitigation of negative impacts'], ['CM2.3', 'Net positive well-being'], ['CM2.4', 'High Conservation Values protected'], ['CM3.1', 'Impacts on other stakeholders'], ['CM3.2', 'Mitigation for other stakeholders'], ['CM3.3', 'Net impact on other stakeholders'], ['CM4.1', 'Monitoring plan'], ['CM4.2', 'Monitoring of High Conservation Values'], ['CM4.3', 'Dissemination']])),
    group('biodiversity', '5 Biodiversity', section('pd-biodiversity', '5 Biodiversity', 'Criteria B1 to B4', [['B1.1', 'Conditions and threats at the start of the project'], ['B1.2', 'High Conservation Values for biodiversity'], ['B1.3', 'Biodiversity scenario without the project'], ['B2.1', 'Expected changes'], ['B2.2', 'Net positive impact'], ['B2.3', 'Mitigation of negative impacts'], ['B2.4', 'High Conservation Values protected'], ['B2.5', 'Species used and invasive species'], ['B2.6', 'Non-native species'], ['B2.7', 'Exclusion of genetically modified organisms'], ['B2.8', 'Use of fertilizers and other inputs'], ['B2.9', 'Waste'], ['B3.1', 'Negative impacts outside the project zone'], ['B3.2', 'Mitigation outside the project zone'], ['B3.3', 'Net impact outside the project zone'], ['B4.1', 'Monitoring plan'], ['B4.2', 'Monitoring of High Conservation Values'], ['B4.3', 'Dissemination']])),
    group('goldLevel', 'Gold Level', gold('pd-gold', 'Gold Level', [['GL1.1', 'Climate change scenarios'], ['GL1.2', 'Expected effects of climate change'], ['GL1.3', 'Adaptation measures'], ['GL2.1', 'Qualification for exceptional community benefits'], ['GL2.2', 'Short-term and long-term benefits'], ['GL2.3', 'Risks of participation'], ['GL2.4', 'Marginalized or vulnerable groups'], ['GL2.5', 'Impacts on women'], ['GL2.6', 'Benefit-sharing mechanism'], ['GL2.7', 'Communication of benefits, costs and risks'], ['GL2.8', 'Governance and implementation structures'], ['GL2.9', 'Development of capacity'], ['GL3.1', 'Qualification for exceptional biodiversity benefits'], ['GL3.2', 'Population trends of trigger species'], ['GL3.3', 'Threats and measures']]), opt),
], { root: true });

const mr = schema('ccb-mr', 'CCB Monitoring Report v3.0', 'Monitoring report under the CCB Program alone', [
    ...cover([...projectCover('Verification body'), date('periodStart', 'Monitoring period start'), date('periodEnd', 'Monitoring period end')]),
    group('summaryOfBenefits', '1 Summary of project benefits', summary),
    group('goalsAndDesign', '2.1 Project goals, design and long-term viability', section('mr-goals', '2.1 Project goals, design and long-term viability', 'Changes and progress in the period', [['2.1.1', 'Implementation schedule (G1.9)'], ['2.1.2', 'Minor changes to the design'], ['2.1.3', 'Deviations from the project description'], ['2.1.4', 'Risks to the project (G1.10)'], ['2.1.5', 'Permanence of the benefits (G1.11)'], ['2.1.6', 'Grouped projects (G1.13 to G1.15)', opt]])),
    group('engagement', '2.2 Stakeholder engagement', section('mr-engagement', '2.2 Stakeholder engagement', 'Criterion G3 in the period', engagement)),
    group('management', '2.3 Management capacity', section('mr-management', '2.3 Management capacity', 'Criterion G4 in the period', [['G4.2', 'Skills and experience'], ['G4.3', 'Financial health and measures against corruption'], ['Commercially sensitive information', 'Information that is not public']])),
    group('legal', '2.4 Legal status and property rights', section('mr-legal', '2.4 Legal status and property rights', 'Criterion G5 in the period', [['G5.1', 'Property rights'], ['G5.2', 'Free, prior and informed consent'], ['G5.3', 'Protection from relocation'], ['G5.4', 'Illegal activities'], ['G5.5', 'Disputes'], ['G5.6', 'National and local laws'], ['G5.9', 'Other programs and double counting']])),
    group('climate', '3 Climate', section('mr-climate', '3 Climate', 'Use the monitoring result of the policy', [['CL2.2', 'Net positive climate impact (ER_y,ex post)'], ['CL3.1', 'Leakage (LE_y)'], ['CL3.2', 'Mitigation of leakage'], ['CL3.3', 'Leakage of other gases'], ['CL4.1', 'Monitoring results'], ['CL4.2', 'Dissemination']])),
    group('community', '4 Community', section('mr-community', '4 Community', 'Criteria CM2 to CM4 in the period', [['CM2.1', 'Impacts per community group'], ['CM2.2', 'Mitigation of negative impacts'], ['CM2.3', 'Net positive well-being'], ['CM2.4', 'High Conservation Values protected'], ['CM3.2', 'Mitigation for other stakeholders'], ['CM3.3', 'Net impact on other stakeholders'], ['CM4.1', 'Monitoring results'], ['CM4.2', 'Results for High Conservation Values'], ['CM4.3', 'Dissemination']])),
    group('biodiversity', '5 Biodiversity', section('mr-biodiversity', '5 Biodiversity', 'Criteria B2 to B4 in the period', [['B2.1', 'Changes'], ['B2.2', 'Net positive impact'], ['B2.3', 'Mitigation of negative impacts'], ['B2.4', 'High Conservation Values protected'], ['B2.5', 'Species used and invasive species'], ['B2.6', 'Non-native species'], ['B2.7', 'Exclusion of genetically modified organisms'], ['B2.8', 'Use of fertilizers and other inputs'], ['B3.1', 'Negative impacts outside the project zone'], ['B3.2', 'Mitigation outside the project zone'], ['B3.3', 'Net impact outside the project zone'], ['B4.1', 'Monitoring results'], ['B4.2', 'Results for High Conservation Values'], ['B4.3', 'Dissemination']])),
    group('goldLevel', 'Gold Level', gold('mr-gold', 'Gold Level', [['GL1.3', 'Adaptation activities'], ['GL1.4', 'Evaluation of the adaptation activities'], ['GL2.2', 'Short-term and long-term benefits'], ['GL2.3', 'Risks of participation'], ['GL2.4', 'Marginalized or vulnerable groups'], ['GL2.5', 'Impacts on women'], ['GL2.6', 'Benefit sharing'], ['GL2.8', 'Governance and implementation structures'], ['GL2.9', 'Development of capacity'], ['GL3.3', 'Population trends of trigger species'], ['GL3.4', 'Effectiveness of the measures against threats']]), opt),
    text('additionalImplementation', '6 Additional project implementation information', opt), text('additionalImpact', '7 Additional project impact information', opt),
], { root: true });

const introduction = section('introduction', '1 Introduction', 'Section 1', [['1.1', 'Objective'], ['1.2', 'Scope and criteria'], ['1.3', 'Summary description of the project']]);
const auditCover = [text('reportId', 'Report ID'), text('client', 'Client'), text('approvedBy', 'Approved by'), text('workCarriedOutBy', 'Work carried out by'), text('auditSummary', 'Summary')];
const process = (key, name, rows) => group('process', name, section(key, name, 'Section 2', rows));
const audit = [['2.1', 'Composition of the audit team'], ['2.2', 'Method and criteria'], ['2.3', 'Document review'], ['2.4', 'Interviews'], ['2.5', 'Site inspections']];

const validation = schema('ccb-validation', 'CCB Validation Report v3.0', 'Validation report under the CCB Program alone', [
    ...cover(auditCover), group('introduction', '1 Introduction', introduction),
    process('va-process', '2 Validation process', [...audit, ['2.6', 'Public comments'], ['2.7', 'Resolution of findings'], ['2.8', 'Forward action requests']]),
    group('findings', '3 Validation findings', section('va-findings', '3 Validation findings', 'Section 3: evidence and conclusion for each criterion', [['3.1', 'Summary of project benefits'], ['3.2', 'General (G1, G2, G4 and G5)'], ['3.3', 'Stakeholder engagement (G3)'], ['3.4', 'Climate (CL1 to CL4)'], ['3.5', 'Gold Level: climate change adaptation', opt], ['3.6', 'Community (CM1 to CM4)'], ['3.7', 'Gold Level: exceptional community benefits', opt], ['3.8', 'Biodiversity (B1 to B4)'], ['3.9', 'Gold Level: exceptional biodiversity benefits', opt]])),
    text('conclusion', '4 Validation conclusion'),
], { root: true });
const verification = schema('ccb-verification', 'CCB Verification Report v3.0', 'Verification report under the CCB Program alone', [
    ...cover([...auditCover, date('periodStart', 'Monitoring period start'), date('periodEnd', 'Monitoring period end')]), group('introduction', '1 Introduction', introduction),
    process('ve-process', '2 Verification process', [...audit, ['2.6', 'Resolution of findings'], ['2.7', 'Forward action requests']]),
    group('validationFindings', '3 Validation findings', section('ve-validation', '3 Validation findings', 'Only if there was a validation in this verification', [['3.1', 'Minor changes to the design', opt], ['3.2', 'Deviations from the project description', opt], ['3.3', 'Grouped project', opt]]), opt),
    group('findings', '4 Verification findings', section('ve-findings', '4 Verification findings', 'Section 4: evidence and conclusion for each criterion', [['4.1', 'Public comments'], ['4.2', 'Summary of project benefits'], ['4.3', 'General (G1, G3, G4 and G5)'], ['4.4', 'Climate (CL2 to CL4)'], ['4.5', 'Community (CM2 to CM4)'], ['4.6', 'Biodiversity (B2 to B4)'], ['4.7', 'Additional project implementation information', opt], ['4.8', 'Additional project impact information', opt], ['Gold Level', 'Findings for the Gold Level', opt]])),
    text('conclusion', '5 Verification conclusion'),
], { root: true });

export function ccbTemplates(namespace) {
    return [['ccb_only_pd', 'pp', pd], ['ccb_only_mr', 'pp', mr], ['ccb_only_validation', 'vvb', validation], ['ccb_only_verification', 'vvb', verification]].map(([key, role, root]) => {
        const schemas = compile(`${namespace}/${key}`, [root]);
        return { key, role, programs: ['CCB'], title: root.name, schemaKey: `template-${key}`, iri: schemas.find((s) => s.key === root.key).iri, schemas: schemas.map(({ key: _, ...s }) => s) };
    });
}
