/** Calculation of ACM0010: reviewer cases, independent reference, refusals and general properties. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as fixture from './fixture.mjs';
import { library as ACM0010, plain, root } from './helpers.mjs';

const near = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${actual} instead of ${expected}`);
const cents = (actual, expected) => near(actual, expected, 0.006 / Math.max(1, Math.abs(expected)));
const changed = (make, change) => { const d = make(); change(d); return d; };
const total = 1000; // t CO2e = m3 CH4 x 0.00067 x 28

/** One farm and one livestock type: the inputs of the review. vs: kg dm per animal and year. */
function single({ animals = total, vs = 1000, systems, nd = 365, extra = {} }) {
    return changed(fixture.project, (p) => {
        const a = p.exAnteActivity; p.farms = [p.farms[0]]; a.farms = [a.farms[0]]; a.operationalDays = nd;
        a.farms[0].livestock = [{ livestockType: 'Dairy cattle', b0: 0.24, weightLowerKg: 600, weightUpperKg: 600, populationOption: 'Daily stock (Eq 6)', dailyStockSum: animals * 365, vsOption: 'Option 1', vsDailyKg: vs / nd, nexOption: 'National or regional value', nexValueKg: 100, developedCountryValues: false, ...extra }];
        if (systems) { p.farms[0].baselineSystems = systems; }
    });
}
const LAGOON = 'Uncovered anaerobic lagoon'; const SOLID = 'Solid storage';
// The review used an MCF of 0.70 for the lagoon, which is not a value of table 10.17. The site is warm temperate moist: 0.73.
const reviewed = (tCo2e) => tCo2e / 0.7 * 0.73;
const system = (systemName, systemType, manureFraction, extra = {}) => ({ systemName, systemType, manureFraction, efN2oDirect: 0.005, fGasMs: 0.2, ...extra });

