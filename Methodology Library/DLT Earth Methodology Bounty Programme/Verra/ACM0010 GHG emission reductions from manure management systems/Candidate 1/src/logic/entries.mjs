/** Entry points of the customLogicBlocks. Each script is the shared library followed by one of these. */
export const entries = {
    projectCheck: `
ACM0010.exAnte(documents[0].document.credentialSubject[0]);
done(documents[0]);
`,
    projectCalculate: `
(function () {
    const pd = documents[0].document.credentialSubject[0];
    const out = ACM0010.exAnte(pd);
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
        project = found.filter(function (s) { return s.farms; })[0];
        const replaced = found.filter(function (s) { return s.activity && s.projectId === undefined; })[0];
        id = replaced ? replaced.ref : undefined;
    }
    if (!project) { throw new Error('ACM0010: the monitoring report does not refer to a registered project'); }
    linked.forEach(function (l) {
        const s = l.subject;
        if (s.projectId === project.id && s.creditsToIssue !== undefined && s.periodStart <= report.periodEnd && report.periodStart <= s.periodEnd) {
            throw new Error('ACM0010: the period overlaps with the monitoring result of ' + s.periodStart + ' to ' + s.periodEnd);
        }
    });
    return project;
}
`,
    reportCheck: `
(function () {
    const report = documents[0].document.credentialSubject[0];
    ACM0010.exPost(monitoringContext(report), report);
    done(documents[0]);
})();
`,
    reportCalculate: `
(function () {
    const report = documents[0].document.credentialSubject[0];
    const project = monitoringContext(report);
    const out = ACM0010.exPost(project, report);
    out.projectId = project.id;
    out.ref = report.ref;
    out.periodStart = report.periodStart;
    out.periodEnd = report.periodEnd;
    out.activity = report.activity;
    done(out);
})();
`,
};
