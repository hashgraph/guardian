"""Independent check of the ACM0010 v09.0 calculation. Python standard library only.

    python3 acm_reference.py [input.json]     input: {"project": {...}, "report": {...}}; prints JSON

How it was written: the first version came from the MP98 draft of ACM0010 v09.0, before its author opened the policy's
core.js. It was then checked against the adopted text, CDM-EB126-A01, and changed where that differs (Eq 4, Eq 7,
Eq 34, MCF by climate zone, monthly records). Those changes were made by the author of the same changes in core.js, so
for them this is a second implementation in another language and structure, not an independent reading.
TOOL05/06/12/14 default factors were supplied to the author, not looked up in the tools.
It calculates only: it does not validate the input. Points where the text is open are marked CHOICE.
"""
import json, sys, os
from math import prod, floor

D = 0.00067; MCF_D = 1.0; CF = 44 / 28

def red(rs): return prod(1 - r for r in (rs or []))

def mcf(v, T):                                   # tables 13 and 20
    if T <= 5: v = 0
    elif T < 10: v = v * (T - 5) / 5
    return v * 0.94

# IPCC 2019 Refinement, vol. 4, table 10.17, per cent. Three values: cool, temperate, warm.
ZONE = 'cool moist|cool dry|warm moist|warm dry|montane|wet|tropical moist|tropical dry'.split('|')
def pit(m): return 'Liquid or slurry, or pit storage below animal confinements, ' + m
TABLE = {'Uncovered anaerobic lagoon': '60 67 73 76 76 80 80 80', pit('1 month'): '6 8 13 15 25 38 36 42', pit('3 months'): '12 16 24 28 43 61 57 62',
    pit('4 months'): '15 19 29 32 50 67 64 68', pit('6 months'): '21 26 37 41 59 76 73 74', pit('12 months'): '31 42 55 64 73 80 80 80',
    'Cattle and swine deep bedding, more than 1 month': '21 26 37 41 59 76 73 74', 'Cattle and swine deep bedding, less than 1 month': '2.75 6.5 18',
    'Solid storage': '2 4 5', 'Solid storage, covered or compacted': '2 4 5', 'Solid storage, bulking agent addition': '0.5 1 1.5', 'Solid storage, additives': '1 2 2.5',
    'Dry lot': '1 1.5 2', 'Daily spread': '0.1 0.5 1', 'Composting, in-vessel': '0.5 0.5 0.5', 'Composting, static pile': '1 2 2.5', 'Composting, intensive windrow': '0.5 1 1.5',
    'Composting, passive windrow': '1 2 2.5', 'Poultry manure with or without litter': '1.5 1.5 1.5', 'Burned for fuel': '10 10 10'}

def zone(c, T):                                  # figure 3A.5.2
    if T > 18 and c['frostDays'] <= 7:
        if c['elevationM'] > 1000: return 'montane'
        P = c['precipitationMm']; return 'wet' if P > 2000 else 'tropical moist' if P > 1000 else 'tropical dry'
    return ('warm ' if T > 10 else 'cool ') + ('moist' if c['precipitationToPet'] > 1 else 'dry')

def table(name, farm, T):
    row = [float(x) / 100 for x in TABLE[name].split()]; z = ZONE.index(zone(farm['climate'], T))
    return row[z] if len(row) == 8 else row[0 if z < 2 else 1 if z < 4 else 2]

def mcf_j(system, farm, T): return mcf(table(system['systemType'], farm, T), T)   # table 13

def yearly(farm):                                # monthly records of a report: average T, animal-days of the year
    if 'monthlyTemperatures' in farm:
        farm = dict(farm, annualTemperatureC=sum(farm['monthlyTemperatures'].values()) / 12)
        farm['livestock'] = [dict(l, headDays=sum(l['monthlyStock'].values() if '(Eq 6)' in l['populationOption'] else (l['monthlyAnimals'][m] * l['monthlyDaysAlive'][m] for m in l['monthlyAnimals']))) for l in farm['livestock']]
    return farm

def animals(l):
    if 'headDays' in l: return l['headDays'] / 365
    if '(Eq 6)' in l['populationOption']: return l['dailyStockSum'] / 365
    return l['daysAlive'] * l['animalsPresent'] / 365            # Eq 7

def vs(l, w, nd):                                # kg dm/animal/yr
    o = l['vsOption'][-1]
    if o == '1': return l['vsDailyKg'] * nd
    if o == '2':                                  # Eq 3
        ge = l['grossEnergyMj']
        return (ge * (1 - l['digestibleEnergyPct'] / 100) + l['urinaryEnergyFraction'] * ge) * (1 - l['ashFraction']) / l['energyDensityMjPerKg'] * nd
    if o == '3': return w * l['vsRateKgPer1000Kg'] / 1000 * nd      # Eq 4, CHOICE: VS_default = VS_rate / 1000 x W_default
    return l['vsRateKgPer1000Kg'] / 1000 * w * nd                                 # Eq 5