test('review 3: VS_LT,y is per animal in every equation, LE_BL,CH4 is 3,286.75 t for 1,000 animals of 730 kg', () => {
    const p = single({ vs: 730, systems: [system('Lagoon', LAGOON, 1)] });
    near(ACM0010.exAnte(p).farmResults[0].livestockResults[0].vsBaselineKg, 730);
    cents(ACM0010.exAnte(p).leakageCh4Baseline / (0.3 * 0.5), 3286.75); // without the land reductions of 0.7 and 0.5
});
test('review 4: option 4 gives 5,797.83 t before the 0.94 factor, whatever other data the entry has', () => {
    const extra = { vsOption: 'Option 4', vsRateKgPer1000Kg: 8.4, vsDailyKg: 2, defaultWeightKg: 600 };
    cents(ACM0010.exAnte(single({ systems: [system('Lagoon', LAGOON, 1)], extra })).baselineCh4 / 0.94, reviewed(5797.83));
});
test('review 5: PE_N2O option 1 uses the nitrogen reduction of the preceding stage', () => {
    const p = single({}); const s = p.exAnteActivity.farms[0].projectSystems;
    s.forEach((x) => { x.efN2oDirect = 0.01; x.fGasMs = 0; }); s[1].precedingNReductions = [0.5];
    const reduced = ACM0010.exAnte(p).projectN2o; s[1].precedingNReductions = [0];
    near(reduced / ACM0010.exAnte(p).projectN2o, 499.71 / 666.29, 2e-5);
});
test('review 6: Eq 34 has LE_y in both terms and refuses a report without the data of MD_y', () => {
    const r = ACM0010.exPost(fixture.project(), fixture.report());
    near(r.baselineTerm, r.baselineCh4 - r.projectTotal - r.leakageTotal); near(r.methaneDestroyedTerm, r.methaneDestroyed - r.projectTotal - r.leakageTotal);
    near(r.emissionReductions, Math.min(r.baselineTerm, r.methaneDestroyedTerm));
    assert.throws(() => ACM0010.exPost(fixture.project(), changed(fixture.report, (x) => { delete x.activity.biogasDestroyed; })), /BG_burnt/);
});
test('review 7: leakage terms must be numbers of at least 0', () => {
    for (const value of [-200, '5', NaN]) { assert.throws(() => ACM0010.exAnte(changed(fixture.project, (p) => { p.exAnteActivity.digester.compostingLeakageTCo2e = value; })), /compostingLeakageTCo2e/); }
});
test('review 13: MS%_Bl,j splits the manure, 1,963.05 t with an MCF of 0.70 and before the 0.94 factor', () => {
    cents(ACM0010.exAnte(single({ systems: [system('Lagoon', LAGOON, 0.6), system('Solid storage', SOLID, 0.4)] })).baselineCh4 / 0.94, 1963.05 * (0.73 * 0.6 + 0.04 * 0.4) / (0.7 * 0.6 + 0.04 * 0.4));
});
test('review 14: solid digestate gives a storage leakage of 980 t for 100 t of CH4', () => {
    const p = changed(fixture.project, (x) => { Object.assign(x.exAnteActivity.digester, { biogasProducedM3: 100 / 0.00067 / 0.6, liquidDigestateStorage: 'None', solidDigestateDisposal: 'All other technologies' }); });
    near(ACM0010.exAnte(p).leakageDigester, 980);
});
test('review 15: only the methane that the flare does not destroy is an emission', () => {
    const flare = (over) => ACM0010.exAnte(changed(fixture.project, (p) => { p.exAnteActivity.digester.methaneFraction = 0.5; Object.assign(p.exAnteActivity.flare, { biogasM3: 200000 }, over); })).projectFlare;
    near(flare({ efficiencyOption: '100% within the project boundary (section 5.4.5)' }), 0); near(flare({ efficiencyOption: 'Measured', measuredEfficiency: 0.9 }), 187.6); near(flare({ efficiencyOption: 'Measured', measuredEfficiency: 0 }), 1876);
});
test('review 16: displaced energy, sludge and several farms are counted', () => {
    const r = ACM0010.exAnte(fixture.project());
    near(r.baselineElectricity, 1200 * 0.5 * 1.1); near(r.baselineHeat, 2 * 56.1 / 0.9); assert.ok(r.projectSludge > 0 && r.projectAerobic > r.projectSludge); assert.equal(r.farmResults.length, 2);
    near(r.baselineCh4, r.farmResults.reduce((s, f) => s + f.baselineCh4, 0));
});
test('review 17: 0.94 and the interpolation of MCF_j, 2,962.58 t for a lagoon with an MCF of 0.70', () => {
    const p = single({ systems: [system('Lagoon', LAGOON, 1)] }); const at = (t) => { p.exAnteActivity.farms[0].annualTemperatureC = t; return ACM0010.exAnte(p).baselineCh4; };
    cents(at(18), reviewed(2962.58)); near(at(10), at(18) * 60 / 73); // cool temperate moist
    near(at(7.5), at(10) / 2); near(at(6), at(10) / 5); assert.throws(() => at(5), /higher than 5 C/);
});
test('review 17: MCF_j comes from table 10.17 for the climate zone, never from the user', () => {
    const site = { elevationM: 90, precipitationMm: 1500, precipitationToPet: 1.2, frostDays: 0 };
    for (const [t, change, zone, mcf] of [[10, {}, 'Cool temperate moist', 60], [10, { precipitationToPet: 0.8 }, 'Cool temperate dry', 67], [10.1, {}, 'Warm temperate moist', 73], [18, { precipitationToPet: 1 }, 'Warm temperate dry', 76], [25, { frostDays: 8 }, 'Warm temperate moist', 73],
        [25, { elevationM: 1001 }, 'Tropical montane', 76], [25, { precipitationMm: 2001 }, 'Tropical wet', 80], [25, {}, 'Tropical moist', 80], [25, { precipitationMm: 1000 }, 'Tropical dry', 80]]) {
        const p = single({ systems: [system('Lagoon', LAGOON, 1)] }); p.farms[0].baselineLand.vsReductions = [0.9]; p.farms[0].climate = { ...site, ...change }; p.exAnteActivity.farms[0].annualTemperatureC = t;
        assert.equal(ACM0010.climateZone(p.farms[0], t, 'farm'), zone); near(ACM0010.exAnte(p).baselineCh4, 28 * 0.00067 * 0.24 * 1e6 * mcf / 100 * 0.94);
    }
    for (const row of Object.values(ACM0010.mcfTable)) { assert.equal(row.length, ACM0010.zones.length); assert.ok(row.every((v) => v >= 0 && v <= 80)); }
    const p = single({ systems: [system('Lagoon', LAGOON, 1, { mcf: 1, methaneConversionFactor: 1 })] }); near(ACM0010.exAnte(p).baselineCh4, ACM0010.exAnte(single({ systems: [system('Lagoon', LAGOON, 1)] })).baselineCh4);
});
test('Eq 4 of the adopted text: VS_default is VS_rate / 1000 x W_default, scaled by the weight at the site', () => {
    const p = single({ extra: { vsOption: 'Option 3', weightMonitored: true, vsRateKgPer1000Kg: 8.4, defaultWeightKg: 500 } });
    near(ACM0010.exAnte(p).farmResults[0].livestockResults[0].vsBaselineKg, 600 / 500 * (8.4 / 1000 * 500) * 365);
});
test('review question: a decrease of one leakage gas does not offset an increase of the other', () => {
    const p = single({}); const farm = p.farms[0]; const land = p.exAnteActivity.farms[0].projectLand;
    p.exAnteActivity.digester.compostingLeakageTCo2e = 0; p.exAnteActivity.digester.liquidDigestateStorage = 'None';
    farm.baselineLand = { nReductions: [0.3, 0.2], vsReductions: [0.9] }; land.nReductions = [0.6]; land.vsReductions = [0.8]; // N2O falls, CH4 rises
    const r = ACM0010.exAnte(p); const n2o = r.leakageN2oProject - r.leakageN2oBaseline; const ch4 = r.leakageCh4Project - r.leakageCh4Baseline;
    assert.ok(n2o < 0 && ch4 > 0); near(r.leakageTotal, ch4); assert.ok(r.leakageTotal > Math.max(0, n2o + ch4), 'the separate limits are the conservative reading');
});
test('one document: the estimate and the report resolve the same quantities (review, suggestions)', () => {
    for (const change of [() => {}, (p) => { p.parameters.n2oOption = 'Option 2: effluent measurements'; }]) {
        const project = changed(fixture.project, change); const report = fixture.report();
        if (project.parameters.n2oOption.startsWith('Option 2')) {
            const months = report.activity.farms[0].monthlyTemperatures.map((m) => ({ month: m.month, volumeM3: 500, nitrogenKgPerM3: 2 }));
            [project.exAnteActivity, report.activity].forEach((a) => a.farms.forEach((f) => { f.effluentMonths = structuredClone(months); }));
            [['Q_EM,m, effluent volume', 'Continuous'], ['[N]_EM,m, nitrogen in the effluent', 'Weekly']].forEach(([parameter, frequency]) => report.activity.measurements.push({ parameter, frequency, calibrationDate: '2025-01-01' }));
        }
        const before = ACM0010.exAnte(project); const after = ACM0010.exPost(project, report); let shared = 0;
        (function compare(a, b, at) { // VS_LT,y, N_LT, NEX, BE, PE_N2O, storage and all leakage terms
            for (const k of Object.keys(a)) { if (k === 'emissionReductions') { continue; } if (typeof a[k] === 'number') { shared++; near(b[k], a[k], 1e-9); } else if (a[k] && typeof a[k] === 'object') { compare(a[k], b[k], `${at}.${k}`); } }
        })(before, after, '');
        assert.ok(shared >= 45, `${shared} quantities`);
    }
});
test('monthly records: the average temperature and the animal-days give the annual values', () => {
    const report = fixture.report(); const farm = report.activity.farms[0];
    farm.monthlyTemperatures.forEach((m, n) => { m.temperatureC = n; }); farm.livestock[0].monthlyRecords.forEach((m, n) => { m.dailyStockSum = 365 * n; }); farm.livestock[1].monthlyRecords.forEach((m) => { m.animalsPresent = 365; m.daysAlive = 10; });
    const year = ACM0010.annual(report.activity).farms[0]; near(year.annualTemperatureC, 5.5); near(year.livestock[0].animalDays / 365, 66); near(year.livestock[1].animalDays / 365, 120);
});
test('a project under the CCB Program alone receives no VCUs', () => {
    const p = changed(fixture.project, (x) => { x.programTemplate = 'CCB'; }); const r = ACM0010.exPost(p, fixture.report()); assert.equal(r.creditsToIssue, 0); assert.ok(r.emissionReductions > 0);
});

