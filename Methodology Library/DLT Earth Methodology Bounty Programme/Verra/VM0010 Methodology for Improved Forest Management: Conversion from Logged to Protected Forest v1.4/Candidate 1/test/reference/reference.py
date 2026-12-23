"""
Independent check of the VM0010 v1.4 calculation. Standard library only.

    python3 vm_reference.py [input.json]      input: {project, reports: [first period, second period, ...]}

How it was written: the equations were coded from the text of VM0010 v1.4 (sections 8 and 9.1) and Verra's corrections of
11 June 2026 and 4 September 2026, before the policy code (src/logic/core.js) was opened. It was then compared with the policy
and reviewed in three rounds. The rules below were settled in those rounds and added here from their written description, each
time before the changed policy code was read. No code is shared with the policy.

  a  Eq 35 counts all biomass the baseline removes or kills: C_HB + C_RSD + C_notHB.
  b  U of a scenario = sqrt(sum((size x u)^2)) / sum(|size|); the sizes are calculated here. No deduction up to 0.15.
  c  Leakage, uncertainty and buffer apply to positive amounts only; a negative amount is kept in full.
  d  Credits of a period: at most floor(VCU_ER + VCU_CR) minus everything issued before; removals first, then reductions.
  e  LF_ME ex post is the highest of the validated value, the value from the monitored PMP_i and that of the previous period.
  f  The fuel term of Eq 37 uses the expanded loss without the infrastructure factor.
  g  Each increase of the reductions base (without fuel) or the removals base adds increase x current risk rating to the buffer;
     a decrease releases nothing. Ex ante this is done per year, ex post per period.
  h  Fuel of an on-site generator = electricity demand x specific consumption (kl/kWh).
"""
import datetime as dt
import json
import math
import os
import sys

C2 = 44 / 12
WW = {'Developed country': .19, 'Developing country': .24}
SLF = {'Sawnwood': .12, 'Wood-based panels': .06, 'Other industrial roundwood': .18, 'Paper and paperboard': .24}
OF = {'Boreal': dict(zip(SLF, (.39, .62, .86, .39))), 'Temperate': dict(zip(SLF, (.62, .86, .98, .62))),
      'Tropical': dict(zip(SLF, (.86, .98, .99, .99)))}

def baseline(p):
    par = p['parameters']; sp = {s['speciesId']: s for s in p['species']}; N = int(par['creditingYears'])
    inv = {}
    for s in p['strata']:
        plots = [q for q in p['inventoryPlots'] if q['stratumId'] == s['stratumId']]
        for j in sp:
            inv[(s['stratumId'], j)] = sum(sum(t['volumeM3'] for t in q['trees'] if t['speciesId'] == j) / q['areaHa'] for q in plots) / len(plots) if plots else 0
    st = {}
    for s in p['strata']:
        i = s['stratumId']; d = dict(C_HB=0, C_EX=0, C_RSD=0, C_notHB=0, V_EX=0, V_INF=0, B=0, RGR=s['regrowthTcPerHaYr'])
        for v in p['harvestVolumes']:
            if v['stratumId'] != i: continue
            q = sp[v['speciesId']]; ex, inf, nex = v['extractedM3PerHa'], v['infrastructureExtractedM3PerHa'], v['infrastructureNotExtractedM3PerHa']
            d['C_HB'] += (ex + inf) * q['bcefR'] * q['carbonFraction']                 # 3
            c = (ex + inf) * q['woodDensity'] * q['carbonFraction']; d['C_EX'] += c    # 4, 8
            d['C_RSD'] += c * par['residualDamageFactor']                              # 6
            d['C_notHB'] += nex * q['bcefR'] * q['carbonFraction']                     # 7
            d['V_EX'] += ex; d['V_INF'] += inf; d['B'] += ex * q['bcefR']              # 34
        d['C_DW'] = d['C_HB'] - d['C_EX'] + d['C_RSD'] + d['C_notHB']                  # 5
        d['C_DIST'] = d['C_HB'] + d['C_RSD'] + d['C_notHB']                            # 35, rule a
        d['WP0'] = d['WP'] = d['WP100'] = 0
        for w in s['woodProducts']:
            k = w['productClass']; other = k == 'Other'
            slf = w['shortLivedFraction'] if other else SLF[k]; of = w['oxidizedFraction'] if other else OF[par['forestRegion']][k]
            ck = w['share'] * d['C_EX']; e0 = ck * (WW[par['countryType']] + slf)
            d['WP0'] += e0; d['WP'] += ck - e0; d['WP100'] += (ck - e0) * of           # 9-11
        d['A'] = sum(a['areaHa'] for q in p['parcels'] for a in q['areas'] if a['stratumId'] == i)
        st[i] = d
    ff = p.get('fossilFuel') or {}
    def fuel(y):
        vol = sum(st[a['stratumId']]['V_EX'] * a['areaHa'] for q in p['parcels'] if q['harvestYear'] == y for a in q['areas'])
        e = 0
        for k in ('harvesting', 'hauling'):
            if ff.get(k): e += ff[k]['fuelKlPerM3'] * ff[k]['fuelEmissionFactor'] * vol
        t = ff.get('transport')
        if t: e += vol / t['truckCapacityM3'] * t['distanceKm'] * 2 / t['vehicleKmPerKl'] * t['fuelEmissionFactor']
        x = ff.get('processing')
        if x: e += vol * x['demandKwhPerM3'] * (x['gridEmissionFactor'] if x['source'] == 'Grid' else x['generatorKlPerKwh'] * x['fuelEmissionFactor'])   # 18-21, rule h
        return e
    yrs = []
    for y in range(1, N + 1):
        dw = wp = rg = 0; cum = {i: 0 for i in st}
        for q in p['parcels']:
            age = y - q['harvestYear'] + 1
            if age < 1: continue
            for a in q['areas']:
                d = st[a['stratumId']]; A = a['areaHa']; cum[a['stratumId']] += A
                dw += A * d['C_DW'] / 10 * (age <= 10) * C2                                  # 23, 24
                wp += (A * d['WP0'] * (age == 1) + A * d['WP100'] / 20 * (age <= 20)) * C2   # 23-25
                rg += A * d['RGR'] * C2                                                      # 22, 26
        yrs.append(dict(year=y, deadWood=dw, woodProducts=wp, regrowth=rg, bsl=rg - dw - wp, fuel=fuel(y), area=cum))
    return dict(inventoryVolume={f'{a}/{b}': v for (a, b), v in inv.items()}, strata=st, years=yrs,
                fuelTotal=sum(fuel(y) for y in {q['harvestYear'] for q in p['parcels']}))

