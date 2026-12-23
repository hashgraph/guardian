/** Calculation of VM0010: reviewer cases, independent reference, refusals and general properties. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as fixture from './fixture.mjs';
import { library as VM0010, plain, root } from './helpers.mjs';

const near = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${actual} instead of ${expected}`);
const changed = (make, change) => { const d = make(); change(d); return d; };
const next = (result, report) => ({ ...plain(result), activity: report.activity });

test('review 5: no deduction for an uncertainty of up to 0.15, the whole uncertainty above it', () => {
    const er = (u) => VM0010.credits(20, -100, -10, 0.4, u, 0).reductions;
    near(er(VM0010.uncertainty(0.15, 0).deduction), 66); near(er(VM0010.uncertainty(0.1, 0).deduction), 66); near(er(VM0010.uncertainty(0.09, 0.12).deduction), 66);
    near(er(VM0010.uncertainty(0.2, 0).deduction), 66 * 0.8);
});
test('review 6: the leakage factor and the uncertainty cannot be left out', () => {
    assert.throws(() => VM0010.exAnte(changed(fixture.project, (p) => { delete p.marketLeakage.merchantableShareForestType; })), /PML_FT/);
    assert.throws(() => VM0010.exAnte(changed(fixture.project, (p) => { delete p.exAnte.baselineUncertainty.deadWood; })), /uncertainty of deadWood/);
    assert.throws(() => VM0010.exPost(fixture.project(), changed(fixture.report, (r) => { delete r.activity.projectUncertainty; }), null), /uncertainty of growth/);
});
test('review 7: LF_ME of Box 2, weighted by area, and the activity-shifting condition', () => {
    const lf = (pml, a, b) => VM0010.exAnte(changed(fixture.project, (p) => { p.marketLeakage.merchantableShareForestType = pml; p.strata[0].merchantableShare = a; p.strata[1].merchantableShare = b; })).leakageFactor;
    near(lf(30, 30, 30), 0.4); near(lf(34.5, 30, 30), 0.4); near(lf(34.6, 30, 30), 0.2); near(lf(25.4, 30, 30), 0.7); near(lf(30, 30, 20), (0.4 * 800 + 0.2 * 400) / 1200);
    near(VM0010.exAnte(changed(fixture.project, (p) => { Object.assign(p.marketLeakage, { noNewConcessions: true, noVolumeIncrease: true, noIllegalLogging: true }); })).leakageFactor, 0);
    for (const change of [(s) => { s.shiftingDetected = true; }, (s) => { s.documentationProvided = false; }, (s) => { delete s.shiftingDetected; }]) { assert.throws(() => VM0010.exAnte(changed(fixture.project, (p) => change(p.activityShifting))), /activity|documentation/); }
});
test('review 8: any number of species and strata', () => {
    const p = fixture.project(); const r = fixture.report();
    for (let n = 5; n <= 12; n++) { p.species.push({ ...p.species[0], speciesId: `SP${n}` }); p.inventoryPlots[0].trees.push({ speciesId: `SP${n}`, volumeM3: 10 }); p.harvestVolumes.push({ ...p.harvestVolumes[0], speciesId: `SP${n}`, extractedM3PerHa: 1, infrastructureExtractedM3PerHa: 0, infrastructureNotExtractedM3PerHa: 0 }); }
    for (let n = 3; n <= 7; n++) {
        p.strata.push({ ...p.strata[1], stratumId: `S${n}` }); p.projectAreaHa += 400; p.inventoryPlots.push({ ...p.inventoryPlots[2], plotId: `X${n}`, stratumId: `S${n}` }); p.harvestVolumes.push({ ...p.harvestVolumes[3], stratumId: `S${n}` });
        p.exAnte.growth.push({ stratumId: `S${n}`, growthTcPerHaYr: 0.5 }); r.activity.merchantableShares.push({ stratumId: `S${n}`, merchantableShare: 20 }); r.activity.illegalLogging.strata.push({ stratumId: `S${n}`, bufferAreaHa: 0, sampledAreaHa: 0, removedTCo2e: 0 });
    }
    assert.equal(VM0010.exAnte(p).strata.length, 7); assert.equal(VM0010.exPost(p, r, null).strata.length, 7);
});
test('Eq 26: regrowth and decay follow the harvest year of each parcel', () => {
    const e = VM0010.exAnte(fixture.project()); const s = e.strata[0]; const c = 44 / 12;
    near(e.years[0].baselineChange, (-200 * (s.slashCarbon / 10 + s.emittedAtHarvest + s.retiredProducts / 20) + 200 * 0.8) * c);
    assert.equal(e.years.length, 30); near(e.baselineTotal, e.years.reduce((a, y) => a + y.baselineChange, 0));
});

test('independent reference: every recorded case agrees within 1e-9', () => {
    const cases = JSON.parse(fs.readFileSync(path.join(root, 'test/reference/cases.json'), 'utf8')); let values = 0;
    const compare = (expected, value, at) => {
        if (typeof expected === 'number') { values++; assert.ok(Math.abs(value - expected) <= 1e-9 * Math.max(1, Math.abs(expected)), `${at}: ${value} instead of ${expected}`); }
        else if (expected && typeof expected === 'object') { Object.keys(expected).forEach((k) => compare(expected[k], value?.[k], `${at}.${k}`)); }
    };
    for (const c of cases) {
        compare(c.expected.exAnte, plain(VM0010.exAnte(c.project)), `${c.name} exAnte`); let previous = null;
        c.reports.forEach((r, i) => { const result = VM0010.exPost(c.project, r, previous); compare(c.expected.periods[i], plain(result), `${c.name} period ${i + 1}`); previous = next(result, r); });
    }
    assert.ok(cases.length >= 19 && values > 5000, `${cases.length} cases, ${values} values`);
});

test('invalid projects and reports are refused with the reason', () => {
    for (const c of fixture.invalidProjects) { assert.throws(() => VM0010.exAnte(c.document), (e) => e.message.includes(c.message), c.label); }
    for (const c of fixture.invalidReports) { assert.throws(() => VM0010.exPost(fixture.project(), c.document, null), (e) => e.message.includes(c.message), c.label); }
});

/** Inputs that raise the credits without a reason. They were found by the independent review of this policy. */
const inflatingProjects = {
    'emissions above the carbon of the product class': [(p) => { p.strata[1].woodProducts[1].shortLivedFraction = 1; }, /WW \+ SLF/],
    'residual damage of 100': [(p) => { p.parameters.residualDamageFactor = 100; }, /F_RSD/],
    'more biomass killed than the stratum has': [(p) => { p.strata[0].merchantableShare = 95; p.parameters.residualDamageFactor = 5; p.harvestVolumes[0].extractedM3PerHa = 32; }, /more biomass than the stratum has/],
    'BCEF of 10': [(p) => { p.species[0].bcefR = 10; }, /BCEF_R/],
    'electricity factor in kg': [(p) => { p.fossilFuel.processing.gridEmissionFactor = 0.5; }, /EF_ELECTRICITY/],
    'fuel in litres': [(p) => { p.fossilFuel.hauling.fuelKlPerM3 = 5; }, /FC_HAULING/],
    'no regrowth': [(p) => { p.strata[0].regrowthTcPerHaYr = 0; }, /RGR_i/],
    'fuel that was not tested for significance': [(p) => { p.fossilFuel.significanceTested = false; }, /significance/],
    'unknown species in the inventory': [(p) => { p.inventoryPlots[0].trees[0].speciesId = 'X'; }, /not defined/],
    'old inventory': [(p) => { p.inventoryDate = '2010-01-01'; }, /limited sampling/],
    'strata larger than the project': [(p) => { p.strata[1].areaHa = 1e6; }, /project area/],
    'higher GWP': [(p) => { p.parameters.gwpCh4 = 20; }, /GWP_CH4 must be 28/],
    'baseline valid for 30 years': [(p) => { p.baselineValidUntil = '2051-12-31'; }, /reassessed/],
    'crediting period of 5 years': [(p) => { p.parameters.creditingYears = 5; }, />= 20/],
    'stratum without a sample plot': [(p) => { p.samplePlots.pop(); }, /no permanent sample plot/],
};
for (const [name, [change, message]] of Object.entries(inflatingProjects)) { test(`refused: ${name}`, () => assert.throws(() => VM0010.exAnte(changed(fixture.project, change)), message)); }
const inflatingReports = {
    'fires not stated': [(a) => { delete a.firesOccurred; delete a.fires; }, /firesOccurred/],
    'fire without an entry': [(a) => { a.fires = []; }, /does not agree/],
    'disturbance outside the period': [(a) => { a.fires[0].eventDate = '2010-01-01'; }, /outside the monitoring period/],
    'sampled area above the buffer': [(a) => { a.illegalLogging.strata[0].sampledAreaHa = 1e5; }, /exceeds the buffer/],
    'stratum left out of the survey': [(a) => { a.illegalLogging.strata.pop(); }, /must state the buffer area/],
    'appraisal in the future': [(a) => { a.illegalLogging.appraisals[0].praDate = '2099-01-01'; }, /after the monitoring period/],
    'tree left out': [(a) => { a.samplePlots[0].trees.pop(); }, /same trees/],
    'PMP_i not monitored': [(a) => { delete a.merchantableShares; }, /PMP_i is monitored/],
};
for (const [name, [change, message]] of Object.entries(inflatingReports)) { test(`refused: ${name}`, () => assert.throws(() => VM0010.exPost(fixture.project(), changed(fixture.report, (r) => change(r.activity)), null), message)); }