test('independent reference: every recorded case agrees within 1e-9', () => {
    const cases = JSON.parse(fs.readFileSync(path.join(root, 'test/reference/cases.json'), 'utf8')); let values = 0;
    for (const c of cases) {
        const actual = { exAnte: plain(ACM0010.exAnte(c.project)), exPost: plain(ACM0010.exPost(c.project, c.report)) };
        for (const part of ['exAnte', 'exPost']) {
            (function compare(expected, value, at) {
                if (typeof expected === 'number') { values++; assert.ok(Math.abs(value - expected) <= 1e-9 * Math.max(1, Math.abs(expected)), `${c.name} ${at}: ${value} instead of ${expected}`); }
                else if (expected && typeof expected === 'object') { Object.keys(expected).forEach((k) => compare(expected[k], value?.[k], `${at}.${k}`)); }
            })(c.expected[part], actual[part], part);
        }
    }
    assert.ok(cases.length >= 19 && values > 1000, `${cases.length} cases, ${values} values`);
});

test('invalid projects and reports are refused with the reason', () => {
    for (const c of fixture.invalidProjects) { assert.throws(() => ACM0010.exAnte(c.document), (e) => e.message.includes(c.message), c.label); }
    for (const c of fixture.invalidReports) { assert.throws(() => ACM0010.exPost(fixture.project(), c.document), (e) => e.message.includes(c.message), c.label); }
});

