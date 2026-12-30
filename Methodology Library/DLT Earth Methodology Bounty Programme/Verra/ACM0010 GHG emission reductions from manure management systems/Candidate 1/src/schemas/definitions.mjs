import fs from 'node:fs';
import { bool, choice, date, group, integer, many, number, numbers, schema, text } from '../tools/schema.mjs';

const opt = (help) => ({ optional: true, ...(help ? { help } : {}) });
// The options of IPCC table 10.17 and of section 6.2 come from the calculation library, so that the form cannot offer another one.
const library = new Function(`${fs.readFileSync(new URL('../logic/core.js', import.meta.url), 'utf8')}\nreturn ACM0010;`)();
const MCF_SYSTEMS = Object.keys(library.mcfTable);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const frac = (help) => ({ help: `Fraction between 0 and 1. ${help}` });

const reductionsHelp = 'One value per preceding treatment stage, from appendix 1 (use the most conservative value). Leave empty for the first stage.';

const developed = schema('developed-country', 'Conditions for developed-country values', 'Paragraph 33 and data table 21, all must be met', [
    bool('annexIGenetics', '(a) The genetic source of the livestock originates from an Annex I Party'), bool('formulatedFeed', '(b) The farm uses formulated feed rations'),
    bool('feedCanBeValidated', '(c) The use of the feed rations can be validated'), bool('similarWeights', '(d) The animal weights are more similar to the developed-country default values'),
]);
/** One field per month in one object. A list of 12 rows would give many equal rows, which Guardian cannot sign. */
const months = (key, name, description, options = {}) => schema(key, name, description, MONTHS.map((m) => number(m.toLowerCase(), m, options)));
const monthlyStock = months('monthly-stock', 'Daily stock added up per month', 'N_AA,LT: sum of the daily counts of each month, excluding dead and discarded animals (data table 41)', { unit: 'animal-days' });
const monthlyAnimals = months('monthly-animals', 'Animals present per month', 'N_p,LT (data table 28)', { unit: 'animals' });
const monthlyDaysAlive = months('monthly-days-alive', 'Days alive per month', 'N_da,LT: average days that the animals were alive in the farm in the month, at most 31 (data table 27)', { unit: 'days' });
const monthlyTemperatures = months('monthly-temperatures', 'Monthly average temperature', 'T, ambient temperature (data table 24)', { unit: 'C' });
const effluentVolume = months('effluent-volume', 'Monthly effluent volume', 'Q_EM,m (data table 44)', { unit: 'm3' });
const effluentNitrogen = months('effluent-nitrogen', 'Monthly nitrogen concentration', '[N]_EM,m, average of the weekly samples (data table 45)', { unit: 'kg N/m3' });
const weightSampling = schema('weight-sampling', 'Weight sampling', 'Data tables 29 and 42', [
    integer('ageClasses', 'Age categories', { help: 'At least three' }), integer('samplesPerClassAndMonth', 'Samples per age category and month', { help: 'At least one' }),
    text('procedure', 'Sampling procedure', { help: 'Random sampling, stratification and calculation of the 95% confidence interval' }),
]);
const livestockFields = (population, extra = []) => [
    text('livestockType', 'Livestock type (LT)', { help: 'For example Dairy cattle or Market swine' }),
    number('b0', 'B_0,LT', { unit: 'm3 CH4/kg dm', help: 'Maximum methane producing potential, data table 21. IPCC 2019 Refinement, table 10.16a, for the region of the project, or measured' }),
    number('weightLowerKg', 'Average weight, lower bound of the 95% confidence interval', { unit: 'kg', help: 'Used for baseline emissions, data tables 29 and 42. Enter the default weight in both bounds when the weight is not sampled.' }),
    number('weightUpperKg', 'Average weight, upper bound of the 95% confidence interval', { unit: 'kg', help: 'Used for project emissions' }),
    bool('weightMonitored', 'The average animal weight is monitored', opt('Required for option 3 of VS_LT,y')),
    choice('populationOption', 'Option for N_LT', ['Daily stock (Eq 6)', 'Animals present (Eq 7)']),
    ...population,
    choice('vsOption', 'Option for VS_LT,y', ['Option 1', 'Option 2', 'Option 3', 'Option 4'], { help: 'Section 5.3.1.1, in order of preference. VS_LT,y is per animal: do not enter herd totals.' }),
    number('vsDailyKg', 'Option 1: published country-specific VS', { unit: 'kg dm/animal/day', ...opt() }),
    number('grossEnergyMj', 'Option 2 and nitrogen intake: GE_LT', { unit: 'MJ/animal/day', ...opt() }),
    number('digestibleEnergyPct', 'Option 2: DE_LT', { unit: '%', ...opt() }),
    number('urinaryEnergyFraction', 'Option 2: UE', { ...opt('Fraction of GE_LT') }),
    number('ashFraction', 'Option 2: ASH', { ...opt('Fraction of the dry matter feed intake') }),
    number('energyDensityMjPerKg', 'Option 2: ED_LT', { unit: 'MJ/kg dm', ...opt('IPCC default 18.45') }),
    number('defaultWeightKg', 'Option 3 and IPCC nitrogen excretion: W_default,LT', { unit: 'kg', ...opt() }),
    number('vsRateKgPer1000Kg', 'Options 3 and 4: VS_rate,LT,y', { unit: 'kg VS/1000 kg animal/day', ...opt('2019 Refinement, table 10.13a') }),
    choice('nexOption', 'Option for NEX_LT,y', ['Nitrogen intake (Appendix 2, option 1)', 'National or regional value', 'IPCC default corrected for weight']),
    number('crudeProteinPct', 'Nitrogen intake: CP_LT,y', { unit: '%', ...opt() }),
    number('nitrogenRetentionFraction', 'Nitrogen intake: N_retention,LT,y', { ...opt('Fraction of the intake') }),
    number('nexValueKg', 'National or regional NEX_LT,y', { unit: 'kg N/animal/yr', ...opt() }),
    number('nexDefaultKg', 'NEX_IPCC,default', { unit: 'kg N/animal/yr', ...opt('2019 Refinement, table 10.19') }),
    bool('developedCountryValues', 'Developed-country values of VS_LT,y or B_0,LT are used'), group('developedCountryConditions', 'Conditions for developed-country values', developed, opt()),
    ...extra,
];
const livestock = schema('livestock', 'Livestock type', 'One defined livestock population LT of a farm', livestockFields([
    number('dailyStockSum', 'Sum over the year of the daily stock N_AA,LT', { unit: 'animal-days', ...opt('Eq 6. Excludes dead and discarded animals') }),
    number('daysAlive', 'N_da,LT', { unit: 'days', ...opt('Eq 7. Days an animal is alive in the farm') }),
    number('animalsPresent', 'N_p,LT', { unit: 'animals', ...opt('Eq 7. Animals present in the year') }),
]));
const livestockMonitored = schema('livestock-monitored', 'Livestock type, monitored', 'One defined livestock population LT of a farm in the monitoring period', livestockFields(
    [group('monthlyStock', 'N_AA,LT per month', monthlyStock, opt('Eq 6')), group('monthlyAnimals', 'N_p,LT per month', monthlyAnimals, opt('Eq 7')), group('monthlyDaysAlive', 'N_da,LT per month', monthlyDaysAlive, opt('Eq 7'))], [group('weightSampling', 'Weight sampling', weightSampling, opt('Required when the weight is monitored'))]));
