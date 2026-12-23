/** Verra Project Hub mapping of the monitoring results listed in the parent grid (dataTransformationAddon). */
(function calc() {
    const rows = (documents || []).map(function (d) {
        const r = d.document.credentialSubject[0];
        return {
            id: r.id, projectId: r.projectId, methodologyTemplate: 'VM0010', monitoringPeriod: { startDate: r.periodStart, endDate: r.periodEnd },
            status: (d.option && d.option.status) || 'Draft', verifierId: d.assignedTo || null,
            baselineChange: r.baselinePeriod, projectChange: r.projectPeriod, leakageFactor: r.leakageFactor, uncertaintyDeduction: r.uncertaintyDeduction,
            emissionReductions: r.emissionReductions, removals: r.removals, creditsReductions: r.creditsReductions, creditsRemovals: r.creditsRemovals, monitoredParameters: r.activity,
        };
    });
    return done(rows.length ? rows : null);
})();
