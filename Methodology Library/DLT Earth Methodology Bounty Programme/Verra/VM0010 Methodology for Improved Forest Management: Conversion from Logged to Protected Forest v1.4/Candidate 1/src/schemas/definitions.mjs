import { bool, choice, date, group, integer, many, number, schema, text } from '../tools/schema.mjs';

const opt = (help) => ({ optional: true, ...(help ? { help } : {}) });
const frac = (help) => ({ help: `Fraction between 0 and 1. ${help}` });

const applicability = schema('applicability', 'Applicability and eligibility', 'Section 4, with the corrections of 4 September 2026', [
    bool('plannedSelectiveLogging', 'The baseline is planned selective logging'), bool('offtakeFromInventory', 'The allowable offtake is estimated as timber volume with forest inventory methods'),
    bool('boundariesDocumented', 'The boundaries of the forest land are defined and documented'), bool('toolConditionsMet', 'The applicability conditions of the VCS and CDM tools are met'),
    bool('noPlantedForest', 'The project area has no planted forest'), bool('noHarvestInProject', 'The project has no commercial harvest or activity that degrades the forest'),
    bool('noConversionToPlantation', 'The baseline has no conversion to managed plantations'), bool('noWetlandOrPeatland', 'The project is not in wetlands or peatlands'),
    bool('legalRightToHarvest', 'The legal right to harvest existed before the project', { help: 'Section 4.1' }), bool('intentToHarvest', 'The intent to harvest is demonstrated', { help: 'Section 4.1' }),
    text('evidence', 'Evidence', { help: 'Where the evidence for each condition can be found' }),
]);
const baselineScenario = schema('baseline-scenario', 'Baseline scenario and additionality', 'Sections 6 and 7', [
    choice('scenario', 'Baseline scenario', ['Historical', 'Common practice']),
    number('yearsOfRecords', 'Years of historical records', opt('Historical baseline: at least 5')), bool('surpassesLegalRequirements', 'Records show that the management surpasses the legal requirements', opt('Historical baseline')),
    bool('surpassesFinancialBarriers', 'Records show that the management surpasses the financial barriers', opt('Historical baseline')),
    text('harvestPlan', 'Timber harvest plan', { help: 'Reference to the plan and schedule of section 6.2, Box 1' }),
    bool('additionalityDemonstrated', 'Additionality is demonstrated with VT0001'), text('additionalityStatement', 'Summary of the additionality demonstration'),
]);
const parameters = schema('parameters', 'General parameters', 'Fixed at validation', [
    integer('creditingYears', 'Crediting period', { unit: 'years' }), number('gwpCh4', 'GWP_CH4', { unit: 't CO2e/t CH4', help: '28, VCS Standard v5.0 section 3.14.4' }),
    number('residualDamageFactor', 'F_RSD|BSL', { help: 'Eq 6, section 9.1' }), choice('countryType', 'Host country', ['Developed country', 'Developing country'], { help: 'Sets the wood waste fraction WW' }),
    choice('forestRegion', 'Forest region', ['Boreal', 'Temperate', 'Tropical'], { help: 'Sets the oxidized fraction OF of the wood products' }),
]);
const species = schema('species', 'Tree species or species group', 'Species j', [
    text('speciesId', 'Species ID'), text('speciesName', 'Name'), number('bcefR', 'BCEF_R', { unit: 't d.m./m3', help: 'Direct value, or BEF_R x D (section 9.1)' }),
    number('woodDensity', 'D_j', { unit: 't d.m./m3' }), number('carbonFraction', 'CF_j', { unit: 't C/t d.m.' }), text('allometricEquation', 'f_j(X,Y...)', { help: 'Allometric equation used for the permanent sample plots' }),
]);
const woodProduct = schema('wood-product', 'Wood product class', 'Class k and its share of the extracted timber', [
    choice('productClass', 'Class', ['Sawnwood', 'Wood-based panels', 'Other industrial roundwood', 'Paper and paperboard', 'Other']), number('share', 'Share of the extracted timber', frac('The shares of a stratum add up to 1')),
    number('shortLivedFraction', 'SLF', opt('Only for class Other; the published value is used for the other classes')), number('oxidizedFraction', 'OF', opt('Only for class Other')),
]);
const stratum = schema('stratum', 'Stratum', 'Stratum i', [
    text('stratumId', 'Stratum ID'), text('stratumName', 'Name'), number('areaHa', 'Area', { unit: 'ha' }), number('regrowthTcPerHaYr', 'RGR_i', { unit: 't C/ha/yr' }),
    number('merchantableShare', 'PMP_i', { unit: '%', help: 'Merchantable biomass as a proportion of the aboveground tree biomass' }),
    number('combustionFactor', 'COMF_i', { help: 'Eq 33' }), number('ch4GPerKg', 'G_g,i for CH4', { unit: 'g/kg d.m.', help: 'Eq 33' }), many('woodProducts', 'Wood products', woodProduct),
]);
const inventoryTree = schema('inventory-tree', 'Inventory tree', 'Merchantable volume of a tree', [text('speciesId', 'Species ID'), number('volumeM3', 'V_l,j,i,sp', { unit: 'm3' })]);
const inventoryPlot = schema('inventory-plot', 'Inventory plot', 'Sample plot of the forest inventory (Eqs 1 and 2)', [
    text('plotId', 'Plot ID'), text('stratumId', 'Stratum ID'), number('areaHa', 'A_sp', { unit: 'ha' }), many('trees', 'Trees', inventoryTree),
]);
const volume = schema('harvest-volume', 'Harvest volume', 'Volumes of the timber harvest plan', [
    text('stratumId', 'Stratum ID'), text('speciesId', 'Species ID'), number('extractedM3PerHa', 'V_EX,j,i|BSL', { unit: 'm3/ha' }),
    number('infrastructureExtractedM3PerHa', 'V_EX,INF,j,i|BSL', { unit: 'm3/ha', help: '0 when infrastructure is not accounted for' }), number('infrastructureNotExtractedM3PerHa', 'V_notEX,INF,j,i|BSL', { unit: 'm3/ha' }),
]);
const parcelArea = schema('parcel-area', 'Harvested area', 'Area of a stratum in the parcel', [text('stratumId', 'Stratum ID'), number('areaHa', 'A_i,p', { unit: 'ha' })]);
const parcel = schema('parcel', 'Land parcel', 'Parcel p of the harvest schedule', [text('parcelId', 'Parcel ID'), integer('harvestYear', 'Year of harvest', { help: 'Project year, the first year is 1' }), many('areas', 'Areas', parcelArea)]);
const ef = number('fuelEmissionFactor', 'EF_FUEL', { unit: 't CO2e/kl' });
const machinery = schema('machinery', 'Harvesting or hauling', 'Eqs 13 and 14', [number('fuelKlPerM3', 'Fuel consumption', { unit: 'kl/m3' }), ef]);
const transport = schema('log-transport', 'Log transport', 'Eqs 15 to 17', [
    number('truckCapacityM3', 'CAP_TRUCK', { unit: 'm3/truck' }), number('distanceKm', 'KM_TRANSPORT', { unit: 'km' }), number('vehicleKmPerKl', 'EFF_VEHICLE', { unit: 'km/kl' }), ef,
]);
const processing = schema('processing', 'Timber processing', 'Eqs 18 to 21. Exclude electricity generated from mill residues', [
    bool('plantInProjectArea', 'The processing plant is in the project area'), choice('source', 'Electricity source', ['Grid', 'On-site generator']), number('demandKwhPerM3', 'E_DEMAND', { unit: 'kWh/m3' }), number('gridEmissionFactor', 'EF_ELECTRICITY', { unit: 't CO2e/kWh', ...opt('Grid') }),
    number('generatorKlPerKwh', 'FC_GENERATOR / PR_GENERATOR', { unit: 'kl/kWh', ...opt('Generator: consumption at the load of Eq 20 divided by the power rating, from the chart of the generator') }),
    number('fuelEmissionFactor', 'EF_FUEL', { unit: 't CO2e/kl', ...opt('Generator') }),
]);
const fossilFuel = schema('fossil-fuel', 'Fossil fuel in the baseline', 'Section 8.1.4. Omitting a source is conservative', [
    bool('significanceTested', 'The emissions are significant according to the CDM significance tool', { help: 'Section 5.4' }), group('harvesting', 'Harvesting', machinery, opt()), group('hauling', 'Log hauling', machinery, opt()), group('transport', 'Log transport', transport, opt()), group('processing', 'Timber processing', processing, opt()),
]);
const marketLeakage = schema('market-leakage', 'Market leakage', 'Section 8.3.2, Box 2', [
    bool('noNewConcessions', 'No new concessions are being assigned in the country'), bool('noVolumeIncrease', 'The extracted volume of the existing concessions cannot increase'), bool('noIllegalLogging', 'Illegal logging is absent or de minimis in the country'),
    number('merchantableShareForestType', 'PML_FT', { unit: '%', ...opt('Mean over the forest types where the harvest would be displaced. Required unless the three conditions are met') }), text('source', 'Data source'),
]);
const activityShifting = schema('activity-shifting', 'Activity-shifting leakage', 'Section 8.3.1', [
    bool('controlsOtherLand', 'The proponent controls other land in the country'), bool('documentationProvided', 'Location, area, land use and management plans of the other land are provided', opt('Required when the proponent controls other land')),
    bool('shiftingDetected', 'Management plans or land use of the other land changed as a result of the project', opt('Required when the proponent controls other land')), text('evidence', 'Evidence'),
]);
const half = (name, title, help) => number(name, title, frac(`Half-width of the 95% confidence interval divided by the estimate. ${help || ''}`));
const baselineUncertainty = schema('baseline-uncertainty', 'Baseline uncertainty', 'Section 8.5. The policy weights each value with the size of the calculated component', [
    half('deadWood', 'Dead wood'), half('woodProducts', 'Harvested wood products'), half('regrowth', 'Regrowth'), half('fossilFuel', 'Fossil fuel', 'Enter 0 when fuel is not included'),
]);
const projectUncertaintyExAnte = schema('project-uncertainty-estimate', 'Expected project uncertainty', 'Section 8.5', [half('growth', 'Growth'), half('disturbance', 'Disturbance and illegal logging')]);
const projectUncertainty = schema('project-uncertainty', 'Project uncertainty', 'Section 8.5. The policy weights each value with the size of the calculated component', [
    half('growth', 'Growth'), half('disturbance', 'Fire and other natural disturbance', 'Enter 0 when none occurred'), half('illegalLogging', 'Illegal logging', 'Enter 0 when there is none'),
]);
const growth = schema('expected-growth', 'Expected growth', 'Ex-ante estimate per stratum', [text('stratumId', 'Stratum ID'), number('growthTcPerHaYr', 'Growth of the trees the baseline would harvest', { unit: 't C/ha/yr' })]);
const initialTree = schema('initial-tree', 'Sample tree at the project start', 'Tree that the baseline would harvest', [text('treeId', 'Tree ID'), text('speciesId', 'Species ID'), number('dbhCm', 'DBH', { unit: 'cm' }), number('biomassT', 'Biomass', { unit: 't d.m.', help: 'f_j(X,Y...) at the project start' })]);
const initialPlot = schema('initial-plot', 'Permanent sample plot at the project start', 'Section 8.2.1', [text('plotId', 'Plot ID'), text('stratumId', 'Stratum ID'), number('areaHa', 'A_sp', { unit: 'ha' }), many('trees', 'Trees', initialTree)]);
const exAnte = schema('ex-ante', 'Ex-ante estimates', 'Assumptions for the project scenario', [
    many('growth', 'Expected growth', growth), number('annualDisturbanceTCo2e', 'Expected emissions of natural disturbance and illegal logging', { unit: 't CO2e/yr' }),
    group('baselineUncertainty', 'Baseline uncertainty', baselineUncertainty), group('projectUncertainty', 'Project uncertainty', projectUncertaintyExAnte), number('nonPermanenceRiskPct', 'Non-permanence risk rating', { unit: '%', help: 'At least 12, at most 60' }),
]);
/** The policy issues VCUs, so every option includes the VCS Program; CCB and SD VISta are added to it. */
export const PROGRAMS = ['VCS', 'VCS + CCB', 'VCS + SD VISta'];
const project = schema('project', 'VM0010 project', 'Project submitted for validation', [
    text('projectName', 'Project name'), text('projectDescription', 'Summary'), choice('programTemplate', 'Program', PROGRAMS, { help: 'Decides which program documents apply' }),
    text('country', 'Country'), text('proponentName', 'Project proponent'), text('proponentEmail', 'Contact e-mail'), text('website', 'Website', opt()), date('projectStartDate', 'Project start date'),
    date('baselineValidUntil', 'Baseline valid until', { help: 'Date of the next baseline reassessment. Monitoring reports after this date are not accepted. VCS Version 5: every 5 years for new registrations from 2027' }),
    date('inventoryDate', 'Date of the forest inventory', { help: 'At most 10 years before the project start, or validated by limited sampling (section 8.1.1)' }), bool('inventoryValidatedBySampling', 'An older inventory was validated by limited sampling', opt()), number('projectAreaHa', 'Project area', { unit: 'ha', help: 'Equal to the sum of the strata' }),
    text('parameterSources', 'Sources of the parameters', { help: 'Data source of each value and the reason for its selection, following the order of preference of section 9.1' }),
    number('latitude', 'Latitude'), number('longitude', 'Longitude'), text('boundaryReference', 'Project boundary', { help: 'Reference to the geodetic coordinates of the project area, strata and parcels' }),
    group('applicability', 'Applicability and eligibility', applicability), group('baselineScenario', 'Baseline scenario and additionality', baselineScenario), group('parameters', 'General parameters', parameters),
    many('species', 'Species', species), many('strata', 'Strata', stratum), many('inventoryPlots', 'Forest inventory', inventoryPlot), many('samplePlots', 'Permanent sample plots at the project start', initialPlot, { help: 'At least one for each stratum of the harvest plan. Monitoring uses the same plots and trees' }), many('harvestVolumes', 'Harvest volumes', volume), many('parcels', 'Land parcels', parcel),
    group('fossilFuel', 'Fossil fuel in the baseline', fossilFuel, opt()), group('marketLeakage', 'Market leakage', marketLeakage), group('activityShifting', 'Activity-shifting leakage', activityShifting), group('exAnte', 'Ex-ante estimates', exAnte),
], { root: true });