/** Inputs that raise the credits without a reason. They were found by the independent review of this policy. */
const inflating = {
    'reductions without a preceding system': [(p) => { p.farms[0].baselineSystems.push(system('Extra', LAGOON, 1, { precedingVsReductions: [0], precedingNReductions: [0] })); }, /names no preceding system/],
    'a chain of stages with almost no reduction': [(p) => { const s = p.farms[0].baselineSystems[2]; s.precedingVsReductions = [1e-6]; p.farms[0].baselineSystems.push({ ...s, systemName: 'Third', precedingSystem: s.systemName, precedingVsReductions: [1e-6, 1e-6], precedingNReductions: [0.3, 0] }); }, /more methane than the potential/],
    'a stage that treats more than it receives': [(p) => { p.farms[0].baselineSystems[2].manureFraction = 1; }, /more manure than it receives/],
    'baseline manure above 100 %': [(p) => { p.farms[0].baselineSystems[1].manureFraction = 0.5; }, /more than 1/],
    'no baseline land reductions': [(p) => { p.farms[0].baselineLand = {}; }, /baseline land application/],
    'baseline land reductions below those of the treatment': [(p) => { p.farms[0].baselineLand.vsReductions = [1e-6]; }, /lower than the reductions/],
    'baseline land reductions below those of a single lagoon': [(p) => { p.farms[0].baselineSystems = [system('Lagoon', LAGOON, 1)]; p.farms[0].baselineLand = { nReductions: [0], vsReductions: [1e-6] }; }, /more methane than the potential/],
    'a system without manure': [(p) => { p.farms[0].baselineSystems[1].manureFraction = 0; }, /MS%/],
    'no electricity of the digester': [(p) => { delete p.exAnteActivity.digester.electricity; }, /electricity consumption of the digester/],
    'no other energy': [(p) => { delete p.exAnteActivity.otherEnergy; }, /other energy use/],
    'aerobic system without aerobic treatment': [(p) => { p.exAnteActivity.farms[0].projectSystems[1].aerobicVsFraction = 0; }, /F_Aer/],
    'flare left out': [(p) => { delete p.exAnteActivity.flare; }, /flare data/],
    'transport left out': [(p) => { delete p.exAnteActivity.transport; }, /road transportation/],
    'higher GWP': [(p) => { p.parameters.gwpCh4 = 84; }, /GWP_CH4 must be 28/],
    'same livestock twice': [(p) => { const l = p.exAnteActivity.farms[0].livestock; l.push({ ...l[0], livestockType: 'dairy cattle ' }); }, /listed twice/],
    'crediting period of 100 years': [(p) => { p.creditingPeriodEnd = '2125-01-01'; }, /reassessed/],
    'Greenfield without a lagoon': [(p) => { p.baselineScenario.facilityType = 'Greenfield'; }, /Greenfield/],
    'option 3 without monitored weight': [(p) => { delete p.exAnteActivity.farms[0].livestock[1].weightMonitored; }, /weight is monitored/],
    'twelve times the same month': [(p) => { p.parameters.n2oOption = 'Option 2: effluent measurements'; p.exAnteActivity.farms.forEach((f) => { f.effluentMonths = Array.from({ length: 12 }, () => ({ month: 'January', volumeM3: 1, nitrogenKgPerM3: 1 })); }); }, /each of the 12 months/],
    'batches that are not complete': [(p) => { p.exAnteActivity.farms[0].projectLand.disposedBatches = [{ batchId: '1', massKg: 1, nitrogenKgPerKg: 0.01 }]; }, /every batch/],
};
for (const [name, [change, message]] of Object.entries(inflating)) { test(`refused: ${name}`, () => assert.throws(() => ACM0010.exAnte(changed(fixture.project, change)), message)); }