const precedingHelp = 'Name of the system that the manure comes from. Leave empty for a system that receives raw manure.';
const baselineSystem = schema('baseline-system', 'Baseline manure management system', 'System j of the baseline', [
    text('systemName', 'System j'),
    choice('systemType', 'Type', MCF_SYSTEMS, { help: 'System of table 10.17 of the 2019 Refinement. The policy takes MCF_j from the table for the climate zone and the monitored temperature, and applies the interpolation and the 0.94 factor of data table 13' }),
    text('precedingSystem', 'Preceding system', opt(precedingHelp)),
    number('manureFraction', 'MS%_Bl,j', frac('Share of all the manure of the farm that enters this system')),
    numbers('precedingVsReductions', 'R_VS,n of the preceding stages', opt(reductionsHelp)),
    numbers('precedingNReductions', 'R_N,n of the preceding stages', opt(reductionsHelp)),
    number('efN2oDirect', 'EF_N2O,D,j', { unit: 'kg N2O-N/kg N' }),
    number('fGasMs', 'F_gasMS,j', frac('2019 Refinement, table 10.22')),
]);
const projectSystem = schema('project-system', 'Project manure management system', 'System j of the project', [
    text('systemName', 'System j'),
    choice('systemType', 'Type', ['Anaerobic digester', 'Aerobic', 'Digestate storage', 'Digestate storage, not anaerobic', 'Unchanged baseline system'], { help: 'The methane of digestate storage is calculated with TOOL14, its N2O with Eqs 17 and 18. Use Unchanged baseline system for manure that the project does not treat' }),
    text('precedingSystem', 'Preceding system', opt(precedingHelp)),
    number('manureFraction', 'MS%_j', frac('Share of all the manure of the farm that enters this system. The first stages add up to 1.')),
    numbers('precedingVsReductions', 'R_VS,n of the preceding stages', opt(reductionsHelp)),
    numbers('precedingNReductions', 'R_N,n of the preceding stages', opt(reductionsHelp)),
    number('efN2oDirect', 'EF_N2O,D,j', { unit: 'kg N2O-N/kg N' }),
    number('fGasMs', 'F_gasMS,j', frac('2019 Refinement, table 10.22')),
    text('baselineSystem', 'Baseline system that is unchanged', opt('Only for an unchanged baseline system: its name in the validated baseline. The policy uses the MCF_j of that system')),
    number('aerobicVsFraction', 'F_Aer', opt('Aerobic systems: fraction of the volatile solids sent to aerobic treatment')),
    choice('sludgeStorage', 'Storage of the sludge', [library.noSludge, ...MCF_SYSTEMS], opt('Aerobic systems (section 5.4.2). The policy takes MCF_sl from table 10.17, with the interpolation and the 0.94 factor of data table 20')),
]);
const baselineLand = schema('baseline-land', 'Baseline land application', 'Reductions before the treated manure is applied to land in the baseline', [
    numbers('nReductions', 'R_N,n of all treatment stages', { help: 'Eqs 24 to 26. Enter 0 for a stage without a reduction' }),
    numbers('vsReductions', 'R_VS,n of all treatment stages', { help: 'Eq 31' }),
]);
const batch = schema('disposed-batch', 'Disposed batch', 'Treated manure disposed outside the project boundary', [
    text('batchId', 'Batch'), number('massKg', 'Q_DM', { unit: 'kg' }), number('nitrogenKgPerKg', 'N_DM', { unit: 'kg N/kg' }),
]);
const projectLand = schema('project-land', 'Project land application', 'Treated manure applied to land in the project', [
    numbers('nReductions', 'R_N,n of all treatment stages', { help: 'Eqs 28 to 30. Not used when batches are measured' }),
    numbers('vsReductions', 'R_VS,n of all treatment stages', { help: 'Eq 32' }),
    bool('allBatchesListed', 'Every batch of the period is listed', opt('Required when batches are measured')),
    many('disposedBatches', 'Measured batches', batch, opt('Section 5.5.2: Q_DM x N_DM replaces the calculated nitrogen')),
]);
const inspection = schema('inspection', 'On-site inspection', 'Inspection of the farm in the monitoring period (section 6.1, paragraph 69)', [
    bool('carriedOut', 'Inspection carried out in this period'), date('inspectionDate', 'Date'), text('inspector', 'Inspector'), text('findings', 'Findings'),
]);
const effluent = schema('effluent', 'Effluent measurements', 'Option 2 for project N2O (Eqs 19 and 20)', [
    group('volumeM3', 'Q_EM,m', effluentVolume), group('nitrogenKgPerM3', '[N]_EM,m', effluentNitrogen), text('explanation', 'Explanation', opt('Required when a month has no nitrogen in the effluent')),
]);
const farmActivityFields = (temperature, animals) => [
    text('farmId', 'Farm ID', { help: 'Same ID as in the list of farms' }),
    temperature,
    many('livestock', 'Livestock', animals),
    many('projectSystems', 'Project systems', projectSystem),
    group('effluent', 'Effluent measurements', effluent, opt('Required with N2O option 2')),
    group('projectLand', 'Land application', projectLand),
];
const farmEstimate = schema('farm-estimate', 'Farm activity estimate', 'Estimated activity data of a farm for a typical year', farmActivityFields(number('annualTemperatureC', 'T, annual average ambient temperature', { unit: 'C', help: 'Data table 24' }), livestock));
const farmMonitored = schema('farm-monitored', 'Farm activity data', 'Activity data of a farm monitored in the period', [...farmActivityFields(group('monthlyTemperatures', 'T, monthly average temperature', monthlyTemperatures), livestockMonitored), group('inspection', 'On-site inspection', inspection)]);