def leakage(p, pmp):
    ml = p['marketLeakage']
    if ml['noNewConcessions'] and ml['noVolumeIncrease'] and ml['noIllegalLogging']: return 0
    tot = sum(s['areaHa'] for s in p['strata']); lf = 0
    for s in p['strata']:
        own = pmp[s['stratumId']]; r = (ml['merchantableShareForestType'] - own) / own
        lf += s['areaHa'] / tot * (.2 if r > .15 + 1e-12 else .7 if r < -.15 - 1e-12 else .4)
    return lf

def scenario_u(sizes, u):
    t = sum(abs(v) for v in sizes.values())
    return math.sqrt(sum((v * u[k]) ** 2 for k, v in sizes.items() if v)) / t if t else 0   # rule b

def credit(bsl, prj, fuel, lf, u, npr, before=None):
    ded = u if u > .15 + 1e-12 else 0
    base_e = -min(0, bsl) + min(0, prj); base_c = max(0, prj) - max(0, bsl)
    e = fuel + base_e
    ER = e * (1 - lf) * (1 - ded) if e > 0 else e                                            # 40, rule c
    CR = base_c * (1 - ded) if base_c > 0 else base_c                                        # 41, rule c
    b = before or dict(buE=0, buC=0, reductionsBase=0, removalsBase=0)
    buE = b['buE'] + max(0, max(0, base_e) - max(0, b['reductionsBase'])) * npr              # 44, rule g
    buC = b['buC'] + max(0, max(0, base_c) - max(0, b['removalsBase'])) * npr                # 43, rule g
    return dict(U=u, ded=ded, reductionsBase=base_e, removalsBase=base_c, ER=ER, CR=CR, buE=buE, buC=buC, vE=ER - buE, vC=CR - buC)

def ex_ante(p):
    b = baseline(p); x = p['exAnte']; g = {q['stratumId']: q['growthTcPerHaYr'] for q in x['growth']}
    lf = leakage(p, {s['stratumId']: s.get('merchantableShare') for s in p['strata']}); Y = b['years']
    grow = [sum(A * g.get(i, 0) for i, A in y['area'].items()) * C2 for y in Y]; dist = x['annualDisturbanceTCo2e']
    sb = {k: sum(y[k] for y in Y) for k in ('deadWood', 'woodProducts', 'regrowth')}; sb['fossilFuel'] = sum(y['fuel'] for y in Y)
    sp = dict(growth=sum(grow), disturbance=dist * len(Y))
    uB, uP = scenario_u(sb, x['baselineUncertainty']), scenario_u(sp, x['projectUncertainty']); u = math.hypot(uB, uP)
    B = P = F = 0; c = None; out = []
    for y, gr in zip(Y, grow):
        B += y['bsl']; P += gr - dist; F += y['fuel']
        c = credit(B, P, F, lf, u, x['nonPermanenceRiskPct'] / 100, c)
        out.append(dict(year=y['year'], bsl=y['bsl'], prj=gr - dist, fuel=y['fuel'], **c))
    return dict(base=b, years=out, B=B, P=P, F=F, LF=lf, sizesBaseline=sb, sizesProject=sp, uBaseline=uB, uProject=uP, U=u, ded=out[-1]['ded'])