test('a conflict between MCF_j and land application appears at validation, not in a warm year', () => {
    const p = single({ systems: [system('Lagoon', LAGOON, 1)] }); p.farms[0].climate.frostDays = 0; p.farms[0].baselineLand = { nReductions: [0.5], vsReductions: [0.7] }; // 0.73 x 0.94 + 0.3 is below 1, 0.80 x 0.94 + 0.3 is not
    assert.throws(() => ACM0010.exAnte(p), /more methane than the potential/); p.farms[0].baselineLand.vsReductions = [0.95]; assert.ok(ACM0010.exAnte(p).baselineCh4 > 0);
});
test('option 2: a month without effluent needs an explanation', () => {
    const p = fixture.project(); p.parameters.n2oOption = 'Option 2: effluent measurements';
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    p.exAnteActivity.farms.forEach((f) => { f.effluentMonths = months.map((month) => ({ month, volumeM3: 100, nitrogenKgPerM3: 2 })); });
    const august = p.exAnteActivity.farms[0].effluentMonths[7]; august.volumeM3 = 0;
    assert.throws(() => ACM0010.exAnte(p), /August: explain/); august.explanation = 'Plant closed'; assert.ok(ACM0010.exAnte(p).projectN2o > 0);
});
test('an unchanged baseline system gives no credit for the manure it keeps', () => {
    const p = single({ systems: [system('Lagoon', LAGOON, 1)] }); const farm = p.exAnteActivity.farms[0];
    farm.projectSystems[0].manureFraction = 0.9; farm.projectSystems[1].manureFraction = 0.9;
    farm.projectSystems.push({ systemName: 'Old lagoon', systemType: 'Unchanged baseline system', baselineSystem: 'Lagoon', manureFraction: 0.1, efN2oDirect: 0.005, fGasMs: 0.2 });
    const r = ACM0010.exAnte(p); near(r.projectUnchanged, r.baselineCh4 * 0.1);
    const old = farm.projectSystems[2]; farm.projectSystems[0].manureFraction = 0.4; farm.projectSystems[1].manureFraction = 0.4;
    p.farms[0].baselineSystems = [system('Lagoon', LAGOON, 0.8), system('Solid storage', SOLID, 0.2)]; old.baselineSystem = 'Solid storage'; old.manureFraction = 0.2;
    farm.projectSystems.push({ ...old, systemName: 'Second' }, { ...old, systemName: 'Third' }); assert.throws(() => ACM0010.exAnte(p), /unchanged systems receive more manure/); farm.projectSystems.length = 3; farm.projectSystems[0].manureFraction = 0.8;
    farm.projectSystems[2].baselineSystem = 'Other'; assert.throws(() => ACM0010.exAnte(p), /name a first system of the validated baseline/);
});

