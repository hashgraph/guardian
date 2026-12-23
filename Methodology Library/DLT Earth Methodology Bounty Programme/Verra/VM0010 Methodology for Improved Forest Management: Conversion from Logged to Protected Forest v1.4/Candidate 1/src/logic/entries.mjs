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
    out.ref = pd.id;
    done(out);
})();
`,
    monitoringContext: `
function monitoringContext(report) {
    const linked = sources.map(function (s) { return { status: (s.option || {}).status, subject: s.document.credentialSubject[0] }; });
    const project = linked.filter(function (s) { return s.subject.id === report.ref && s.subject.harvestVolumes; })[0];
    if (!project) { throw new Error('VM0010: the monitoring report does not refer to a registered project'); }
    const earlier = linked.filter(function (s) { return s.subject.ref === report.ref && s.subject.projectYearEnd !== undefined; });
    if (earlier.some(function (s) { return s.status !== 'Issued'; })) { throw new Error('VM0010: an earlier monitoring result of this project is still under review'); }
    earlier.sort(function (a, b) { return b.subject.projectYearEnd - a.subject.projectYearEnd; });
    return { project: project.subject, previous: earlier.length ? earlier[0].subject : null };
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
    out.ref = report.ref;
    out.periodStart = report.periodStart;
    out.periodEnd = report.periodEnd;
    out.activity = report.activity;
    done(out);
})();
`,
};
