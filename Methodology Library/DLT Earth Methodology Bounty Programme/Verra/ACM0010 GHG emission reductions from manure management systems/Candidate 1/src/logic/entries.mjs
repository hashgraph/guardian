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
    out.ref = pd.id;
    done(out);
})();
`,
    monitoringContext: `
function monitoringContext(report) {
    const subjects = sources.map(function (s) { return s.document.credentialSubject[0]; });
    const project = subjects.filter(function (s) { return s.id === report.ref && s.farms; })[0];
    if (!project) { throw new Error('ACM0010: the monitoring report does not refer to a registered project'); }
    subjects.forEach(function (s) {
        if (s.ref === report.ref && s.periodStart && s.creditsToIssue !== undefined && s.periodStart <= report.periodEnd && report.periodStart <= s.periodEnd) {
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
    const out = ACM0010.exPost(monitoringContext(report), report);
    out.ref = report.ref;
    out.periodStart = report.periodStart;
    out.periodEnd = report.periodEnd;
    out.activity = report.activity;
    done(out);
})();
`,
};
