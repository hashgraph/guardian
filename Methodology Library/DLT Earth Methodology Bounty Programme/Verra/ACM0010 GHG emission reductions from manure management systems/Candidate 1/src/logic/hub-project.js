/** Verra Project Hub mapping of the projects listed in the parent grid (dataTransformationAddon). */
(function calc() {
    const rows = (documents || []).map(function (d) {
        const p = d.document.credentialSubject[0];
        const ccb = p.programTemplate === 'VCS + CCB' || p.programTemplate === 'CCB';
        return {
            id: p.id, projectNumber: null, accountId: '', standardTemplate: p.programTemplate, standardTemplateName: p.programTemplate,
            methodologyTemplate: 'ACM0010', methodologyTemplateTitle: 'ACM0010 GHG emission reductions from manure management systems, version 09.0',
            projectName: p.projectName, projectDescription: p.projectDescription, website: p.website || null,
            projectSubmissionStatus: (d.option && d.option.status) || 'Draft', estimatedProjectStartDate: p.projectStartDate,
            creditPeriod: { startDate: p.creditingPeriodStart, endDate: p.creditingPeriodEnd }, projectType: '15',
            locations: p.farms.map(function (f) { return { name: f.farmName, country: p.country, latitude: f.latitude, longitude: f.longitude }; }),
            projectProponents: [p.proponentName], projectProponentsWithDetails: [{ name: p.proponentName, email: p.proponentEmail }],
            vcs: p.programTemplate === 'CCB' ? null : { afoluActivities: [], projectValidatorId: d.assignedTo || null, additionalProjectTypes: [], earlyAction: null },
            ccb: ccb ? { ccbStandard: 'v3.0', projectValidatorId: d.assignedTo || null, distinctions: [], ccbVerifierList: [] } : null,
            sdVista: p.programTemplate === 'VCS + SD VISta' ? { projectValidatorId: d.assignedTo || null } : null,
            calculationInputs: { parameters: p.parameters, farms: p.farms, exAnteActivity: p.exAnteActivity },
        };
    });
    return done(rows.length ? rows : null);
})();