test('property: random valid projects', () => {
    let seed = 7; const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 300; i++) {
        const project = fixture.project(); const report = fixture.report();
        const animals = 200 + 3000 * random();
        project.farms.forEach((f) => { f.climate = { ...f.climate, precipitationToPet: 2 * random(), frostDays: 14 * random(), elevationM: 2000 * random(), precipitationMm: 3000 * random() }; });
        const t = 5.1 + 20 * random(); report.activity.farms[0].monthlyTemperatures.forEach((m) => { m.temperatureC = t; }); report.activity.farms[0].livestock[0].monthlyRecords.forEach((m) => { m.dailyStockSum = 365 * animals / 12; }); report.activity.biogasDestroyed.burntM3 = 100000 + 800000 * random();
        const r = ACM0010.exPost(project, report);
        assert.ok(r.creditsToIssue >= 0 && Number.isInteger(r.creditsToIssue) && r.creditsToIssue <= Math.max(0, r.emissionReductions));
        assert.ok(r.emissionReductions <= r.methaneDestroyed && r.leakageTotal >= 0);
        const swapped = structuredClone(report); swapped.activity.farms.reverse(); near(ACM0010.exPost(project, swapped).emissionReductions, r.emissionReductions);
        const more = structuredClone(report); more.activity.otherEnergy.fuels[0].quantity += 1000; assert.ok(ACM0010.exPost(project, more).emissionReductions < r.emissionReductions);
        const wide = structuredClone(report); wide.activity.farms[0].livestock[0].weightLowerKg -= 20; wide.activity.farms[0].livestock[0].weightUpperKg += 20; assert.ok(ACM0010.exPost(project, wide).emissionReductions <= r.emissionReductions + 1e-9);
    }
});
test('boundaries of the report period, leap year and temperature', () => {
    const year = (start, end, crediting) => ACM0010.exPost(changed(fixture.project, (p) => { p.creditingPeriodStart = crediting; p.creditingPeriodEnd = '2027-12-31'; }), changed(fixture.report, (r) => { r.periodStart = start; r.periodEnd = end; r.activity.farms.forEach((f) => { f.inspection.inspectionDate = end; }); r.activity.measurements.forEach((m) => { if (m.calibrationDate) { m.calibrationDate = start; } }); }), '2030-01-01');
    assert.ok(year('2024-01-01', '2024-12-31', '2024-01-01').creditsToIssue > 0);
    assert.throws(() => year('2024-01-01', '2024-12-30', '2024-01-01'), /exactly one year/);
    assert.throws(() => year('2023-06-01', '2024-05-31', '2024-01-01'), /outside the crediting period/);
    assert.throws(() => ACM0010.exPost(fixture.project(), fixture.report(), '2025-12-31'), /not ended/);
    assert.ok(ACM0010.exPost(fixture.project(), fixture.report(), '2026-01-01').creditsToIssue > 0);
});