def nex(l, w, nd):                               # appendix 2
    o = l['nexOption']
    if o.startswith('Nitrogen'):
        return l['grossEnergyMj'] / 18.45 * l['crudeProteinPct'] / 100 / 6.25 * (1 - l['nitrogenRetentionFraction']) * nd
    if o.startswith('National'): return l['nexValueKg']
    return w / l['defaultWeightKg'] * l['nexDefaultKg']                           # App. 2 Eq 2

def elec(e):                                     # TOOL05
    if not e: return 0
    ec = e['consumptionMwh'] if e['option'].startswith('Metered') else e['ratedCapacityMw'] * 8760
    return ec * e['gridEmissionFactor'] * (1 + e['tdLosses'])

def fuels(fs): return sum(f['quantity'] * f['co2Coefficient'] for f in (fs or []))

LEAK = {'Steel': .028, 'UASB': .05, 'Unlined': .10, 'Unknown': .10}
LIQ = {'None': 0, 'Covered': .10, 'UASB': .15, 'Conventional': .20, 'Two-stage': .05}
SOL = {'None': 0, 'Two-phase': .15, 'All': .35}
def pick(t, s): return next(v for k, v in t.items() if s.startswith(k))

def first_stage_share(systems):
    # CHOICE Eq 31/32: sum of MS%_j over first-stage systems; manure in a later stage is the same manure.
    return sum(s['manureFraction'] for s in systems if not s.get('precedingSystem'))

