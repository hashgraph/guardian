/** Verra Project Hub mapping of the projects listed in the parent grid (dataTransformationAddon). */
(function calc() {
    function endOfCrediting(p) {
        const d = new Date(p.projectStartDate);
        d.setUTCFullYear(d.getUTCFullYear() + p.parameters.creditingYears);
        d.setUTCDate(d.getUTCDate() - 1);
        return d.toISOString().slice(0, 10);
    }
    const rows = (documents || []).map(function (d) {
        const p = d.document.credentialSubject[0];
        const ccb = p.programTemplate === 'VCS + CCB';
        return {
            id: p.id, projectNumber: null, accountId: '', standardTemplate: p.programTemplate, standardTemplateName: p.programTemplate,
            methodologyTemplate: 'VM0010', methodologyTemplateTitle: 'VM0010 Improved Forest Management: Conversion from Logged to Protected Forest, v1.4',
            projectName: p.projectName, projectDescription: p.projectDescription, website: p.website || null,
            projectSubmissionStatus: (d.option && d.option.status) || 'Draft', estimatedProjectStartDate: p.projectStartDate,
            creditPeriod: { startDate: p.projectStartDate, endDate: endOfCrediting(p) }, projectType: '14',
            locations: [{ name: p.projectName, country: p.country, latitude: p.latitude, longitude: p.longitude }],
            projectProponents: [p.proponentName], projectProponentsWithDetails: [{ name: p.proponentName, email: p.proponentEmail }],
            vcs: { afoluActivities: ['IFM'], projectValidatorId: d.assignedTo || null, additionalProjectTypes: [], earlyAction: null },
            ccb: ccb ? { ccbStandard: 'v3.0', projectValidatorId: d.assignedTo || null, distinctions: [], ccbVerifierList: [] } : null,
            sdVista: p.programTemplate === 'VCS + SD VISta' ? { projectValidatorId: d.assignedTo || null } : null,
            calculationInputs: { parameters: p.parameters, species: p.species, strata: p.strata, harvestVolumes: p.harvestVolumes, parcels: p.parcels, exAnte: p.exAnte },
        };
    });
    return done(rows.length ? rows : null);
})();
