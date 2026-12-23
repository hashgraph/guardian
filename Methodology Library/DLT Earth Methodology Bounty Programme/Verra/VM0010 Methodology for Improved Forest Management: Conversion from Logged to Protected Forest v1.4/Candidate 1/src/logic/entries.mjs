/** Entry points of the customLogicBlocks. Each script is the shared library followed by one of these. */
export const entries = {
    projectCheck: `
VM0010.exAnte(documents[0].document.credentialSubject[0]);
done(documents[0]);
`,
    projectCalculate: `
(function () {
    const pd = documents[0].document.credentialSubject[0];
    const out = VM0010.exAnte(pd);
    out.projectName = pd.projectName;
    out.projectId = pd.id;
    out.ref = pd.id;
    done(out);
})();
`,
    monitoringContext: `
function monitoringContext(report) {
    const linked = sources.map(function (s) { return { status: (s.option || {}).status, subject: s.document.credentialSubject[0] }; });
    const find = function (id) { return linked.filter(function (s) { return s.subject.id === id; }).map(function (s) { return s.subject; }); };
    // A corrected report refers to the report that it replaces, and that one to the project.
    let id = report.ref; let project;
    for (let step = 0; step < 100 && id && !project; step++) {
        const found = find(id);
        project = found.filter(function (s) { return s.harvestVolumes; })[0];
        const replaced = found.filter(function (s) { return s.activity && s.projectId === undefined; })[0];
        id = replaced ? replaced.ref : undefined;
    }
    if (!project) { throw new Error('VM0010: the monitoring report does not refer to a registered project'); }
    const earlier = linked.filter(function (s) { return s.subject.projectId === project.id && s.subject.projectYearEnd !== undefined; });
    if (earlier.some(function (s) { return s.status !== 'Issued'; })) { throw new Error('VM0010: an earlier monitoring result of this project is still under review'); }
    earlier.sort(function (a, b) { return b.subject.projectYearEnd - a.subject.projectYearEnd; });
    return { project: project, previous: earlier.length ? earlier[0].subject : null };
}
`,
    reportCheck: `
(function () {
    const report = documents[0].document.credentialSubject[0];
    const context = monitoringContext(report);
    VM0010.exPost(context.project, report, context.previous);
    done(documents[0]);
})();
`,
    reportCalculate: `
(function () {
    const report = documents[0].document.credentialSubject[0];
    const context = monitoringContext(report);
    const out = VM0010.exPost(context.project, report, context.previous);
    out.projectId = context.project.id;
    out.reportId = report.id;
    out.ref = report.ref;
    out.periodStart = report.periodStart;
    out.periodEnd = report.periodEnd;
    out.activity = report.activity;
    done(out);
})();
`,
    /**
     * Before issuance the policy checks again what it checked at submission: another result can have been stored in the
     * meantime, and a document can reach a block through the API without the screens.
     */
    issueCheck: `
(function () {
    const result = documents[0].document.credentialSubject[0];
    const same = function (a, b) {
        if (a && b && typeof a === 'object' && typeof b === 'object') {
            const keys = function (o) { return Object.keys(o).filter(function (k) { return ['@context', 'type', 'id', 'policyId', 'ref', 'guardianVersion'].indexOf(k) === -1; }); };
            const k = keys(a); return k.length === keys(b).length && k.every(function (x) { return same(a[x], b[x]); });
        }
        return a === b;
    };
    const all = sources.map(function (s) { return { status: (s.option || {}).status, type: s.type, subject: s.document.credentialSubject[0] }; });
    const project = all.filter(function (s) { return s.subject.id === result.projectId && s.subject.harvestVolumes; })[0];
    if (!project) { throw new Error('VM0010: the result does not belong to a registered project'); }
    const results = all.filter(function (s) { return s.subject.projectId === result.projectId && s.subject.creditsToIssue !== undefined; });
    if (!results.some(function (s) { return s.subject.id === result.id && s.status === 'Verified'; })) { throw new Error('VM0010: the result has not been verified'); }
    const report = all.filter(function (s) { return s.subject.id === result.reportId && s.subject.projectId === undefined && s.subject.activity; })[0];
    if (!report || !same(report.subject.activity, result.activity) || report.subject.periodStart !== result.periodStart || report.subject.periodEnd !== result.periodEnd) { throw new Error('VM0010: the result does not agree with the submitted report'); }
    const others = results.filter(function (s) { return s.subject.id !== result.id; });
    if (others.some(function (s) { return s.status !== 'Issued'; })) { throw new Error('VM0010: another result of this project is still under review'); }
    others.sort(function (a, b) { return b.subject.projectYearEnd - a.subject.projectYearEnd; });
    const again = VM0010.exPost(project.subject, report.subject, others.length ? others[0].subject : null);
    if (['creditsReductions', 'creditsRemovals', 'creditsToIssue', 'issuedReductions', 'issuedRemovals'].some(function (k) { return again[k] !== result[k]; })) { throw new Error('VM0010: the credits do not agree with a new calculation'); }
    done(documents[0]);
})();
`,
};