const sampleTree = schema('sample-tree', 'Sample tree', 'Tree that the baseline would harvest', [
    text('treeId', 'Tree ID'), text('speciesId', 'Species ID'), number('dbhStartCm', 'DBH at the start', { unit: 'cm' }), number('dbhEndCm', 'DBH at the end', { unit: 'cm', help: '0 when the tree died' }), number('biomassStartT', 'Biomass at the start', { unit: 't d.m.', help: 'f_j(X,Y...) at t1' }), number('biomassEndT', 'Biomass at the end', { unit: 't d.m.', help: 'f_j(X,Y...) at t2, 0 when the tree died' }),
]);
const samplePlot = schema('sample-plot', 'Permanent sample plot', 'Eqs 29 to 31', [text('plotId', 'Plot ID'), text('stratumId', 'Stratum ID'), number('areaHa', 'A_sp', { unit: 'ha' }), many('trees', 'Trees', sampleTree)]);
const event = schema('disturbance', 'Natural disturbance', 'Disturbed area in the period', [text('stratumId', 'Stratum ID'), date('eventDate', 'Date'), number('areaHa', 'Area', { unit: 'ha' }), text('evidence', 'Evidence')]);
const illegalStratum = schema('illegal-logging-stratum', 'Sampled buffer', 'Eq 37', [
    text('stratumId', 'Stratum ID'), number('bufferAreaHa', 'A_DIST_IL,i', { unit: 'ha' }), number('sampledAreaHa', 'AP_i', { unit: 'ha', help: 'At least 3% of the buffer area' }), number('removedTCo2e', 'C_DIST_IL,i,t', { unit: 't CO2e', help: 'Carbon of the trees removed from the sample plots' }),
]);
const appraisal = schema('appraisal', 'Participatory rural appraisal', 'Section 9.3', [date('praDate', 'Date'), number('positivePct', 'Interviews that report illegal logging', { unit: '%', help: 'From 10% field sampling is required' }), text('reference', 'Report')]);
const sampling = schema('field-sampling', 'Field sampling', 'Section 8.2.2.2, option B', [date('samplingDate', 'Date'), text('reference', 'Report')]);
const illegalLogging = schema('illegal-logging', 'Illegal logging', 'Section 8.2.2.2', [
    many('appraisals', 'Participatory rural appraisals', appraisal, { help: 'Repeated every 2 years' }), choice('assessment', 'Result', ['PRA: no potential for illegal logging', 'Limited sampling: not significant', 'Systematic sampling']),
    many('samplings', 'Field samplings', sampling, opt('Required for limited and systematic sampling, repeated every 5 years')), number('transectSharePct', 'Buffer area covered by the transects', { unit: '%', ...opt('Limited sampling: at least 1') }),
    text('evidence', 'Evidence'), many('strata', 'Systematic sampling', illegalStratum, opt('One entry for each stratum, with a buffer area of 0 when it has none')),
]);
const monitoredShare = schema('monitored-share', 'Merchantable biomass share', 'Section 9.3', [text('stratumId', 'Stratum ID'), number('merchantableShare', 'PMP_i', { unit: '%' }), text('source', 'Source')]);
const activity = schema('activity', 'Monitored data', 'Section 9.2', [
    many('samplePlots', 'Permanent sample plots', samplePlot), many('merchantableShares', 'PMP_i', monitoredShare, opt('Monitored at each verification. Required unless market leakage is excluded')),
    bool('firesOccurred', 'Fires occurred in the period'), many('fires', 'Fires', event, opt()), bool('otherDisturbancesOccurred', 'Other natural disturbances occurred in the period'), many('otherDisturbances', 'Other natural disturbances', event, opt()), group('illegalLogging', 'Illegal logging', illegalLogging),
    group('activityShifting', 'Activity-shifting leakage', activityShifting), group('baselineUncertainty', 'Baseline uncertainty', baselineUncertainty), group('projectUncertainty', 'Project uncertainty', projectUncertainty),
    number('nonPermanenceRiskPct', 'Non-permanence risk rating', { unit: '%', help: 'At least 12, at most 60' }), text('riskReport', 'Non-permanence risk report'),
]);
const reportFields = [date('periodStart', 'Monitoring period start'), date('periodEnd', 'Monitoring period end', { help: '1 to 10 whole project years that have ended' }), group('activity', 'Monitored data', activity)];
const report = schema('report', 'VM0010 monitoring report', 'Data monitored in one period', reportFields, { root: true });