const electricity = schema('electricity-use', 'Electricity consumption', 'TOOL05', [
    choice('option', 'Option', ['Metered consumption', 'Rated capacity x 8760 h']),
    number('consumptionMwh', 'Consumption', { unit: 'MWh/yr', ...opt() }), number('ratedCapacityMw', 'CP, rated capacity of the equipment', { unit: 'MW', ...opt() }),
    number('gridEmissionFactor', 'Emission factor', { unit: 't CO2/MWh' }), number('tdLosses', 'TDL, transmission and distribution losses', frac('')),
]);
const fuel = schema('fuel-use', 'Fossil fuel consumption', 'TOOL03', [
    text('fuelType', 'Fuel'), number('quantity', 'FC, quantity', { help: 'In the unit of the CO2 coefficient' }), number('co2Coefficient', 'COEF', { unit: 't CO2 per unit of fuel' }),
]);
const digesterSchema = schema('digester', 'Anaerobic digester', 'TOOL14 v03.0. The flare is reported separately', [
    number('biogasProducedM3', 'Biogas produced', { unit: 'm3/yr' }), number('methaneFraction', 'Methane content', frac('Measured')),
    choice('digesterType', 'Digester type', ['Steel, lined concrete or fibreglass digester with gas holder', 'UASB or floating gas holder without external water seal', 'Unlined concrete, ferrocement or brick, fixed dome, or covered lagoon', 'Unknown'], { help: 'Sets the default physical leakage' }),
    group('electricity', 'Electricity of the digester', electricity, { help: 'Enter 0 when there is none' }), many('fuels', 'Fossil fuels of the digester', fuel, opt()),
    choice('liquidDigestateStorage', 'Anaerobic storage of liquid digestate', ['None', 'Covered anaerobic lagoon', 'UASB, anaerobic filter or fluidized bed', 'Conventional digester', 'Two-stage digester']),
    choice('solidDigestateDisposal', 'Solid digestate disposed under anaerobic conditions', ['None', 'Two-phase digester', 'All other technologies']),
    text('digestateDestination', 'Destination of the digestate', { help: 'Storage, treatment and final use of the liquid and solid digestate. The verifier compares it with the two answers above' }),
    number('compostingLeakageTCo2e', 'Leakage of digestate composting (TOOL13)', { unit: 't CO2e/yr', help: 'Enter 0 when the digestate is not composted' }),
]);
const flareSchema = schema('flare', 'Flare', 'Section 5.4.5 and TOOL06', [
    number('biogasM3', 'Biogas sent to the flare', { unit: 'm3/yr', help: 'The methane content is w_CH4,y of the biogas destroyed, or that of the digester ex ante' }),
    choice('efficiencyOption', 'Destruction efficiency', ['100% within the project boundary (section 5.4.5)', 'TOOL06 enclosed flare default (90%)', 'TOOL06 open flare default (50%)', 'Measured']),
    number('measuredEfficiency', 'Measured efficiency', opt('Fraction between 0 and 1')),
]);
const otherEnergy = schema('other-energy', 'Other project energy', 'Energy not related to the digester (section 5.4.4)', [
    bool('excludesDigester', 'The consumption of the digester is not included here'), group('electricity', 'Electricity', electricity, { help: 'Enter 0 when there is none' }), many('fuels', 'Fossil fuels', fuel, opt()),
]);
const freight = schema('freight', 'Road transportation', 'TOOL12, centralized plants', [
    text('route', 'Route'), number('freightT', 'Freight', { unit: 't/yr' }), number('returnDistanceKm', 'Return trip distance', { unit: 'km' }), choice('vehicleClass', 'Vehicle class', ['Light vehicle', 'Heavy vehicle']),
]);
const heat = schema('displaced-heat', 'Displaced heat', 'Eq 12, equipment type k', [
    text('equipment', 'Equipment k'), number('heatTj', 'HG_PJ,k,y', { unit: 'TJ/yr' }), number('fuelEmissionFactor', 'EF_CO2,BL,HG,k', { unit: 't CO2/TJ', help: 'Existing facilities: the fuel with the lowest factor among those used. Greenfield: the most common fuel (section 5.3.5.1)' }), number('baselineEfficiency', 'Baseline efficiency', frac('TOOL09')),
]);
const displacedEnergy = schema('displaced-energy', 'Displaced energy', 'Electricity and heat generated with biogas (sections 5.3.3 to 5.3.5)', [
    number('electricityMwh', 'EG_d,y', { unit: 'MWh/yr', help: 'Counted only when the baseline scenario is E3, E4 or E5' }),
    number('electricityEmissionFactor', 'Baseline emission factor', { unit: 't CO2/MWh', ...opt('TOOL05') }), number('tdLosses', 'TDL', opt('Fraction between 0 and 1')),
    many('heat', 'Heat', heat, opt('Counted only when the baseline scenario is H4')),
]);
const biogas = schema('biogas-destroyed', 'Biogas flared or combusted', 'Eq 35', [
    number('burntM3', 'BG_burnt,y', { unit: 'm3', help: 'All biogas flared or combusted, converted to the reference conditions of data table 47' }), number('methaneFraction', 'w_CH4,y', frac('')),
]);
const activityFields = (farm) => [
    number('operationalDays', 'nd_y, days the treatment plant was operational', { unit: 'days' }),
    many('farms', 'Farms', farm), group('digester', 'Anaerobic digester', digesterSchema, opt('Required when a project system is an anaerobic digester')), bool('biogasFlared', 'Biogas is flared'), group('flare', 'Flare', flareSchema, opt('Required when biogas is flared')),
    group('otherEnergy', 'Other energy', otherEnergy), bool('manureTransported', 'Manure or residues are transported by road', { help: 'For example to a centralized plant' }), many('transport', 'Road transportation', freight, opt()), group('displacedEnergy', 'Displaced energy', displacedEnergy, opt()),
];
const measurement = schema('measurement', 'Measurement record', 'How a parameter of section 6.2 was monitored', [
    choice('parameter', 'Parameter', library.monitored.map((m) => m.name)), choice('frequency', 'Recording frequency', library.frequencies, { help: 'The policy refuses a frequency below the one of section 6.2' }),
    text('method', 'Instrument or method'), date('calibrationDate', 'Last calibration', opt('Required for flow meters')), text('records', 'Where the records are kept', { help: 'Kept until two years after the last crediting period (section 5.9)' }),
]);
const estimateActivity = schema('activity-estimate', 'Estimated activity data', 'Ex-ante estimate for a typical year', activityFields(farmEstimate));
const monitoredActivity = schema('activity-monitored', 'Monitored parameters', 'Parameters of section 6.2 monitored in the period', [...activityFields(farmMonitored), group('biogasDestroyed', 'Biogas flared or combusted', biogas),
    integer('biogasFlowPoints', 'Points where the biogas flow is measured', opt('Data table 31: four, or three if the pipeline has no leakage')), bool('pipelineWithoutLeakage', 'It is demonstrated that the pipeline has no leakage', opt()), text('biogasFlowExplanation', 'Explanation for fewer points', opt()),
    many('measurements', 'Measurement records', measurement, { help: 'One entry for each parameter that the report uses' }),
]);