def ex_post(p, r, prev=None):
    b = baseline(p); a = r['activity']; day = dt.date.fromisoformat; s0 = day(p['projectStartDate'])
    d1 = day(r['periodStart']); d2 = day(r['periodEnd']) + dt.timedelta(1)
    y0, y1 = round((d1 - s0).days / 365.25), round((d2 - s0).days / 365.25); T = y1 - y0
    cf = {s['speciesId']: s['carbonFraction'] for s in p['species']}; inc = {}
    for i in b['strata']:                                                                     # 29-31
        pl = [q for q in a['samplePlots'] if q['stratumId'] == i]
        inc[i] = sum(sum((t['biomassEndT'] - t['biomassStartT']) * cf[t['speciesId']] for t in q['trees']) / q['areaHa'] for q in pl) / len(pl) / T if pl else 0
    Y = b['years'][y0:y1]
    growth = sum(A * inc[i] for y in Y for i, A in y['area'].items()) * C2                    # 32
    par = p['parameters']; S = {s['stratumId']: s for s in p['strata']}; st = b['strata']
    fire = sum(e['areaHa'] * st[e['stratumId']]['B'] * S[e['stratumId']]['combustionFactor'] * S[e['stratumId']]['ch4GPerKg'] / 1000 * par['gwpCh4'] for e in a.get('fires') or [])
    oth = sum(e['areaHa'] * st[e['stratumId']]['C_DIST'] * C2 for e in a.get('otherDisturbances') or [])   # 35
    il = 0
    if a['illegalLogging']['assessment'] == 'Systematic sampling':                            # 37, rule f
        rows = [(q['bufferAreaHa'] * q['removedTCo2e'] / q['sampledAreaHa'] if q['bufferAreaHa'] else 0, st[q['stratumId']]) for q in a['illegalLogging']['strata']]
        infra = sum(x * (1 + d['V_INF'] / d['V_EX']) for x, d in rows)
        fterm = b['fuelTotal'] * sum(x for x, _ in rows) / sum(d['C_EX'] * C2 * d['A'] for d in st.values())
        il = (infra + fterm) / 5 * T
    prj = growth - fire - oth - il; bs = sum(y['bsl'] for y in Y); fu = sum(y['fuel'] for y in Y)
    pv = prev or dict(B=0, P=0, F=0, iE=0, iC=0, vE=0, vC=0, LF=0)
    B, P, F = pv['B'] + bs, pv['P'] + prj, pv['F'] + fu
    lf_valid = leakage(p, {s['stratumId']: s['merchantableShare'] for s in p['strata']})
    lf_now = leakage(p, {m['stratumId']: m['merchantableShare'] for m in a['merchantableShares']})
    lf = max(lf_valid, lf_now, pv['LF'])                                                      # rule e
    sb = {k: sum(y[k] for y in Y) for k in ('deadWood', 'woodProducts', 'regrowth')}; sb['fossilFuel'] = fu
    sp = dict(growth=growth, disturbance=fire + oth, illegalLogging=il)
    uB, uP = scenario_u(sb, a['baselineUncertainty']), scenario_u(sp, a['projectUncertainty'])
    c = credit(B, P, F, lf, math.hypot(uB, uP), a['nonPermanenceRiskPct'] / 100, prev)
    fl = lambda v: math.floor(v + 1e-9)
    left = max(0, fl(c['vE'] + c['vC']) - pv['iE'] - pv['iC'])                                # rule d
    qC = min(left, max(0, fl(c['vC']) - pv['iC'])); qE = min(left - qC, max(0, fl(c['vE']) - pv['iE']))
    return dict(y0=y0, y1=y1, incrementTcPerHaYr=inc, growth=growth, fire=fire, other=oth, illegal=il, prj=prj, bsl=bs, fuel=fu, B=B, P=P, F=F, LF=lf, lfValidated=lf_valid, lfMonitored=lf_now,
                sizesBaseline=sb, sizesProject=sp, uBaseline=uB, uProject=uP, **c, periodE=c['vE'] - pv['vE'], periodC=c['vC'] - pv['vC'],
                qE=qE, qC=qC, q=qE + qC, iE=pv['iE'] + qE, iC=pv['iC'] + qC)

if __name__ == '__main__':
    path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'input.json')
    with open(path, encoding='utf-8') as f: d = json.load(f)
    o = dict(exAnte=ex_ante(d['project']), periods=[])
    for r in d['reports']: o['periods'].append(ex_post(d['project'], r, o['periods'][-1] if o['periods'] else None))
    print(json.dumps(o, indent=1))
