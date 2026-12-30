/** Synthetic two-farm project, used by the unit tests, the reference calculation and the native Guardian run. Not real project data. */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const months = (value) => Object.fromEntries(MONTHS.map((m, n) => [m.toLowerCase(), value(n)]));
const manure = { nReductions: [0.4], vsReductions: [0.8] };
const cattle = (over = {}) => ({
    livestockType: 'Dairy cattle', b0: 0.24, weightLowerKg: 580, weightUpperKg: 620, populationOption: 'Daily stock (Eq 6)', dailyStockSum: 365000,
    vsOption: 'Option 4', vsRateKgPer1000Kg: 8.4, nexOption: 'IPCC default corrected for weight', nexDefaultKg: 100, defaultWeightKg: 600, developedCountryValues: false, ...over,
});
const swine = (over = {}) => ({
    livestockType: 'Market swine', b0: 0.45, weightLowerKg: 58, weightUpperKg: 62, populationOption: 'Animals present (Eq 7)', daysAlive: 150, animalsPresent: 7300,
    vsOption: 'Option 3', weightMonitored: true, vsRateKgPer1000Kg: 6, defaultWeightKg: 50, nexOption: 'National or regional value', nexValueKg: 12, developedCountryValues: false, ...over,
});
const projectSystems = () => [
    { systemName: 'Covered digester', systemType: 'Anaerobic digester', manureFraction: 1, efN2oDirect: 0.0006, fGasMs: 0.05 },
    { systemName: 'Aerobic pond', systemType: 'Aerobic', precedingSystem: 'Covered digester', manureFraction: 1, precedingVsReductions: [0.6], precedingNReductions: [0.1], efN2oDirect: 0.005, fGasMs: 0.2, aerobicVsFraction: 0.5, sludgeStorage: 'Liquid or slurry, or pit storage below animal confinements, 1 month' },
];
const farmActivity = (id, temperature, livestock) => ({
    farmId: id, annualTemperatureC: temperature, livestock, projectSystems: projectSystems(), projectLand: structuredClone(manure),
});
export function activity() {
    return {
        operationalDays: 365,
        farms: [farmActivity('F1', 18, [cattle(), swine()]), farmActivity('F2', 8, [cattle({ dailyStockSum: 146000 })])],
        digester: {
            biogasProducedM3: 900000, methaneFraction: 0.6, digesterType: 'Steel, lined concrete or fibreglass digester with gas holder',
            electricity: { option: 'Metered consumption', consumptionMwh: 120, gridEmissionFactor: 0.5, tdLosses: 0.1 },
            liquidDigestateStorage: 'Two-stage digester', solidDigestateDisposal: 'None', digestateDestination: 'Aerobic pond, then own fields', compostingLeakageTCo2e: 0,
        },
        biogasFlared: true, flare: { biogasM3: 100000, efficiencyOption: 'TOOL06 enclosed flare default (90%)' },
        otherEnergy: { excludesDigester: true, electricity: { option: 'Rated capacity x 8760 h', ratedCapacityMw: 0.005, gridEmissionFactor: 0.5, tdLosses: 0.1 }, fuels: [{ fuelType: 'Diesel', quantity: 1000, co2Coefficient: 0.00268 }] },
        manureTransported: true, transport: [{ route: 'F2 to plant', freightT: 5000, returnDistanceKm: 30, vehicleClass: 'Heavy vehicle' }],
        displacedEnergy: { electricityMwh: 1200, electricityEmissionFactor: 0.5, tdLosses: 0.1, heat: [{ equipment: 'Boiler', heatTj: 2, fuelEmissionFactor: 56.1, baselineEfficiency: 0.9 }] },
    };
}
export function project() {
    const baselineSystems = () => [
        { systemName: 'Uncovered anaerobic lagoon', systemType: 'Uncovered anaerobic lagoon', manureFraction: 0.8, efN2oDirect: 0, fGasMs: 0.35 },
        { systemName: 'Solid storage', systemType: 'Solid storage', manureFraction: 0.2, efN2oDirect: 0.01, fGasMs: 0.3 },
        { systemName: 'Second lagoon', systemType: 'Uncovered anaerobic lagoon', precedingSystem: 'Uncovered anaerobic lagoon', manureFraction: 0.8, precedingVsReductions: [0.7], precedingNReductions: [0.3], efN2oDirect: 0, fGasMs: 0.35 },
    ];
    const farm = (farmId, farmName, latitude) => ({ farmId, farmName, ownerAgreement: 'Contract 2025/01', latitude, longitude: -1.1, climate: { elevationM: 90, precipitationMm: 650, precipitationToPet: 1.2, frostDays: 40, source: 'Annex 5' }, baselineSystems: baselineSystems(), baselineLand: { nReductions: [0.3, 0.2], vsReductions: [0.7, 0.5] } });
    return {
        projectName: 'Synthetic manure project', projectDescription: 'Synthetic data for testing', programTemplate: 'VCS', country: 'United Kingdom', proponentName: 'Example Ltd', proponentEmail: 'example@example.org',
        projectStartDate: '2025-01-01', creditingPeriodStart: '2025-01-01', creditingPeriodEnd: '2031-12-31', baselineDiagram: 'Annex 1', awmsDiagram: 'Annex 1',
        applicability: {
            confinedLivestock: true, noDischargeToWater: true, lagoonDepthAtLeast1m: true, temperatureAbove5C: true, retentionAtLeast12Months: true, noLeakageToGroundwater: true,
            noCoDigestion: true, storageAtMost45Days: true, allBiogasUsedOrFlared: true, creditsClaimedByAwmsEntity: true, toolConditionsMet: true, evidence: 'Annex 2',
        },
        baselineScenario: { facilityType: 'Existing', manureScenario: 'Uncovered anaerobic lagoon', electricityScenario: 'E3', heatScenario: 'H4', additionalityDemonstrated: true, additionalityStatement: 'Annex 3' },
        parameters: { gwpCh4: 28, gwpN2o: 265, n2oOption: 'Option 1: nitrogen excretion', efN2oIndirect: 0.01, ef1: 0.01, ef4: 0.01, ef5: 0.011, fLeach: 0.24, fGasm: 0.21 },
        parameterSources: 'Annex 4',
        farms: [farm('F1', 'North farm', 52.6), farm('F2', 'South farm', 52.5)], exAnteActivity: activity(),
    };
}
export function report() {
    const a = activity();
    a.farms.forEach((f) => {
        const mean = f.annualTemperatureC; delete f.annualTemperatureC;
        f.monthlyTemperatures = months((n) => mean + (n % 2 ? 3 : -3));
        f.livestock.forEach((l) => {
            const stock = l.dailyStockSum; const days = l.daysAlive * l.animalsPresent;
            if (stock === undefined) { l.monthlyAnimals = months(() => days / 12 / 30); l.monthlyDaysAlive = months(() => 30); } else { l.monthlyStock = months(() => stock / 12); }
            delete l.dailyStockSum; delete l.daysAlive; delete l.animalsPresent;
            if (l.weightMonitored) { l.weightSampling = { ageClasses: 3, samplesPerClassAndMonth: 1, procedure: 'Annex 6' }; }
        });
    });
    a.farms.forEach((f) => { f.inspection = { carriedOut: true, inspectionDate: '2025-06-01', inspector: 'A. Inspector', findings: 'None' }; });
    a.biogasDestroyed = { burntM3: 850000, methaneFraction: 0.6 };
    a.biogasFlowPoints = 4;
    const record = (parameter, frequency, meter) => ({ parameter, frequency, method: 'Annex 7', records: 'Archive A', ...(meter ? { calibrationDate: '2025-01-15' } : {}) });
    a.measurements = [
        record('T, ambient temperature', 'Monthly'), record('nd_y, operational days', 'Daily'), record('MS%_j, manure per project system', 'Annually'), record('N_AA,LT, daily stock of animals', 'Daily'),
        record('N_p,LT and N_da,LT, animals present and days alive', 'Monthly'), record('B_0,LT, methane producing potential', 'Annually'), record('W_site,LT, average animal weight', 'Monthly'),
        record('F_Aer, volatile solids to aerobic treatment', 'Annually'), record('V_f, biogas flow', 'Continuous', true), record('BG_burnt,y, biogas flared or combusted', 'Continuous', true), record('w_CH4,y, methane in the biogas', 'Continuous'),
        record('EG_d,y, electricity generated with biogas', 'Annually'), record('HG_PJ,k,y, heat generated with biogas', 'Daily'),
    ];
    return { periodStart: '2025-01-01', periodEnd: '2025-12-31', activity: a };
}
const altered = (make, change) => { const d = make(); change(d); return d; };
/** Documents that the policy must refuse; message: part of the reason. Used by the unit tests and the native run. */
export const invalidProjects = [
    { label: 'applicability of the tools', message: 'paragraph 4', document: altered(project, (p) => { p.applicability.toolConditionsMet = false; }) },
    { label: 'developed-country values without their conditions', message: 'Annex I Party', document: altered(project, (p) => { p.exAnteActivity.farms[0].livestock[0].developedCountryValues = true; }) },
    { label: 'Greenfield without the lagoon design', message: 'lagoon design options', document: altered(project, (p) => { p.baselineScenario.facilityType = 'Greenfield'; p.farms.forEach((f) => f.baselineSystems.splice(1, 1)); }) },
    { label: 'system that is not in table 10.17', message: 'not a valid option', document: altered(project, (p) => { p.farms[0].baselineSystems[1].systemType = 'Other'; }) },
    { label: 'no climate data', message: 'climate data', document: altered(project, (p) => { delete p.farms[0].climate; }) },
    { label: 'applicability condition not met', message: 'applicability conditions', document: altered(project, (p) => { p.applicability.noCoDigestion = false; }) },
    { label: 'additionality not demonstrated', message: 'additionality', document: altered(project, (p) => { p.baselineScenario.additionalityDemonstrated = false; }) },
    { label: 'temperature of 5 C', message: 'higher than 5 C', document: altered(project, (p) => { p.exAnteActivity.farms[1].annualTemperatureC = 5; }) },
    { label: 'stage without its preceding system', message: 'names no preceding system', document: altered(project, (p) => { delete p.farms[0].baselineSystems[2].precedingSystem; }) },
    { label: 'project manure left out', message: 'must add up to 1', document: altered(project, (p) => { p.exAnteActivity.farms[0].projectSystems[0].manureFraction = 0.5; p.exAnteActivity.farms[0].projectSystems[1].manureFraction = 0.5; }) },
    { label: 'digester without digester data', message: 'digester data', document: altered(project, (p) => { delete p.exAnteActivity.digester; delete p.exAnteActivity.flare; p.exAnteActivity.biogasFlared = false; }) },
    { label: 'digester energy counted twice', message: 'overlap', document: altered(project, (p) => { p.exAnteActivity.otherEnergy.excludesDigester = false; }) },
    { label: 'displaced electricity outside E3 to E5', message: 'E3, E4 or E5', document: altered(project, (p) => { p.baselineScenario.electricityScenario = 'E1'; }) },
];
const measured = (parameter, change) => altered(report, (r) => { change(r.activity.measurements.find((m) => m.parameter.startsWith(parameter))); });
export const invalidReports = [
    { label: 'biogas flow recorded monthly', message: 'at least: Continuous', document: measured('V_f', (m) => { m.frequency = 'Monthly'; }) },
    { label: 'daily stock counted monthly', message: 'at least: Daily', document: measured('N_AA', (m) => { m.frequency = 'Monthly'; }) },
    { label: 'flow meter without calibration', message: 'calibration date', document: measured('BG_burnt', (m) => { delete m.calibrationDate; }) },
    { label: 'parameter without a measurement record', message: 'no record of how', document: altered(report, (r) => { r.activity.measurements.shift(); }) },
    { label: 'eleven months of temperature', message: 'T, December', document: altered(report, (r) => { delete r.activity.farms[0].monthlyTemperatures.december; }) },
    { label: 'no monthly animal records', message: 'each of the 12 months', document: altered(report, (r) => { delete r.activity.farms[0].livestock[0].monthlyStock; }) },
    { label: 'more days alive than the month has', message: '<= 31', document: altered(report, (r) => { r.activity.farms[0].livestock[1].monthlyDaysAlive.june = 150; }) },
    { label: 'weight sampled in two age categories', message: 'age classes', document: altered(report, (r) => { r.activity.farms[0].livestock[1].weightSampling.ageClasses = 2; }) },
    { label: 'biogas flow measured at two points', message: 'four points', document: altered(report, (r) => { r.activity.biogasFlowPoints = 2; }) },
    { label: 'more methane burnt than produced', message: 'exceeds the methane produced', document: altered(report, (r) => { r.activity.biogasDestroyed.burntM3 = 5000000; }) },
    { label: 'no on-site inspection', message: 'inspection', document: altered(report, (r) => { r.activity.farms[0].inspection.carriedOut = false; }) },
    { label: 'period of six months', message: 'exactly one year', document: altered(report, (r) => { r.periodEnd = '2025-06-30'; }) },
    { label: 'period in the future', message: 'has not ended', document: altered(report, (r) => { r.periodStart = '2030-01-01'; r.periodEnd = '2030-12-31'; }) },
    { label: 'farm that was not validated', message: 'not part of the validated project', document: altered(report, (r) => { r.activity.farms[1].farmId = 'F9'; }) },
];
