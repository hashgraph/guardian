/** Synthetic project with 2 strata, 4 species and 3 parcels. Used by the unit tests, the reference calculation and the native Guardian run. Not real project data. */
export const expectedMints = 2;
const dbh = (start, from, to) => Math.round(start * (to / from) ** (1 / 2.5) * 100) / 100;
export const vvbExtra = { sectoralScopes: '14' };
const baselineUncertainty = { deadWood: 0.1, woodProducts: 0.12, regrowth: 0.15, fossilFuel: 0.05 };
export function project() {
    const sp = (speciesId, bcefR, woodDensity) => ({ speciesId, speciesName: `Species ${speciesId}`, bcefR, woodDensity, carbonFraction: 0.47, allometricEquation: 'Chave et al. 2014' });
    const plot = (plotId, stratumId, trees) => ({ plotId, stratumId, areaHa: 0.5, trees: trees.map(([speciesId, volumeM3]) => ({ speciesId, volumeM3 })) });
    const vol = (stratumId, speciesId, a, b, c) => ({ stratumId, speciesId, extractedM3PerHa: a, infrastructureExtractedM3PerHa: b, infrastructureNotExtractedM3PerHa: c });
    return {
        projectName: 'Synthetic forest project', projectDescription: 'Synthetic data for testing', programTemplate: 'VCS', country: 'Example', proponentName: 'Example Ltd', proponentEmail: 'example@example.org',
        projectStartDate: '2022-01-01', baselineValidUntil: '2031-12-31', inventoryDate: '2020-06-01', projectAreaHa: 1200, parameterSources: 'Annex 7', latitude: 1.5, longitude: 15.2, boundaryReference: 'Annex 1',
        applicability: {
            plannedSelectiveLogging: true, offtakeFromInventory: true, boundariesDocumented: true, toolConditionsMet: true, noPlantedForest: true, noHarvestInProject: true, noConversionToPlantation: true,
            noWetlandOrPeatland: true, legalRightToHarvest: true, intentToHarvest: true, evidence: 'Annex 2',
        },
        baselineScenario: { scenario: 'Historical', yearsOfRecords: 8, surpassesLegalRequirements: true, surpassesFinancialBarriers: true, harvestPlan: 'Annex 3', additionalityDemonstrated: true, additionalityStatement: 'Annex 4' },
        parameters: { creditingYears: 30, gwpCh4: 28, residualDamageFactor: 1.74, countryType: 'Developing country', forestRegion: 'Tropical' },
        species: [sp('SP1', 1.0, 0.6), sp('SP2', 1.1, 0.7), sp('SP3', 0.9, 0.55), sp('SP4', 1.2, 0.65)],
        strata: [
            { stratumId: 'S1', stratumName: 'Dense forest', areaHa: 800, regrowthTcPerHaYr: 0.8, merchantableShare: 30, combustionFactor: 0.45, ch4GPerKg: 6.8, woodProducts: [{ productClass: 'Sawnwood', share: 0.7 }, { productClass: 'Wood-based panels', share: 0.3 }] },
            { stratumId: 'S2', stratumName: 'Open forest', areaHa: 400, regrowthTcPerHaYr: 0.6, merchantableShare: 20, combustionFactor: 0.45, ch4GPerKg: 6.8, woodProducts: [{ productClass: 'Sawnwood', share: 0.9 }, { productClass: 'Other', share: 0.1, shortLivedFraction: 0.3, oxidizedFraction: 0.9 }] },
        ],
        inventoryPlots: [
            plot('I1', 'S1', [['SP1', 12], ['SP1', 8], ['SP2', 9], ['SP3', 7]]), plot('I2', 'S1', [['SP1', 15], ['SP2', 11], ['SP3', 5]]),
            plot('I3', 'S2', [['SP1', 6], ['SP4', 10]]), plot('I4', 'S2', [['SP1', 8], ['SP4', 6]]),
        ],
        harvestVolumes: [vol('S1', 'SP1', 18, 1, 0.5), vol('S1', 'SP2', 10, 0.5, 0.5), vol('S1', 'SP3', 6, 0, 0.2), vol('S2', 'SP1', 8, 0.4, 0.3), vol('S2', 'SP4', 9, 0.6, 0.4)],
        parcels: [
            { parcelId: 'P1', harvestYear: 1, areas: [{ stratumId: 'S1', areaHa: 200 }] }, { parcelId: 'P2', harvestYear: 2, areas: [{ stratumId: 'S1', areaHa: 150 }, { stratumId: 'S2', areaHa: 100 }] },
            { parcelId: 'P3', harvestYear: 12, areas: [{ stratumId: 'S1', areaHa: 250 }, { stratumId: 'S2', areaHa: 200 }] },
        ],
        fossilFuel: {
            significanceTested: true,
            harvesting: { fuelKlPerM3: 0.002, fuelEmissionFactor: 2.9 }, hauling: { fuelKlPerM3: 0.003, fuelEmissionFactor: 2.9 },
            transport: { truckCapacityM3: 30, distanceKm: 80, vehicleKmPerKl: 2500, fuelEmissionFactor: 2.7 }, processing: { plantInProjectArea: true, source: 'Grid', demandKwhPerM3: 40, gridEmissionFactor: 0.0005 },
        },
        marketLeakage: { noNewConcessions: false, noVolumeIncrease: false, noIllegalLogging: false, merchantableShareForestType: 28, source: 'Annex 5' },
        activityShifting: { controlsOtherLand: true, documentationProvided: true, shiftingDetected: false, evidence: 'Annex 6' },
        samplePlots: report().activity.samplePlots.map((p) => ({ plotId: p.plotId, stratumId: p.stratumId, areaHa: p.areaHa, trees: p.trees.map((t) => ({ treeId: t.treeId, speciesId: t.speciesId, dbhCm: t.dbhStartCm, biomassT: t.biomassStartT })) })),
        exAnte: { growth: [{ stratumId: 'S1', growthTcPerHaYr: 0.9 }, { stratumId: 'S2', growthTcPerHaYr: 0.7 }], annualDisturbanceTCo2e: 50, baselineUncertainty: { ...baselineUncertainty }, projectUncertainty: { growth: 0.08, disturbance: 0.3 }, nonPermanenceRiskPct: 15 },
    };
}
export function report() {
    const plot = (plotId, stratumId, trees) => ({ plotId, stratumId, areaHa: 0.5, trees: trees.map(([speciesId, biomassStartT, biomassEndT], n) => ({ treeId: `${plotId}-${n + 1}`, speciesId, dbhStartCm: 60, dbhEndCm: dbh(60, biomassStartT, biomassEndT), biomassStartT, biomassEndT })) });
    return {
        periodStart: '2022-01-01', periodEnd: '2023-12-31',
        activity: {
            samplePlots: [plot('M1', 'S1', [['SP1', 9, 9.8], ['SP2', 7, 7.9]]), plot('M2', 'S1', [['SP1', 8, 8.7], ['SP3', 4, 4.6]]), plot('M3', 'S2', [['SP1', 5, 5.6], ['SP4', 6, 6.5]])],
            merchantableShares: [{ stratumId: 'S1', merchantableShare: 30, source: 'Annex 8' }, { stratumId: 'S2', merchantableShare: 20, source: 'Annex 8' }],
            firesOccurred: true, otherDisturbancesOccurred: true,
            fires: [{ stratumId: 'S1', eventDate: '2023-03-01', areaHa: 12, evidence: 'Annex 1' }], otherDisturbances: [{ stratumId: 'S2', eventDate: '2023-08-01', areaHa: 3, evidence: 'Annex 2' }],
            illegalLogging: { appraisals: [{ praDate: '2023-06-01', positivePct: 25, reference: 'Annex 3' }], samplings: [{ samplingDate: '2023-07-01', reference: 'Annex 3' }], assessment: 'Systematic sampling', evidence: 'Annex 3', strata: [{ stratumId: 'S1', bufferAreaHa: 100, sampledAreaHa: 4, removedTCo2e: 10 }, { stratumId: 'S2', bufferAreaHa: 0, sampledAreaHa: 0, removedTCo2e: 0 }] },
            activityShifting: { controlsOtherLand: true, documentationProvided: true, shiftingDetected: false, evidence: 'Annex 4' },
            baselineUncertainty: { ...baselineUncertainty }, projectUncertainty: { growth: 0.08, disturbance: 0.2, illegalLogging: 0.3 }, nonPermanenceRiskPct: 15, riskReport: 'Annex 5',
        },
    };
}
/** Second monitoring period; it starts with the closing stock of the first one. */
export function secondReport() {
    const r = report(); const a = r.activity;
    r.periodStart = '2024-01-01'; r.periodEnd = '2025-12-31';
    a.samplePlots.forEach((p) => p.trees.forEach((t) => { t.biomassStartT = t.biomassEndT; t.biomassEndT = Math.round(t.biomassStartT * 1080) / 1000; t.dbhStartCm = t.dbhEndCm; t.dbhEndCm = dbh(t.dbhStartCm, t.biomassStartT, t.biomassEndT); }));
    a.fires = []; a.otherDisturbances = []; a.firesOccurred = false; a.otherDisturbancesOccurred = false;
    a.illegalLogging = { appraisals: [{ praDate: '2025-06-01', positivePct: 4, reference: 'Annex 3' }], assessment: 'PRA: no potential for illegal logging', evidence: 'Annex 3' };
    return r;
}
const altered = (make, change) => { const d = make(); change(d); return d; };
/** Documents that the policy must refuse; message: part of the reason. Used by the unit tests and the native run. */
export const invalidProjects = [
    { label: 'applicability condition not met', message: 'applicability conditions', document: altered(project, (p) => { p.applicability.noPlantedForest = false; }) },
    { label: 'activity shifting detected', message: 'activity shifting was detected', document: altered(project, (p) => { p.activityShifting.shiftingDetected = true; }) },
    { label: 'harvest above the inventory', message: 'exceeds the merchantable volume', document: altered(project, (p) => { p.harvestVolumes[0].extractedM3PerHa = 500; }) },
    { label: 'wood product shares above 1', message: 'must add up to 1', document: altered(project, (p) => { p.strata[0].woodProducts[0].share = 0.9; }) },
    { label: 'parcels larger than the stratum', message: 'exceed its area', document: altered(project, (p) => { p.parcels[0].areas[0].areaHa = 5000; }) },
    { label: 'missing PML_FT', message: 'PML_FT', document: altered(project, (p) => { delete p.marketLeakage.merchantableShareForestType; }) },
    { label: 'risk rating below the minimum', message: '>= 12', document: altered(project, (p) => { p.exAnte.nonPermanenceRiskPct = 5; }) },
];
export const invalidReports = [
    { label: 'gap before the first period', message: 'must start where the previous one ended', document: altered(report, (r) => { r.periodStart = '2023-01-01'; }) },
    { label: 'period in the future', message: 'has not ended', document: altered(report, (r) => { r.periodEnd = '2029-12-31'; }) },
    { label: 'uncertainty not quantified', message: 'must always be quantified', document: altered(report, (r) => { r.activity.baselineUncertainty.deadWood = 0; }) },
    { label: 'interviews that require sampling', message: 'field sampling is required', document: altered(report, (r) => { r.activity.illegalLogging.assessment = 'PRA: no potential for illegal logging'; }) },
    { label: 'less than 3 % of the buffer sampled', message: '3 %', document: altered(report, (r) => { r.activity.illegalLogging.strata[0].sampledAreaHa = 1; }) },
    { label: 'plot listed twice', message: 'listed twice', document: altered(report, (r) => { r.activity.samplePlots[1].plotId = 'M1'; }) },
    { label: 'opening biomass changed', message: 'must start with the biomass', document: altered(report, (r) => { r.activity.samplePlots[0].trees[0].biomassStartT = 0; }) },
    { label: 'biomass grows more than DBH', message: 'more than the DBH allows', document: altered(report, (r) => { r.activity.samplePlots[0].trees[0].biomassEndT = 98; }) },
    { label: 'biomass grows without DBH', message: 'without a larger DBH', document: altered(report, (r) => { r.activity.samplePlots[0].trees[0].dbhEndCm = 60; }) },
];