def core(project, act):
    p = project['parameters']; gc, gn = p['gwpCh4'], p['gwpN2o']; nd = act['operationalDays']
    kn = gn * CF / 1000; fixed = {f['farmId']: f for f in project['farms']}
    r = dict.fromkeys('BE_CH4 BE_N2O PE_Aer PE_Sl PE_unchanged PE_N2O LE_BL_N2O LE_PJ_N2O LE_BL_CH4 LE_PJ_CH4'.split(), 0.0)
    r['farms'] = []
    for a in map(yearly, act['farms']):
        f = fixed[a['farmId']]; T = a['annualTemperatureC']
        L = [dict(N=animals(l), b0=l['b0'], vb=vs(l, l['weightLowerKg'], nd), vp=vs(l, l['weightUpperKg'], nd),
                  nb=nex(l, l['weightLowerKg'], nd), np=nex(l, l['weightUpperKg'], nd)) for l in a['livestock']]
        Bb = sum(x['b0'] * x['N'] * x['vb'] for x in L); Bp = sum(x['b0'] * x['N'] * x['vp'] for x in L)
        Nb = sum(x['N'] * x['nb'] for x in L); Np = sum(x['N'] * x['np'] for x in L)
        q = {}
        q['BE_CH4'] = gc * D * sum(mcf_j(s, f, T) * red(s.get('precedingVsReductions')) * s['manureFraction'] for s in f['baselineSystems']) * Bb
        q['BE_N2O'] = kn * Nb * sum((s['efN2oDirect'] + p['efN2oIndirect'] * s['fGasMs']) * red(s.get('precedingNReductions')) * s['manureFraction'] for s in f['baselineSystems'])
        # Eq 13 has a CH4 term for aerobic systems only; digesters and digestate storage are in TOOL14 (PE_AD, LE_AD).
        aer = [s for s in a['projectSystems'] if s['systemType'] == 'Aerobic']
        base = [s['aerobicVsFraction'] * red(s.get('precedingVsReductions')) * s['manureFraction'] * Bp * gc * D for s in aer]
        q['PE_Sl'] = sum(b * (0 if s['sludgeStorage'].startswith('No sludge') else mcf(table(s['sludgeStorage'], f, T), T)) for b, s in zip(base, aer))
        q['PE_Aer'] = sum(b * 0.001 for b in base) + q['PE_Sl']
        if p['n2oOption'].startswith('Option 1'):
            n = Np; w = lambda s: s['manureFraction']
        else:                                                                      # Eqs 19-20, no MS%, par. 49 reductions
            n = sum(v * a['effluent']['nitrogenKgPerM3'][m] for m, v in a['effluent']['volumeM3'].items()); w = lambda s: 1
        # Manure that stays in a baseline system: not in Eq 13. It passes through all the stages of the validated baseline.
        by = {b['systemName']: b for b in f['baselineSystems']}
        def root(b):
            while b.get('precedingSystem'): b = by[b['precedingSystem']]
            return b['systemName']
        kept = {}
        for s in a['projectSystems']:
            if s['systemType'] == 'Unchanged baseline system': kept[s['baselineSystem']] = kept.get(s['baselineSystem'], 0) + s['manureFraction']
        same = [dict(b, manureFraction=b['manureFraction'] * kept[root(b)] / by[root(b)]['manureFraction']) for b in f['baselineSystems'] if root(b) in kept]
        q['PE_unchanged'] = gc * D * Bp * sum(mcf_j(b, f, T) * red(b.get('precedingVsReductions')) * b['manureFraction'] for b in same)
        treated = [s for s in a['projectSystems'] if s['systemType'] != 'Unchanged baseline system']
        q['PE_N2O'] = kn * n * sum((s['efN2oDirect'] + p['efN2oIndirect'] * s['fGasMs']) * red(s.get('precedingNReductions')) * w(s) for s in treated + same)
        k = p['ef1'] + p['ef5'] * p['fLeach'] + p['ef4'] * p['fGasm']; bl, pl = f['baselineLand'], a['projectLand']
        q['LE_BL_N2O'] = kn * k * red(bl.get('nReductions')) * Nb
        b = pl.get('disposedBatches')
        q['LE_PJ_N2O'] = kn * k * (sum(x['massKg'] * x['nitrogenKgPerKg'] for x in b) if b else red(pl.get('nReductions')) * Np)
        q['LE_BL_CH4'] = gc * D * MCF_D * red(bl.get('vsReductions')) * Bb * first_stage_share(f['baselineSystems'])
        q['LE_PJ_CH4'] = gc * D * MCF_D * red(pl.get('vsReductions')) * Bp * first_stage_share(a['projectSystems'])
        for key, v in q.items(): r[key] += v
        r['farms'].append(dict(farmId=a['farmId'], livestock=L, **q))
    s = project['baselineScenario']; de = act.get('displacedEnergy') or {}
    r['BE_EC'] = de.get('electricityMwh', 0) * de.get('electricityEmissionFactor', 0) * (1 + de.get('tdLosses', 0)) if s['electricityScenario'] in ('E3', 'E4', 'E5') else 0
    r['BE_HG'] = sum(h['heatTj'] * h['fuelEmissionFactor'] / h['baselineEfficiency'] for h in de.get('heat') or []) if s['heatScenario'] == 'H4' else 0
    r['BE'] = r['BE_CH4'] + r['BE_N2O'] + r['BE_EC'] + r['BE_HG']
    d = act.get('digester'); r['PE_AD'] = r['LE_AD'] = 0
    if d:
        q = d['biogasProducedM3'] * d['methaneFraction'] * D * gc
        r['PE_AD'] = q * pick(LEAK, d['digesterType']) + elec(d.get('electricity')) + fuels(d.get('fuels'))
        r['LE_AD'] = q * (pick(LIQ, d['liquidDigestateStorage']) + pick(SOL, d['solidDigestateDisposal'])) + d['compostingLeakageTCo2e']
    fl = act.get('flare'); r['PE_flare'] = 0
    if fl:
        o = fl['efficiencyOption']
        e = 1 if o.startswith('100%') else .9 if 'enclosed' in o else .5 if 'open' in o else fl['measuredEfficiency']
        r['PE_flare'] = fl['biogasM3'] * (act.get('biogasDestroyed') or act['digester'])['methaneFraction'] * D * gc * (1 - e)
    oe = act.get('otherEnergy') or {}
    r['PE_EC_FC'] = elec(oe.get('electricity')) + fuels(oe.get('fuels'))
    r['PE_TR'] = sum(t['freightT'] * t['returnDistanceKm'] * (245 if t['vehicleClass'].startswith('Light') else 129) * 1e-6 for t in act.get('transport') or [])
    r['PE'] = r['PE_AD'] + r['PE_Aer'] + r['PE_N2O'] + r['PE_EC_FC'] + r['PE_flare'] + r['PE_TR'] + r['PE_unchanged']
    r['LE'] = max(0, r['LE_PJ_N2O'] - r['LE_BL_N2O']) + max(0, r['LE_PJ_CH4'] - r['LE_BL_CH4']) + r['LE_AD']
    return r

def ex_ante(project):
    r = core(project, project['exAnteActivity']); r['ER'] = r['BE'] - r['PE'] - r['LE']; return r

def ex_post(project, report):
    act = report['activity']; r = core(project, act); b = act['biogasDestroyed']
    r['MD'] = b['burntM3'] * b['methaneFraction'] * D * project['parameters']['gwpCh4']
    r['term1'] = r['BE_CH4'] - r['PE'] - r['LE']; r['term2'] = r['MD'] - r['PE'] - r['LE']
    r['ER'] = min(r['term1'], r['term2']); r['credits'] = 0 if project['programTemplate'] == 'CCB' else max(0, floor(r['ER'])); return r

if __name__ == '__main__':
    x = json.load(open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'acm-input.json')))
    print(json.dumps({'exAnte': ex_ante(x['project']), 'exPost': ex_post(x['project'], x['report'])}, indent=1))
