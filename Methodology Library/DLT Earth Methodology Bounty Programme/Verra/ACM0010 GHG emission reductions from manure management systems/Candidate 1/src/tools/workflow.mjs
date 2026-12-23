/**
 * Builds the policy workflow: accounts, project validation and registration, monitoring, verification and issuance.
 *
 * Routing rule: every block outside the two account steps has stopPropagation set and names its target in an
 * explicit event, so no document reaches a sibling block by default.
 */
import { uuid } from './schema.mjs';

const PP = 'Project_Proponent';
const VVB = 'VVB';
const SR = 'OWNER';

export function buildWorkflow(m) {
    const S = m.schemaIri;
    const block = (blockType, tag, permissions, options = {}, children = []) => ({
        id: uuid(`${m.key}/${tag}`), blockType, defaultActive: true, permissions: [].concat(permissions), onErrorAction: 'no-action',
        tag, ...options, children, events: options.events || [], artifacts: [],
    });
    const on = (source, target, { output = 'RunEvent', input = 'RunEvent', actor = '' } = {}) => ({ source, target, input, output, actor, disabled: false });
    const refresh = (source, target) => on(source, target, { output: 'RefreshEvent', input: 'RefreshEvent' });
    const tabs = (tag, role, children, title) => block('interfaceContainerBlock', tag, role, { uiMetaData: { type: 'tabs', title } }, children);
    const page = (tag, role, title, children) => block('interfaceContainerBlock', tag, role, { uiMetaData: { type: 'blank', title } }, children);

    const save = (tag, role, entityType, status, targets = [], extra = {}) => block('sendToGuardianBlock', tag, role, {
        defaultActive: false, uiMetaData: {}, dataSource: 'auto', documentType: 'vc', dataType: 'vc-documents', topic: 'Project', topicOwner: '',
        entityType, stopPropagation: true, options: status ? [{ name: 'status', value: status }] : [], events: targets.map((t) => (Array.isArray(t) ? refresh(tag, t[0]) : on(tag, t))), ...extra,
    });
    const source = (tag, role, type, statuses, extra = {}) => block('documentsSourceAddon', tag, role, {
        dataType: 'vc-documents', filters: [{ field: 'type', type: 'equal', value: type }, ...(statuses ? [{ field: 'option.status', type: 'in', value: statuses.join(',') }] : [])], ...extra,
    });
    const column = (title, name) => ({ title, name, tooltip: '', type: 'text' });
    const subject = (title, name) => column(title, `document.credentialSubject.0.${name}`);
    const view = (title = 'Document') => ({
        title, name: 'document', tooltip: '', type: 'button', action: 'dialog', url: '', dialogContent: 'VC', dialogClass: '', dialogType: 'json', bindBlock: '', content: 'View', uiClass: 'link',
    });
    const action = (title, bindBlock, bindGroup) => ({
        title, name: '', tooltip: '', type: 'block', action: '', url: '', dialogContent: '', dialogClass: '', dialogType: '', bindBlock, bindGroup, width: '130px',
    });
    const grid = (tag, role, fields, children, options = {}) => block('interfaceDocumentsSourceBlock', tag, role, { uiMetaData: { fields, ...(options.title ? { title: options.title } : {}) }, dataType: options.dataType || 'vc-documents', stopPropagation: true }, children);
    const form = (tag, role, schema, title, target, options = {}) => block('requestVcDocumentBlock', tag, role, {
        uiMetaData: { type: options.type || 'dialog', title, content: options.button || title, dialogContent: title, description: options.description || '', buttonClass: options.row ? 'link' : '', privateFields: [] },
        // A form of a grid row is opened from the row only, so that its document refers to the one of the row.
        ...(options.row ? { defaultActive: false } : {}),
        schema: S(schema), idType: options.idType || 'UUID', presetFields: [], editType: options.edit ? 'edit' : 'new', stopPropagation: !!target,
        // The draft event lets a user save an incomplete form on the server and continue later.
        events: [...(target ? [on(tag, target)] : []), ...(options.draft ? [on(tag, options.draft, { output: 'DraftEvent' })] : [])],
    });
    const decide = (tag, role, buttons) => block('buttonBlock', tag, role, {
        defaultActive: false, stopPropagation: true,
        uiMetaData: { buttons: buttons.map((b, i) => ({ tag: `Button_${i}`, name: b.name, type: b.reason ? 'selector-dialog' : 'selector', filters: [], field: 'option.status', value: b.status, uiClass: b.reason ? 'btn-reject' : 'btn-approve', ...(b.reason ? { title: b.name, description: 'Give the reason' } : {}) })) },
        events: buttons.map((b, i) => on(tag, b.target, { output: `Button_${i}` })),
    });
    const logic = (tag, role, script, outputSchema, target, children = []) => block('customLogicBlock', tag, role, {
        defaultActive: false, uiMetaData: {}, expression: script, selectedScriptLanguage: 'javascript', documentSigner: '', idType: 'UUID', stopPropagation: true,
        ...(outputSchema ? { outputSchema: S(outputSchema), unsigned: false, passOriginal: false } : { outputSchema: '', unsigned: false, passOriginal: true }), events: [on(tag, target)],
    }, children);
    /** Calculates the totals of the methodology with visible formulas; reads and writes a document of the same schema. */
    const formulas = (tag, role, schema, expression, target) => block('mathBlock', tag, role, {
        defaultActive: false, uiMetaData: {}, inputSchema: S(schema), outputSchema: S(schema), unsigned: false, expression, stopPropagation: true, events: [on(tag, target)],
    });
    /** Drafts stay in the database of Guardian, they are not published. */
    const saveDraft = (tag, role, type, list, options = []) => save(tag, role, type, 'Draft', [[list]], { dataSource: 'database', options: [{ name: 'status', value: 'Draft' }, ...options] });
    const drafts = (tag, role, type, title, target) => [
        saveDraft(`${tag}_save`, role, type, tag),
        grid(tag, role, [column(title, 'option.status'), column('Last saved', 'updateDate'), action('Continue', `${tag}_form`, `${tag}_source`)], [source(`${tag}_source`, role, type, ['Draft'], { onlyOwnDocuments: true })], { title }),
        form(`${tag}_form`, role, type.replace('_draft', ''), 'Continue', target, { row: true, edit: true, draft: `${tag}_save`, button: 'Continue' }),
    ];
    const info = (tag, role, title) => block('informationBlock', tag, role, { uiMetaData: { type: 'text', title, description: title }, stopPropagation: true });
    const assign = (tag, role, target) => block('interfaceActionBlock', tag, role, {
        defaultActive: false, type: 'dropdown', field: 'assignedTo', name: 'document.credentialSubject.0.organizationName', value: 'document.credentialSubject.0.id', stopPropagation: true,
        uiMetaData: { options: [], content: 'Assign to a VVB' }, events: [on(tag, target, { output: 'DropdownEvent' })],
    }, [source(`${tag}_vvbs`, role, 'vvb', ['Approved'])]);
    const vps = (tag, role, reportTag, own) => grid(tag, role, [column('Issued', 'createDate'), column('Presentation', 'hash'),
        { title: 'Trust chain', name: 'hash', tooltip: '', type: 'button', action: 'link', url: '', dialogContent: '', dialogClass: '', dialogType: '', bindBlock: reportTag, content: 'View trust chain', width: '150px' }],
        [block('documentsSourceAddon', `${tag}_source`, role, { dataType: 'vp-documents', filters: [], onlyOwnDocuments: own })], { dataType: 'vp-documents' });
    const trustChain = (tag, role) => {
        const item = (name, title, filters, variables = []) => block('reportItemBlock', `${tag}_${name}`, role, {
            defaultActive: false, title, description: title, visible: true, iconType: 'COMMON', icon: name === 'mint' ? 'mint' : 'report', filters, variables, dynamicFilters: [],
        });
        const byVariable = (field, value, type = 'equal') => ({ type, typeValue: 'variable', field, value });
        const byType = (value) => ({ type: 'equal', typeValue: 'value', field: 'type', value });
        return block('reportBlock', tag, role, { stopPropagation: true, uiMetaData: { type: 'blank' } }, [
            item('mint', 'Token issuance', [byVariable('document.id', 'actionId')]),
            item('result', 'Verified monitoring result', [byVariable('document.id', 'documentId')], [{ name: 'calculations', value: 'relationships' }, { name: 'project', value: 'document.credentialSubject.0.projectId' }]),
            item('calculation', 'Calculation inputs', [byVariable('messageId', 'calculations', 'in'), byType('monitoring_calculation')], [{ name: 'reports', value: 'relationships' }]),
            item('report', 'Monitoring report', [byVariable('messageId', 'reports', 'in'), byType('monitoring_report')]),
            item('project', 'Registered project', [byVariable('document.credentialSubject.0.id', 'project'), byType('project')]),
        ]);
    };
    /** One list per program, so that a project only offers the documents of its own program. */
    const documentForms = (tag, role, documents, own) => {
        const programs = [...new Set(documents.flatMap((d) => d.programs))];
        return [
            ...programs.map((program, i) => grid(`${tag}_projects_${i + 1}`, role, [subject('Project', 'projectName'), column('Status', 'option.status'),
                ...documents.filter((d) => d.programs.includes(program)).map((d) => action(d.title, `${tag}_${d.key}`, `${tag}_source_${i + 1}`))], [
                block('documentsSourceAddon', `${tag}_source_${i + 1}`, role, {
                    dataType: 'vc-documents', ...own, filters: [{ field: 'type', type: 'equal', value: 'project' }, { field: 'document.credentialSubject.0.programTemplate', type: 'equal', value: program }],
                })], { title: `${program}: add a program document to a project` })),
            ...documents.flatMap((d) => [
                form(`${tag}_${d.key}`, role, d.schemaKey, d.title, `${tag}_save`, { row: true, button: 'New', draft: `${tag}_${d.key}_draft_save` }),
                saveDraft(`${tag}_${d.key}_draft_save`, role, `${tag}_draft`, `${tag}_drafts`, [{ name: 'document', value: d.title }]),
                form(`${tag}_${d.key}_draft`, role, d.schemaKey, d.title, `${tag}_save`, { row: true, edit: true, button: 'Continue', draft: `${tag}_${d.key}_draft_save` }),
            ]),
            grid(`${tag}_drafts`, role, [column('Draft', 'option.document'), column('Last saved', 'updateDate'), ...documents.map((d) => action(d.title, `${tag}_${d.key}_draft`, `${tag}_${d.key}_drafts`))], documents.map((d) => block('documentsSourceAddon', `${tag}_${d.key}_drafts`, role, {
                dataType: 'vc-documents', onlyOwnDocuments: true, filters: [{ field: 'type', type: 'equal', value: `${tag}_draft` }, { field: 'option.document', type: 'equal', value: d.title }],
            })), { title: 'Drafts' }),
            save(`${tag}_save`, role, `${tag}_document`, 'Submitted', [[`${tag}_grid`]]),
            grid(`${tag}_grid`, role, [column('Submitted', 'createDate'), column('Status', 'option.status'), view()], [source(`${tag}_grid_source`, role, `${tag}_document`, null, { onlyOwnDocuments: true })], { title: 'Submitted program documents' }),
        ];
    };
    const account = (prefix, role, type, schemaKey, title, main) => block('interfaceStepBlock', `${prefix}_steps`, role, { uiMetaData: {} }, [
        form(`${prefix}_register`, role, schemaKey, title, null, { type: 'page', idType: 'OWNER' }),
        save(`${prefix}_register_save`, role, type, 'Waiting for approval', [], { stopPropagation: false }),
        info(`${prefix}_waiting`, role, 'The Standard Registry is reviewing the registration'),
        main,
        info(`${prefix}_rejected`, role, 'The registration was rejected by the Standard Registry'),
    ]);
    const accountReview = (prefix, type, title, main) => page(`sr_${prefix}_page`, SR, title, [
        grid(`sr_${prefix}_grid`, SR, [subject('Organisation', 'organizationName'), subject('Contact', 'contactName'), column('Status', 'option.status'), view(), action('Decision', `sr_${prefix}_decide`, `sr_${prefix}_open`)], [
            source(`sr_${prefix}_open`, SR, type, ['Waiting for approval']), source(`sr_${prefix}_closed`, SR, type, ['Approved', 'Rejected']),
        ]),
        decide(`sr_${prefix}_decide`, SR, [{ name: 'Approve', status: 'Approved', target: `sr_${prefix}_approve` }, { name: 'Reject', status: 'Rejected', target: `sr_${prefix}_reject`, reason: true }]),
        save(`sr_${prefix}_approve`, SR, type, 'Approved', [], { events: [on(`sr_${prefix}_approve`, main, { actor: 'owner' }), refresh(`sr_${prefix}_approve`, `sr_${prefix}_grid`)] }),
        save(`sr_${prefix}_reject`, SR, type, 'Rejected', [], { events: [on(`sr_${prefix}_reject`, `${prefix}_rejected`, { actor: 'owner' }), refresh(`sr_${prefix}_reject`, `sr_${prefix}_grid`)] }),
    ]);

    const projectColumns = [subject('Project', 'projectName'), subject('Program', 'programTemplate'), column('Status', 'option.status'), view()];
    const resultColumns = [subject('Period start', 'periodStart'), subject('Period end', 'periodEnd'), ...m.resultColumns.map((c) => subject(c.title, c.name)), column('Status', 'option.status'), view()];
    const own = { onlyOwnDocuments: true };
    const context = (tag, role) => [ // the documents a monitoring calculation needs besides the report itself
        source(`${tag}_projects`, role, 'project', ['Registered'], own), source(`${tag}_results`, role, 'monitoring_result', ['Waiting for a VVB', 'Waiting for verification', 'Verified', 'Issued'], own),
        source(`${tag}_reports`, role, 'monitoring_report', null, own), // a corrected report refers to the report that it replaces
    ];
    const returned = ['Rejected by the VVB', 'Rejected by the registry'];
    const closedProject = ['Validated', 'Registered', 'Rejected by the VVB', 'Rejected by the registry'];
    const closedResult = ['Verified', 'Issued', 'Rejected by the VVB', 'Rejected by the registry'];

    const proponent = tabs('pp_main', PP, [
        page('pp_projects_page', PP, 'Projects', [
            form('pp_project_form', PP, 'project', 'New project', 'pp_project_check', { draft: 'pp_project_drafts_save' }),
            form('pp_project_correct', PP, 'project', 'Correct the project', 'pp_project_check', { row: true, edit: true, button: 'Correct' }),
            // The check runs the whole ex-ante calculation and passes the signed document on unchanged:
            // a project that fails an applicability condition or an input check is never stored.
            logic('pp_project_check', PP, m.scripts.projectCheck, null, 'pp_project_save'),
            save('pp_project_save', PP, 'project', 'Waiting for a VVB', ['pp_estimate_calculate', ['pp_projects_grid']]),
            logic('pp_estimate_calculate', PP, m.scripts.projectCalculate, 'estimate', 'pp_estimate_inputs_save'),
            save('pp_estimate_inputs_save', PP, 'estimate_calculation', 'Inputs of the formulas', ['pp_estimate_formulas']),
            formulas('pp_estimate_formulas', PP, 'estimate', m.math.estimate, 'pp_estimate_save'),
            save('pp_estimate_save', PP, 'estimate', 'Calculated', [['pp_estimates_grid']]),
            grid('pp_projects_grid', PP, [...projectColumns, action('Validation', 'pp_project_assign', 'pp_projects_open'), action('Monitoring', 'pp_report_form', 'pp_projects_registered'), action('Correction', 'pp_project_correct', 'pp_projects_returned')], [
                source('pp_projects_returned', PP, 'project', returned, own),
                source('pp_projects_open', PP, 'project', ['Waiting for a VVB'], own), source('pp_projects_registered', PP, 'project', ['Registered'], own),
                source('pp_projects_closed', PP, 'project', ['Waiting for validation', ...closedProject.filter((s) => s !== 'Registered' && !returned.includes(s))], own), block('historyAddon', 'pp_projects_history', PP, { defaultActive: false }),
                block('dataTransformationAddon', 'project-description', PP, { defaultActive: false, uiMetaData: {}, expression: m.scripts.hubProject, documentSigner: '', idType: '' }),
            ], { title: 'Projects' }),
            assign('pp_project_assign', PP, 'pp_project_assign_save'),
            save('pp_project_assign_save', PP, 'project', 'Waiting for validation', [['pp_projects_grid'], ['vvb_projects_grid']]),
            grid('pp_estimates_grid', PP, [...m.estimateColumns.map((c) => subject(c.title, c.name)), column('Calculated', 'createDate'), view()], [source('pp_estimates_source', PP, 'estimate', null, own)], { title: 'Ex-ante calculations' }),
            ...drafts('pp_project_drafts', PP, 'project_draft', 'Draft project', 'pp_project_check'),
        ]),
        page('pp_monitoring_page', PP, 'Monitoring', [
            form('pp_report_form', PP, 'report', 'Monitoring report', 'pp_report_check', { row: true, button: 'New report', draft: 'pp_report_drafts_save' }),
            form('pp_report_correct', PP, 'report', 'Correct the report', 'pp_report_check', { row: true, edit: true, button: 'Correct' }),
            logic('pp_report_check', PP, m.scripts.reportCheck, null, 'pp_report_save', context('pp_report_check', PP)),
            save('pp_report_save', PP, 'monitoring_report', 'Submitted', ['pp_result_calculate', ['pp_reports_grid']]),
            logic('pp_result_calculate', PP, m.scripts.reportCalculate, 'result', 'pp_result_inputs_save', context('pp_result_calculate', PP)),
            save('pp_result_inputs_save', PP, 'monitoring_calculation', 'Inputs of the formulas', ['pp_result_formulas']),
            formulas('pp_result_formulas', PP, 'result', m.math.result, 'pp_result_save'),
            save('pp_result_save', PP, 'monitoring_result', 'Waiting for a VVB', [['pp_results_grid']]),
            grid('pp_results_grid', PP, [...resultColumns, action('Verification', 'pp_result_assign', 'pp_results_open')], [
                source('pp_results_open', PP, 'monitoring_result', ['Waiting for a VVB'], own), source('pp_results_closed', PP, 'monitoring_result', ['Waiting for verification', ...closedResult], own),
                block('historyAddon', 'pp_results_history', PP, { defaultActive: false }),
                block('dataTransformationAddon', 'monitoring-report', PP, { defaultActive: false, uiMetaData: {}, expression: m.scripts.hubReport, documentSigner: '', idType: '' }),
            ], { title: 'Calculated results' }),
            assign('pp_result_assign', PP, 'pp_result_assign_save'),
            save('pp_result_assign_save', PP, 'monitoring_result', 'Waiting for verification', [['pp_results_grid'], ['vvb_results_grid']]),
            grid('pp_reports_grid', PP, [subject('Period start', 'periodStart'), subject('Period end', 'periodEnd'), column('Submitted', 'createDate'), view(), action('Correction', 'pp_report_correct', 'pp_reports_source')], [source('pp_reports_source', PP, 'monitoring_report', null, own)], { title: 'Submitted monitoring reports' }),
            ...drafts('pp_report_drafts', PP, 'report_draft', 'Draft report', 'pp_report_check'),
        ]),
        ...(m.documents.pp.length ? [page('pp_documents_page', PP, 'Program documents', documentForms('pp_documents', PP, m.documents.pp, own))] : []),
        page('pp_credits_page', PP, 'Credits', [vps('pp_credits_grid', PP, 'pp_trust_chain', true)]),
        page('pp_trust_chain_page', PP, 'Trust chain', [trustChain('pp_trust_chain', PP)]),
    ]);

    const assigned = { onlyAssignDocuments: true };
    const verifier = tabs('vvb_main', VVB, [
        page('vvb_projects_page', VVB, 'Validation', [
            grid('vvb_projects_grid', VVB, [...projectColumns, action('Decision', 'vvb_project_decide', 'vvb_projects_open')], [
                source('vvb_projects_open', VVB, 'project', ['Waiting for validation'], assigned), source('vvb_projects_closed', VVB, 'project', closedProject, assigned)]),
            decide('vvb_project_decide', VVB, [{ name: 'Validate', status: 'Validated', target: 'vvb_project_approve' }, { name: 'Reject', status: 'Rejected by the VVB', target: 'vvb_project_reject', reason: true }]),
            save('vvb_project_approve', VVB, 'project', 'Validated', [['vvb_projects_grid'], ['sr_projects_grid'], ['pp_projects_grid']]),
            save('vvb_project_reject', VVB, 'project', 'Rejected by the VVB', [['vvb_projects_grid'], ['pp_projects_grid']]),
            grid('vvb_estimates_grid', VVB, [...m.estimateColumns.map((c) => subject(c.title, c.name)), column('Calculated', 'createDate'), view()], [source('vvb_estimates_source', VVB, 'estimate', null)], { title: 'Ex-ante calculations' }),
        ]),
        page('vvb_results_page', VVB, 'Verification', [
            grid('vvb_results_grid', VVB, [...resultColumns, action('Decision', 'vvb_result_decide', 'vvb_results_open')], [
                source('vvb_results_open', VVB, 'monitoring_result', ['Waiting for verification'], assigned), source('vvb_results_closed', VVB, 'monitoring_result', closedResult, assigned)]),
            decide('vvb_result_decide', VVB, [{ name: 'Verify', status: 'Verified', target: 'vvb_result_approve' }, { name: 'Reject', status: 'Rejected by the VVB', target: 'vvb_result_reject', reason: true }]),
            save('vvb_result_approve', VVB, 'monitoring_result', 'Verified', [['vvb_results_grid'], ['sr_results_grid'], ['pp_results_grid']]),
            save('vvb_result_reject', VVB, 'monitoring_result', 'Rejected by the VVB', [['vvb_results_grid'], ['pp_results_grid']]),
            // The verifier may be another VVB than the validator, and needs the values fixed at validation.
            grid('vvb_registered_grid', VVB, projectColumns, [source('vvb_registered_source', VVB, 'project', ['Registered'])], { title: 'Registered projects' }),
        ]),
        ...(m.documents.vvb.length ? [page('vvb_documents_page', VVB, 'Program documents', documentForms('vvb_documents', VVB, m.documents.vvb, assigned))] : []),
    ]);

    const mints = m.credits.map((c) => [
        block('switchBlock', `sr_gate_${c.key}`, SR, {
            defaultActive: false, stopPropagation: true, uiMetaData: {}, executionFlow: 'firstTrue', conditions: [{ tag: 'Condition_0', type: 'equal', value: `${c.field} > 0`, actor: '' }],
            events: [on(`sr_gate_${c.key}`, `sr_mint_${c.key}`, { output: 'Condition_0' })],
        }),
        block('mintDocumentBlock', `sr_mint_${c.key}`, SR, {
            defaultActive: false, stopPropagation: true, uiMetaData: {}, rule: c.field, tokenId: uuid(`${m.key}/token/${c.key}`), accountType: 'default', memo: '',
            events: [refresh(`sr_mint_${c.key}`, 'sr_credits_grid'), refresh(`sr_mint_${c.key}`, 'pp_credits_grid')],
        }),
    ]).flat();
    const registry = tabs('sr_main', SR, [
        accountReview('pp', 'proponent', 'Project proponents', 'pp_main'),
        accountReview('vvb', 'vvb', 'VVBs', 'vvb_main'),
        page('sr_projects_page', SR, 'Projects', [
            grid('sr_projects_grid', SR, [...projectColumns, action('Decision', 'sr_project_decide', 'sr_projects_open')], [
                source('sr_projects_open', SR, 'project', ['Validated']), source('sr_projects_closed', SR, 'project', ['Waiting for a VVB', 'Waiting for validation', ...closedProject.filter((s) => s !== 'Validated')])]),
            decide('sr_project_decide', SR, [{ name: 'Register', status: 'Registered', target: 'sr_project_check' }, { name: 'Reject', status: 'Rejected by the registry', target: 'sr_project_reject', reason: true }]),
            logic('sr_project_check', SR, m.scripts.projectCheck, null, 'sr_project_register'),
            save('sr_project_register', SR, 'project', 'Registered', [['sr_projects_grid'], ['pp_projects_grid']]),
            save('sr_project_reject', SR, 'project', 'Rejected by the registry', [['sr_projects_grid'], ['pp_projects_grid']]),
            grid('sr_estimates_grid', SR, [...m.estimateColumns.map((c) => subject(c.title, c.name)), column('Calculated', 'createDate'), view()], [source('sr_estimates_source', SR, 'estimate', null)], { title: 'Ex-ante calculations' }),
        ]),
        page('sr_results_page', SR, 'Issuance', [
            grid('sr_results_grid', SR, [...resultColumns, action('Decision', 'sr_result_decide', 'sr_results_open')], [
                source('sr_results_open', SR, 'monitoring_result', ['Verified']), source('sr_results_closed', SR, 'monitoring_result', ['Waiting for a VVB', 'Waiting for verification', ...closedResult.filter((s) => s !== 'Verified')])]),
            decide('sr_result_decide', SR, [{ name: 'Issue', status: 'Issued', target: 'sr_result_check' }, { name: 'Reject', status: 'Rejected by the registry', target: 'sr_result_reject', reason: true }]),
            logic('sr_result_check', SR, m.scripts.issueCheck, null, 'sr_result_issue', [
                source('sr_result_check_projects', SR, 'project', ['Registered']), source('sr_result_check_reports', SR, 'monitoring_report', null),
                source('sr_result_check_results', SR, 'monitoring_result', ['Waiting for a VVB', 'Waiting for verification', 'Verified', 'Issued']),
            ]),
            save('sr_result_issue', SR, 'monitoring_result', 'Issued', [...m.credits.map((c) => `sr_gate_${c.key}`), ['sr_results_grid'], ['pp_results_grid']]),
            save('sr_result_reject', SR, 'monitoring_result', 'Rejected by the registry', [['sr_results_grid'], ['pp_results_grid']]),
            ...mints,
        ]),
        ...(m.documents.pp.length || m.documents.vvb.length ? [page('sr_documents_page', SR, 'Program documents', [grid('sr_documents_grid', SR, [column('Submitted by', 'document.issuer'), column('Submitted', 'createDate'), column('Status', 'option.status'), view()], [
            source('sr_documents_pp', SR, 'pp_documents_document', null), source('sr_documents_vvb', SR, 'vvb_documents_document', null)])])] : []),
        page('sr_credits_page', SR, 'Credits', [vps('sr_credits_grid', SR, 'sr_trust_chain', false)]),
        page('sr_trust_chain_page', SR, 'Trust chain', [trustChain('sr_trust_chain', SR)]),
    ]);

    const step = (name, tag, level) => ({ name, block: tag, level });
    return {
        config: block('interfaceContainerBlock', 'root', 'ANY_ROLE', { uiMetaData: { type: 'blank' } }, [
            block('policyRolesBlock', 'choose_role', 'NO_ROLE', { uiMetaData: { title: 'Registration', description: 'Choose a role' }, roles: [PP, VVB] }),
            account('pp', PP, 'proponent', 'proponent', 'Project proponent registration', proponent),
            account('vvb', VVB, 'vvb', 'vvb', 'VVB registration', verifier),
            registry,
        ]),
        policyRoles: [PP, VVB],
        policyNavigation: [
            { role: 'NO_ROLE', steps: [step('Choose a role', 'choose_role', 1)] },
            { role: PP, steps: [step('Registration', 'pp_register', 1), step('Projects', 'pp_projects_page', 1), step('Monitoring', 'pp_monitoring_page', 1), ...(m.documents.pp.length ? [step('Program documents', 'pp_documents_page', 1)] : []), step('Credits', 'pp_credits_page', 1), step('Trust chain', 'pp_trust_chain_page', 1)] },
            { role: VVB, steps: [step('Registration', 'vvb_register', 1), step('Validation', 'vvb_projects_page', 1), step('Verification', 'vvb_results_page', 1), ...(m.documents.vvb.length ? [step('Program documents', 'vvb_documents_page', 1)] : [])] },
            { role: SR, steps: [step('Project proponents', 'sr_pp_page', 1), step('VVBs', 'sr_vvb_page', 1), step('Projects', 'sr_projects_page', 1), step('Issuance', 'sr_results_page', 1), ...(m.documents.pp.length || m.documents.vvb.length ? [step('Program documents', 'sr_documents_page', 1)] : []), step('Credits', 'sr_credits_page', 1), step('Trust chain', 'sr_trust_chain_page', 1)] },
        ],
        policyTopics: [{ name: 'Project', description: 'Project', memoObj: 'topic', static: false, type: 'any' }],
        tokens: m.credits.map((c) => ({
            tokenId: uuid(`${m.key}/token/${c.key}`), tokenName: c.tokenName, tokenSymbol: c.tokenSymbol, tokenType: 'fungible', decimals: '0', initialSupply: '0',
            changeSupply: true, enableAdmin: true, enableKYC: false, enableFreeze: false, enableWipe: true, draftToken: true,
        })),
    };
}
