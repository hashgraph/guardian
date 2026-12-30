/**
 * Program templates added to the policy as separate forms, linked to the project.
 *
 * file: path from this folder's policy, or from the Methodology Library root when `library` is set.
 * root: IRI of the top-level schema of the template. programs: values of the project field `programTemplate`.
 */
const VCS = ['VCS', 'VCS + SD VISta'];
const CCB = ['VCS + CCB'];
const SDV = ['VCS + SD VISta'];
const ccb = 'Verra/Verified Carbon Standard (VCS)/VM0033/';
const sdv = 'Community Contributions/2024-Hackathon/Verra SDVista/';
export const templates = [
    { key: 'vcs_pd', role: 'pp', programs: VCS, title: 'VCS Project Description v5.0B', file: 'src/templates/VCS Project Description v5.0B.template', root: '#e7c50e16-75bb-4a44-94ee-0c61d50c9b2a' },
    { key: 'vcs_mr', role: 'pp', programs: VCS, title: 'VCS Monitoring Report v5.0B', file: 'src/templates/VCS Monitoring Report v5.0B.template', root: '#25f4f40c-c145-4aab-af2f-c688296e9248' },
    { key: 'ccb_pd', role: 'pp', programs: CCB, title: 'CCB and VCS Project Description v3.0 v4.4', library: true, file: `${ccb}CCB + VCS Project Description Template v3.0, v4.4.schema`, root: '#b208ba08-757e-43b9-8e50-5328d0ba8dba' },
    { key: 'ccb_mr', role: 'pp', programs: CCB, title: 'CCB and VCS Monitoring Report v3.0 v4.4', library: true, file: `${ccb}CCB-and-VCS-Monitoring-Report-Template-CCB-v3.0-VCS-v4.4.schema`, root: '#66617f8e-44aa-4ebb-898a-3fe92c3c8680' },
    { key: 'sdvista_pd', role: 'pp', programs: SDV, title: 'SD VISta Registration', library: true, file: `${sdv}sdg_registration.schema`, root: '#dc08eccf-ea2a-4c1b-8050-5a6af8c1321f' },
    { key: 'sdvista_mr', role: 'pp', programs: SDV, title: 'SD VISta Monitoring Report', library: true, file: `${sdv}sdg_mr.schema`, root: '#2dc0aab5-6668-4de3-8469-d81223cb4588' },
    { key: 'vcs_validation', role: 'vvb', programs: VCS, title: 'VCS Validation Report v5.0B', file: 'src/templates/VCS Validation Report v5.0B.template', root: '#e0988c66-ebe5-4d8c-970e-bd94fdb0fe63' },
    { key: 'vcs_verification', role: 'vvb', programs: VCS, title: 'VCS Verification Report v5.0B', file: 'src/templates/VCS Verification Report v5.0B.template', root: '#2f600931-fa60-4c98-90d0-9866592c66ba' },
    { key: 'ccb_validation', role: 'vvb', programs: CCB, title: 'CCB and VCS Validation Report v3.0 v4.4', library: true, file: `${ccb}CCB & VCS Validation Report Template CCB v3.0, VCS v4.4.schema`, root: '#435b88ac-5082-4a72-b3df-80310b82c8bb' },
    { key: 'ccb_verification', role: 'vvb', programs: CCB, title: 'CCB and VCS Verification Report v3.0 v4.4', library: true, file: `${ccb}CCB & VCS Verification Report Template CCB v3.0, VCS v4.4.schema`, root: '#3d2fb60e-515f-4ba2-a46a-587efb33432e' },
];