const applicability = schema('applicability', 'Applicability conditions', 'Section 2.2, paragraph 3', [
    bool('confinedLivestock', '(a) Livestock is managed under confined conditions'), bool('noDischargeToWater', '(b) Manure is not discharged into natural water resources'),
    bool('lagoonDepthAtLeast1m', '(c) Baseline anaerobic lagoons are at least 1 m deep'), bool('temperatureAbove5C', '(d) The annual average temperature is higher than 5 C'),
    bool('retentionAtLeast12Months', '(e) Manure is retained at least 12 months in a baseline uncovered lagoon'), bool('noLeakageToGroundwater', '(f) The project systems do not leak into ground water'),
    bool('noCoDigestion', '(g) Manure is not co-digested with other organic waste'), bool('storageAtMost45Days', '(h) Manure is stored at most 45 days before treatment'),
    bool('allBiogasUsedOrFlared', '(i) All biogas is used or flared'), bool('creditsClaimedByAwmsEntity', '(j) Credits are claimed only by the entity that manages the AWMS'),
    bool('toolConditionsMet', '(Paragraph 4) The applicability conditions of the tools are met'),
    text('evidence', 'Evidence', { help: 'Where the evidence for each condition can be found. Answer yes to a condition that cannot occur in the project and explain it here.' }),
]);
const baselineScenario = schema('baseline-scenario', 'Baseline scenario and additionality', 'Section 5.2, with TOOL02', [
    choice('facilityType', 'Facility', ['Existing', 'Greenfield']), text('manureScenario', 'Baseline scenario for managing the manure', { help: 'Alternatives of table 10.17 of the 2019 Refinement that were considered, and the result of TOOL02' }),
    text('lagoonDesign', 'Lagoon design options and economic assessment', opt('Greenfield facilities (section 5.2.1.2): the design options, the IRR of each and the least-cost option; the lowest depth when the costs are comparable')),
    choice('electricityScenario', 'Baseline scenario for electricity', ['Not applicable', 'E1', 'E2', 'E3', 'E4', 'E5']), choice('heatScenario', 'Baseline scenario for heat', ['Not applicable', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7']),
    bool('additionalityDemonstrated', 'Additionality is demonstrated with TOOL02'), text('additionalityStatement', 'Summary of the additionality demonstration'),
]);
const parameters = schema('parameters', 'Data and parameters not monitored', 'Section 5.9, fixed at validation', [
    number('gwpCh4', 'GWP_CH4', { unit: 't CO2e/t CH4', help: '28, VCS Standard v5.0 section 3.14.4' }), number('gwpN2o', 'GWP_N2O', { unit: 't CO2e/t N2O', help: '265, VCS Standard v5.0 section 3.14.4' }),
    choice('n2oOption', 'Option for project N2O emissions', ['Option 1: nitrogen excretion', 'Option 2: effluent measurements'], { help: 'Kept for the whole crediting period (section 5.4.3)' }),
    number('efN2oIndirect', 'EF_N2O,ID', { unit: 'kg N2O-N/kg NH3-N and NOx-N' }), number('ef1', 'EF_1', { unit: 'kg N2O-N/kg N' }), number('ef4', 'EF_4', { unit: 'kg N2O-N/kg NH3-N and NOx-N' }),
    number('ef5', 'EF_5', { unit: 'kg N2O-N/kg N' }), number('fLeach', 'F_leach', frac('')), number('fGasm', 'F_gasm', frac('')),
]);
const climate = schema('climate', 'Climate of the site', 'Long-term averages that decide the climate zone (2019 Refinement, volume 4, figure 3A.5.2)', [
    number('elevationM', 'Elevation', { unit: 'm' }), number('precipitationMm', 'Mean annual precipitation', { unit: 'mm' }), number('precipitationToPet', 'Precipitation divided by potential evapotranspiration', { help: 'More than 1 is moist' }),
    number('frostDays', 'Frost days per year', { unit: 'days' }), text('source', 'Source of the data'),
]);
const farmFixed = schema('farm', 'Farm', 'Farm f of the project and its baseline', [
    text('farmId', 'Farm ID'), text('farmName', 'Name'), group('climate', 'Climate of the site', climate), text('ownerAgreement', 'Agreement with the farm owner', { help: 'Applicability condition (j)' }),
    number('latitude', 'Latitude'), number('longitude', 'Longitude'), many('baselineSystems', 'Baseline systems', baselineSystem), group('baselineLand', 'Baseline land application', baselineLand),
]);

/** A project under the CCB Program alone uses the CCB templates and receives no VCUs. */
export const PROGRAMS = ['VCS', 'VCS + CCB', 'CCB', 'VCS + SD VISta'];
const project = schema('project', 'ACM0010 project', 'Project submitted for validation', [
    text('projectName', 'Project name'), text('projectDescription', 'Summary'), choice('programTemplate', 'Program', PROGRAMS, { help: 'Decides which program documents apply' }),
    text('country', 'Country'), text('proponentName', 'Project proponent'), text('proponentEmail', 'Contact e-mail'), text('website', 'Website', opt()),
    date('projectStartDate', 'Project start date'), date('creditingPeriodStart', 'Crediting period start'), date('creditingPeriodEnd', 'Crediting period end'),
    text('baselineDiagram', 'Diagram of the systems before the project', { help: 'Paragraphs 12 and 70: reference to the diagram, with the fraction of volatile solids degraded before disposal' }),
    text('awmsDiagram', 'Diagram of the project systems', { help: 'Section 5.1: reference to the diagram with the treatment steps, final disposal and use of methane' }),
    group('applicability', 'Applicability conditions', applicability), group('baselineScenario', 'Baseline scenario and additionality', baselineScenario),
    group('parameters', 'Data and parameters not monitored', parameters), text('parameterSources', 'Sources of the parameters', { help: 'Data source of each default and measured value, with the reason for its selection (sections 5.9 and 6.2)' }), many('farms', 'Farms', farmFixed), group('exAnteActivity', 'Ex-ante estimate', estimateActivity),
], { root: true });
const reportFields = [date('periodStart', 'Monitoring period start'), date('periodEnd', 'Monitoring period end', { help: 'One year y' }), group('activity', 'Monitored parameters', monitoredActivity)];
const report = schema('report', 'ACM0010 monitoring report', 'Parameters monitored in one period', reportFields, { root: true });

const t = { unit: 't CO2e' };
const livestockResult = schema('livestock-result', 'Livestock result', 'Resolved quantities per livestock type', [
    text('livestockType', 'Livestock type'), number('animals', 'N_LT'), number('vsBaselineKg', 'VS_LT,y, baseline', { unit: 'kg dm/animal/yr' }), number('vsProjectKg', 'VS_LT,y, project', { unit: 'kg dm/animal/yr' }),
    number('nexBaselineKg', 'NEX_LT,y, baseline', { unit: 'kg N/animal/yr' }), number('nexProjectKg', 'NEX_LT,y, project', { unit: 'kg N/animal/yr' }),
]);
const farmResult = schema('farm-result', 'Farm result', 'Emissions per farm', [
    text('farmId', 'Farm ID'), number('baselineCh4', 'BE_CH4,y', t), number('baselineN2o', 'BE_N2O,y', t), number('projectAerobic', 'PE_Aer,y', t), number('projectN2o', 'PE_N2O,y', t),
    number('landNitrogenShare', 'Nitrogen applied to land / nitrogen excreted in the project'), number('effluentNitrogenShare', 'Nitrogen measured in the effluent / nitrogen excreted in the project', opt('Option 2 for project N2O')), many('livestockResults', 'Livestock', livestockResult),
]);
const resultFields = [
    number('baselineCh4', 'BE_CH4,y (Eq 2)', t), number('baselineN2o', 'BE_N2O,y (Eq 8)', t), number('baselineElectricity', 'BE_EC,y', t), number('baselineHeat', 'BE_HG,y (Eq 12)', t), number('baselineTotal', 'BE_y (Eq 1)', t),
    number('projectDigester', 'PE_AD,y (TOOL14)', t), number('projectAerobic', 'PE_Aer,y (Eq 14)', t), number('projectSludge', 'PE_Sl,y (Eq 15), included in PE_Aer,y', t), number('projectN2o', 'PE_N2O,y (Eq 16)', t),
    number('projectEnergy', 'PE_EC/FC,y (Eq 21)', t), number('projectFlare', 'PE_flare,y', t), number('projectTransport', 'PE_TR,y (TOOL12)', t), number('projectUnchanged', 'Methane of manure left in baseline systems', t), number('projectTotal', 'PE_y (Eq 13)', t),
    number('leakageN2oBaseline', 'LE_BL,N2O,y (Eq 23)', t), number('leakageN2oProject', 'LE_PJ,N2O,y (Eq 27)', t), number('leakageCh4Baseline', 'LE_BL,CH4,y (Eq 31)', t), number('leakageCh4Project', 'LE_PJ,CH4,y (Eq 32)', t),
    number('leakageDigester', 'LE_AD,y (TOOL14)', t), number('leakageTotal', 'LE_y (Eq 22)', t),
];
const estimate = schema('estimate', 'ACM0010 ex-ante calculation', 'Calculated by the policy from the project', [
    text('projectName', 'Project'), text('projectId', 'Project ID'), ...resultFields, number('emissionReductions', 'ER_y (Eq 33)', t), many('farmResults', 'Farms', farmResult),
], { root: true });
const result = schema('result', 'ACM0010 monitoring result', 'Monitored parameters and the emission reductions the policy calculated from them', [
    text('projectId', 'Project ID'), text('reportId', 'Report ID'),
    ...reportFields, ...resultFields, number('methaneDestroyed', 'MD_y (Eq 35)', t), number('baselineTerm', 'BE_CH4,ex post - PE_y,ex post - LE_y', t), number('methaneDestroyedTerm', 'MD_y - PE_y - LE_y', t),
    number('emissionReductions', 'ER_y,ex post (Eq 34)', t), integer('creditsToIssue', 'Credits to issue', { help: 'ER_y,ex post rounded down, 0 when negative' }), many('farmResults', 'Farms', farmResult),
], { root: true });
const organisation = (key, name, extra = []) => schema(key, name, name, [
    text('organizationName', 'Organisation'), text('contactName', 'Contact person'), text('email', 'E-mail'), text('country', 'Country'), ...extra,
], { root: true });
export const roots = [
    organisation('proponent', 'Project proponent'),
    organisation('vvb', 'Validation and verification body', [text('accreditation', 'Accreditation', { help: 'Accreditation body and number' }), text('sectoralScopes', 'Sectoral scopes', { help: 'ACM0010 needs scopes 13 and 15' })]),
    project, estimate, report, result,
];
