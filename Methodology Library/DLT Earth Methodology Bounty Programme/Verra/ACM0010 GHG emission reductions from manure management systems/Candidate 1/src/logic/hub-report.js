/** Verra Project Hub mapping of the monitoring results listed in the parent grid (dataTransformationAddon). */
(function calc() {
    const rows = (documents || []).map(function (d) {
        const r = d.document.credentialSubject[0];
        return {
            id: r.id, projectId: r.projectId, methodologyTemplate: 'ACM0010', monitoringPeriod: { startDate: r.periodStart, endDate: r.periodEnd },
            status: (d.option && d.option.status) || 'Draft', verifierId: d.assignedTo || null,
            baselineEmissions: r.baselineTotal, projectEmissions: r.projectTotal, leakageEmissions: r.leakageTotal, methaneDestroyed: r.methaneDestroyed,
            emissionReductions: r.emissionReductions, creditsToIssue: r.creditsToIssue, monitoredParameters: r.activity,
        };
    });
    return done(rows.length ? rows : null);
})();