test('a tree that died does not come back', () => {
    const first = changed(fixture.report, (r) => { Object.assign(r.activity.samplePlots[0].trees[0], { biomassEndT: 0, dbhEndCm: 0 }); }); const result = next(VM0010.exPost(fixture.project(), first, null), first);
    const second = changed(fixture.secondReport, (r) => { Object.assign(r.activity.samplePlots[0].trees[0], { biomassStartT: 0, dbhStartCm: 0, biomassEndT: 9, dbhEndCm: 60 }); });
    assert.throws(() => VM0010.exPost(fixture.project(), second, result), /was dead/);
});
test('a net loss issues nothing and is not reduced by leakage, uncertainty or buffer', () => {
    const c = VM0010.credits(0, 0, -1000, 0.7, 0.4, 0.4); near(c.reductions, -1000); near(c.bufferReductions, 0); assert.ok(c.vcuReductions < 0);
});

/** Yearly reports of the fixture project; growth and fire per year. */
function reports(years, step) {
    const list = []; let stock = fixture.report().activity.samplePlots;
    for (let n = 0; n < years.length; n++) {
        const r = fixture.secondReport(); const a = r.activity; const y = 2022 + n * step; r.periodStart = `${y}-01-01`; r.periodEnd = `${y + step - 1}-12-31`;
        a.samplePlots = structuredClone(stock); const g = years[n].growth;
        a.samplePlots.forEach((p) => p.trees.forEach((t) => { if (n) { t.biomassStartT = t.biomassEndT; t.dbhStartCm = t.dbhEndCm; } t.biomassEndT = t.biomassStartT * g; t.dbhEndCm = t.dbhStartCm * g ** 0.4; }));
        stock = a.samplePlots; if (years[n].fire) { a.firesOccurred = true; a.fires = [{ stratumId: 'S1', eventDate: r.periodEnd, areaHa: years[n].fire, evidence: '-' }]; }
        a.nonPermanenceRiskPct = years[n].risk; a.illegalLogging.appraisals = Array.from({ length: Math.ceil(step / 2) }, (_, i) => ({ praDate: `${y + Math.min(step - 1, i * 2 + 1)}-06-01`, positivePct: 1 })); list.push(r);
    }
    return list;
}
test('property: credits of all periods together never exceed the cumulative result', () => {
    let seed = 11; const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 60; i++) {
        const project = changed(fixture.project, (p) => { p.projectStartDate = '2022-01-01'; p.strata.forEach((s) => { s.regrowthTcPerHaYr = 0.2 + 3 * random(); }); p.parcels[2].harvestYear = 1 + Math.floor(random() * 9); });
        let previous = null; let issued = 0;
        for (const r of reports(Array.from({ length: 10 }, () => ({ growth: 0.95 + 0.15 * random(), fire: random() < 0.2 ? 300 * random() : 0, risk: 12 + Math.floor(48 * random()) })), 1)) {
            const result = VM0010.exPost(project, r, previous, '2040-01-01'); issued += result.creditsToIssue;
            assert.ok(result.creditsReductions >= 0 && result.creditsRemovals >= 0);
            if (result.creditsToIssue > 0) { assert.ok(issued <= result.vcuReductionsCumulative + result.vcuRemovalsCumulative + 1e-6); }
            if (previous) { assert.ok(result.bufferReductionsCumulative >= previous.bufferReductionsCumulative && result.leakageFactor >= previous.leakageFactor); }
            previous = next(result, r);
        }
    }
});
test('monitoring period: 1 to 10 whole years, without a gap, ended, and within the validity of the baseline', () => {
    const run = (start, end, today = '2040-01-01') => VM0010.exPost(fixture.project(), changed(fixture.report, (r) => { r.periodStart = start; r.periodEnd = end; r.activity.illegalLogging.appraisals = [2023, 2025, 2027, 2029, 2031, 2033].filter((y) => `${y}-06-01` <= end).map((y) => ({ praDate: `${y}-06-01`, positivePct: 20 })); r.activity.illegalLogging.samplings = [2023, 2027, 2031].filter((y) => `${y}-06-01` <= end).map((y) => ({ samplingDate: `${y}-06-01` })); }), null, today);
    assert.equal(run('2022-01-01', '2031-12-31').projectYearEnd, 10);
    assert.throws(() => run('2022-01-01', '2032-12-31'), /1 to 10 years/); assert.throws(() => run('2022-01-01', '2023-11-30'), /whole project years/);
    assert.throws(() => run('2023-01-01', '2024-12-31'), /previous one ended/); assert.throws(() => run('2022-01-01', '2023-12-31', '2023-06-01'), /not ended/);
});
