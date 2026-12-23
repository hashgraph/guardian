/**
 * Formulas of the math blocks. The calculation library resolves the inputs of each species, stratum, parcel and year;
 * these blocks calculate the net benefits from them, so that an auditor can follow the result in Guardian.
 * Each formula: [name, equation, output field, LaTeX]. Each variable: [name, field of the document, meaning].
 */
const v = (name) => `\\mathrm{${name}}`;
const max = (a, b) => `\\mathrm{Max}\\left(${a},${b}\\right)`;
const min = (a, b) => `\\mathrm{Min}\\left(${a},${b}\\right)`;
const factors = [['LFme', 'leakageFactor', 'LF_ME (section 8.3.2)'], ['Uded', 'uncertaintyDeduction', 'Uncertainty deduction: 0 up to 0.15, U_total above (section 8.5)']];
/** Deductions reduce a gain and never a loss. */
const less = (x, factor) => `${max('0', v(x))}\\times${factor}+${min('0', v(x))}`;
const net = (er, cr) => [
    ['ERgross', 'Eq 40, before leakage and uncertainty', null, `${v('Cfuel')}-${min('0', v('Cbsl'))}+${min('0', v('Cprj'))}`],
    ['CRgross', 'Eq 41, before uncertainty', null, `${max('0', v('Cprj'))}-${max('0', v('Cbsl'))}`],
    ['ERt', 'Eq 40', er, less('ERgross', `\\left(1-${v('LFme')}\\right)\\times\\left(1-${v('Uded')}\\right)`)],
    ['CRt', 'Eq 41', cr, less('CRgross', `\\left(1-${v('Uded')}\\right)`)],
];
export const math = {
    estimate: {
        variables: [['Cfuel', 'fuelTotal', 'C_FUEL (Eq 12)'], ['Cbsl', 'baselineTotal', 'Net change in the baseline (Eqs 23 to 28)'], ['Cprj', 'projectTotal', 'Net change in the project (Eq 38)'], ...factors],
        formulas: net('emissionReductions', 'removals'),
    },
    result: {
        variables: [
            ['Cfuel', 'fuelCumulative', 'C_FUEL to t* (Eq 12)'], ['Cbsl', 'baselineCumulative', 'Net change in the baseline to t* (Eqs 23 to 28)'], ['Cprj', 'projectCumulative', 'Net change in the project to t* (Eq 39)'], ...factors,
            ['growthP', 'growthPeriod', 'Forest growth in the period (Eq 32)'], ['fireP', 'firePeriod', 'Fire (Eq 33)'], ['otherP', 'otherDisturbancePeriod', 'Other natural disturbance (Eq 35)'], ['illegalP', 'illegalLoggingPeriod', 'Illegal logging (Eqs 36 and 37)'],
            ['BuER', 'bufferReductionsCumulative', 'Bu_ER,t* (Eq 44)'], ['BuCR', 'bufferRemovalsCumulative', 'Bu_CR,t* (Eq 43)'],
        ],
        formulas: [
            ['Pperiod', 'Eq 38, over the years of the period', 'projectPeriod', `${v('growthP')}-\\left(${v('fireP')}+${v('otherP')}+${v('illegalP')}\\right)`],
            ...net('reductionsCumulative', 'removalsCumulative'),
            ['VCUer', 'Eq 46', 'vcuReductionsCumulative', `${v('ERt')}-${v('BuER')}`],
            ['VCUcr', 'Eq 45', 'vcuRemovalsCumulative', `${v('CRt')}-${v('BuCR')}`],
        ],
    },
};