const t = { unit: 't CO2e' }; const c = { unit: 't C/ha' };
const stratumResult = schema('stratum-result', 'Stratum result', 'Stocks per stratum', [
    text('stratumId', 'Stratum ID'), number('harvestedCarbon', 'C_HB,i|BSL (Eq 3)', c), number('extractedCarbon', 'C_EX,i|BSL (Eq 8)', c), number('slashCarbon', 'C_DWSLASH,i|BSL (Eq 5)', c),
    number('emittedAtHarvest', 'C_WP0,i|BSL (Eq 9)', c), number('retiredProducts', 'C_WP100,i|BSL (Eq 11)', c), number('loggingAreaHa', 'A_i, logging area', { unit: 'ha' }),
]);
const yearResult = schema('year-result', 'Annual estimate', 'Estimate per project year', [
    integer('projectYear', 'Project year'), number('baselineChange', 'C_NET|BSL,t (Eqs 23 to 28)', t), number('projectChange', 'C_NET,t|PRJ (Eq 38)', t), number('fuelEmissions', 'C_FUEL', t),
    number('cumulativeReductions', 'ER_t* (Eq 40)', t), number('cumulativeRemovals', 'CR_t* (Eq 41)', t), number('cumulativeVcuReductions', 'VCU_ER,t* (Eq 46)', t), number('cumulativeVcuRemovals', 'VCU_CR,t* (Eq 45)', t),
]);
const estimate = schema('estimate', 'VM0010 ex-ante calculation', 'Calculated by the policy from the project', [
    text('projectName', 'Project'), text('projectId', 'Project ID'), number('baselineTotal', 'Net change in the baseline', t), number('projectTotal', 'Net change in the project', t), number('fuelTotal', 'C_FUEL (Eq 12)', t), number('leakageFactor', 'LF_ME'),
    number('totalUncertainty', 'U_total (Eq 42)'), number('uncertaintyDeduction', 'Uncertainty deduction'), number('emissionReductions', 'ER (Eq 40)', t), number('removals', 'CR (Eq 41)', t), number('estimatedVcus', 'Estimated VCUs', t),
    many('years', 'Project years', yearResult), many('strata', 'Strata', stratumResult),
], { root: true });
const result = schema('result', 'VM0010 monitoring result', 'Monitored data and the emission reductions and removals the policy calculated from them', [
    text('projectId', 'Project ID'), text('reportId', 'Report ID'),
    ...reportFields, integer('projectYearStart', 'Completed project years at the start'), integer('projectYearEnd', 't*, completed project years at the end'),
    number('baselinePeriod', 'Net change in the baseline in the period (Eq 28)', t), number('fuelPeriod', 'C_FUEL in the period (Eq 12)', t), number('growthPeriod', 'Forest growth in the period (Eq 32)', t), number('firePeriod', 'Fire (Eq 33)', t),
    number('otherDisturbancePeriod', 'Other natural disturbance (Eq 35)', t), number('illegalLoggingPeriod', 'Illegal logging (Eqs 36 and 37)', t), number('projectPeriod', 'Net change in the project in the period (Eq 38)', t),
    number('baselineCumulative', 'C_NET|BSL to t*', t), number('projectCumulative', 'C_NET|PRJ to t* (Eq 39)', t), number('fuelCumulative', 'C_FUEL to t*', t), number('reductionsBase', 'Reductions to t* before leakage and deductions, without fuel', t), number('removalsBase', 'Removals to t* before deductions', t), number('leakageFactor', 'LF_ME'), number('totalUncertainty', 'U_total (Eq 42)'),
    number('uncertaintyDeduction', 'Uncertainty deduction'), number('reductionsCumulative', 'ER_t* (Eq 40)', t), number('removalsCumulative', 'CR_t* (Eq 41)', t), number('bufferReductionsCumulative', 'Bu_ER,t* (Eq 44)', t), number('bufferRemovalsCumulative', 'Bu_CR,t* (Eq 43)', t),
    number('vcuReductionsCumulative', 'VCU_ER,t* (Eq 46)', t), number('vcuRemovalsCumulative', 'VCU_CR,t* (Eq 45)', t), number('emissionReductions', 'Reductions of the period, after the buffer', t), number('removals', 'Removals of the period, after the buffer', t),
    integer('creditsReductions', 'Reduction credits to issue'), integer('creditsRemovals', 'Removal credits to issue'), integer('creditsToIssue', 'Credits to issue'), integer('issuedInExcess', 'Credits issued above the present entitlement', { help: 'Above 0 after a loss: nothing is issued until it is recovered, and the VCS rules for reversals apply' }), integer('issuedReductions', 'Reduction credits since the project start'),
    integer('issuedRemovals', 'Removal credits since the project start'), many('strata', 'Strata', stratumResult),
], { root: true });
const organisation = (key, name, extra = []) => schema(key, name, name, [text('organizationName', 'Organisation'), text('contactName', 'Contact person'), text('email', 'E-mail'), text('country', 'Country'), ...extra], { root: true });
export const roots = [
    organisation('proponent', 'Project proponent'), organisation('vvb', 'Validation and verification body', [text('accreditation', 'Accreditation', { help: 'Accreditation body and number' }), text('sectoralScopes', 'Sectoral scopes', { help: 'VM0010 needs scope 14, AFOLU' })]),
    project, estimate, report, result,
];
