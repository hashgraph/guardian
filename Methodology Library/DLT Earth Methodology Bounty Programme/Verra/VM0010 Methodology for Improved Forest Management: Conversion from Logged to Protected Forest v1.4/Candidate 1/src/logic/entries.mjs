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
    out.ref = report.ref;
    out.periodStart = report.periodStart;
    out.periodEnd = report.periodEnd;
    out.activity = report.activity;
    done(out);
})();
`,
};
