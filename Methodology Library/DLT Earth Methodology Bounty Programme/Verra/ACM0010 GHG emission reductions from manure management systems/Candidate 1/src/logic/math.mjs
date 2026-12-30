/**
 * Formulas of the math blocks. The calculation library resolves the inputs of each farm, stage and livestock type;
 * these blocks calculate the totals of the methodology from them, so that an auditor can follow the result in Guardian.
 * Each formula: [name, equation, output field, LaTeX]. Each variable: [name, field of the document, meaning].
 */
const terms = [
    ['farmCh', 'farmResults.baselineCh4', 'BE_CH4,y of each farm (Eq 2)'], ['farmBn', 'farmResults.baselineN2o', 'BE_N2O,y of each farm (Eq 8)'],
    ['farmAer', 'farmResults.projectAerobic', 'PE_Aer,y of each farm (Eqs 14 and 15)'], ['farmPn', 'farmResults.projectN2o', 'PE_N2O,y of each farm (Eq 16)'],
    ['BEec', 'baselineElectricity', 'BE_EC,y (Eq 11)'], ['BEhg', 'baselineHeat', 'BE_HG,y (Eq 12)'],
    ['PEad', 'projectDigester', 'PE_AD,y (TOOL14)'], ['PEen', 'projectEnergy', 'PE_EC/FC,y (Eq 21)'], ['PEfl', 'projectFlare', 'PE_flare,y'], ['PEtr', 'projectTransport', 'PE_TR,y (TOOL12)'],
    ['PEun', 'projectUnchanged', 'Methane of manure left in baseline systems'],
    ['LEbn', 'leakageN2oBaseline', 'LE_BL,N2O,y (Eq 23)'], ['LEpn', 'leakageN2oProject', 'LE_PJ,N2O,y (Eq 27)'], ['LEbc', 'leakageCh4Baseline', 'LE_BL,CH4,y (Eq 31)'], ['LEpc', 'leakageCh4Project', 'LE_PJ,CH4,y (Eq 32)'],
    ['LEad', 'leakageDigester', 'LE_AD,y (TOOL14)'],
];
const v = (name) => `\\mathrm{${name}}`;
const total = (list) => `\\sum_{n=1}^{\\mathrm{Length}\\left(${v(list)}\\right)}\\mathrm{At}\\left(${v(list)},n\\right)`;
const max = (a, b) => `\\mathrm{Max}\\left(${a},${b}\\right)`;
const min = (a, b) => `\\mathrm{Min}\\left(${a},${b}\\right)`;
const sums = [
    ['BEch', 'Eq 2, sum over the farms', 'baselineCh4', total('farmCh')],
    ['BEno', 'Eq 8, sum over the farms', 'baselineN2o', total('farmBn')],
    ['PEae', 'Eq 14, sum over the farms', 'projectAerobic', total('farmAer')],
    ['PEno', 'Eq 16, sum over the farms', 'projectN2o', total('farmPn')],
    ['BEy', 'Eq 1', 'baselineTotal', `${v('BEch')}+${v('BEno')}+${v('BEec')}+${v('BEhg')}`],
    ['PEy', 'Eq 13', 'projectTotal', `${v('PEad')}+${v('PEae')}+${v('PEno')}+${v('PEen')}+${v('PEfl')}+${v('PEtr')}+${v('PEun')}`],
    ['LEy', 'Eq 22, N2O and CH4 limited to zero separately', 'leakageTotal', `${max('0', `${v('LEpn')}-${v('LEbn')}`)}+${max('0', `${v('LEpc')}-${v('LEbc')}`)}+${v('LEad')}`],
];
export const math = {
    estimate: { variables: terms, formulas: [...sums, ['ERy', 'Eq 33', 'emissionReductions', `${v('BEy')}-${v('PEy')}-${v('LEy')}`]] },
    result: {
        variables: [...terms, ['BGburnt', 'activity.biogasDestroyed.burntM3', 'BG_burnt,y'], ['wCH', 'activity.biogasDestroyed.methaneFraction', 'w_CH4,y']],
        formulas: [
            ...sums,
            ['MDy', 'Eq 35, with D_CH4 = 0.00067 t/m3 and GWP_CH4 = 28', 'methaneDestroyed', `${v('BGburnt')}\\times${v('wCH')}\\times0.00067\\times28`],
            ['termBE', 'Eq 34, first term', 'baselineTerm', `${v('BEch')}-${v('PEy')}-${v('LEy')}`],
            ['termMD', 'Eq 34, second term', 'methaneDestroyedTerm', `${v('MDy')}-${v('PEy')}-${v('LEy')}`],
            ['ERy', 'Eq 34', 'emissionReductions', min(v('termBE'), v('termMD'))],
        ],
    },
};
