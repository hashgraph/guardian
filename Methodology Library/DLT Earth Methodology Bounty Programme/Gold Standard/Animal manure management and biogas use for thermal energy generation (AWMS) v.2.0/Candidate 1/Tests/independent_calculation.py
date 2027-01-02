"""Independent calculation of GS4GG PAA M400-10 v2.0 in plain Python (standard library only).
Written from the methodology text, row by row, without using the policy formulas."""
import math
GWP_CH4, GWP_N2O, D_CH4, K = 28.0, 265.0, 0.00067, 0.069

def t_quantile(p, df):
    """Student t quantile by bisection on a numerically integrated density."""
    c = math.exp(math.lgamma((df + 1) / 2) - math.lgamma(df / 2)) / math.sqrt(df * math.pi)
    f = lambda x: c * (1 + x * x / df) ** (-(df + 1) / 2)
    def cdf(x, n=400):
        h = x / n
        return 0.5 + h / 3 * (f(0) + f(x) + sum((4 if i % 2 else 2) * f(i * h) for i in range(1, n)))
    lo, hi = 0.0, 60.0
    for _ in range(60):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if cdf(mid) < p else (lo, mid)
    return (lo + hi) / 2

def bound(mean, sd, n, side):
    if n < 2 or sd == 0: return mean
    se = sd / math.sqrt(n)
    if t_quantile(0.95, n - 1) * se <= 0.10 * mean: return mean
    t = t_quantile(0.90, n - 1)
    return max(0.0, mean - t * se) if side == 'low' else mean + t * se

def solve(d, a):
    """d: values of the validated design, a: activity data of the period. Returns rows per year and totals."""
    aif = 0.95 if d['carried_forward'] == 'Yes' else 1.0                                              # 17.3.3.2
    areas = {r['area']: r for r in d['target_areas']}
    m1, tm1 = d['awms_method'] == 'Method 1', d['thermal_method'] == 'Method 1'
    opt = d.get('baseline_fuel_option', '')
    fac = {k: dict(ms=1.0, fuel=1.0, hn=1.0) for k in areas}
    if a.get('consistency_done') == 'Yes':
        for r in a['consistency']:
            fac[r['area']] = dict(ms=min(1, r['ms_observed'] / r['ms_design']), fuel=min(1, r['fuel_observed'] / r['fuel_design']),
                                  hn=min(1, r['hn_observed'] / areas[r['area']]['hn_b']))
    herd = {}
    for r in d['livestock']:
        n = r['n_da'] * r['n_p'] / 365                                                             # Eq. 5
        if r['vs_option'] == 'Eq. 6': vs = r['vs_rate'] * r['tam'] / 1000 * r['nd_y']
        elif r['vs_option'] == 'Eq. 7': vs = (r['ge'] * (1 - r['de'] / 100) + r['ue'] * r['ge']) * (1 - r['ash']) / r['ed'] * r['nd_y']
        else: vs = r['vs_default']
        herd[r['area'], r['livestock_type']] = dict(n=n, adj=bound(n, r['sd'], r['sample_n'], 'low'), vs=vs, b0=r['b_0'], nd=r['nd_y'])
    def awms_rate(area, key):
        tot = 0
        for r in d['baseline_systems']:
            if r['area'] != area: continue
            h = herd[area, r['livestock_type']]
            vs = h[key] * h['vs'] * r['ms_bl'] * aif
            tot += GWP_CH4 * (0.89 * vs * r['ef_lt'] / 1000 if m1 else D_CH4 * 0.94 * vs * h['b0'] * r['mcf'])   # Eq. 3, 4
        return tot
    ef = lambda r: r['ef_co2'] * r['fnrb'] + r['ef_non_co2']
    wood = lambda area: areas[area]['cap_class'] == 'Fuelwood'
    cap = lambda area: 1.25 if wood(area) else 0.40
    ref = lambda area: 0.0156 if wood(area) else 0.0295
    hn = lambda area: fac[area]['hn'] * (areas[area]['hn_standard_adults'] if tm1 and opt == 'Option C' else areas[area]['hn_b'])
    # usage: weighted over the cohorts of each calendar year and technology (BGTA 32, 8.1.4)
    ufac = {}
    tech = {k: v['technology'] for k, v in areas.items()}
    for y, t in {(r['year'], tech[r['area']]) for r in a['usage']}:
        rows_y = [r for r in a['usage'] if r['year'] == y and tech[r['area']] == t]
        w = sum(r['technology_days'] for r in rows_y) or 1; n = sum(r['sample_n'] for r in rows_y)
        ubar = sum(r['technology_days'] * r['u_mean'] for r in rows_y) / w
        se = math.sqrt(sum((r['technology_days'] / w) ** 2 * r['u_sd'] ** 2 / r['sample_n'] for r in rows_y))
        ufac[y, t] = bound(ubar, se * math.sqrt(n), n, 'low') / (ubar or 1)
    days = lambda y, area, used=True: sum(r['technology_days'] * (min(1, r['u_mean'] * ufac[y, tech[area]]) if used else 1) for r in a['usage'] if r['year'] == y and r['area'] == area)
    # thermal baseline
    th_mean, th_adj, cap2, over = {}, {}, {}, 0
    for area in areas:
        thr = 0.75 if wood(area) else 0.20
        if tm1:
            mean = adj = energy = 0
            for r in d['baseline_fuels']:
                if r['area'] != area: continue
                if opt == 'Option A': p = r['p_b_mean'] * aif; q = aif * bound(r['p_b_mean'], r['p_b_sd'], r['sample_n'], 'low') * fac[area]['hn']   # Eq. 13
                else:
                    p = {'Fuelwood': 0.5, 'Charcoal': 0.13}[r['fuel']] * hn(area) / 365
                    q = p * (0.95 if opt == 'Option C' else 1)                                      # Eq. 16
                mean += p * r['ncv'] * ef(r); adj += q * r['ncv'] * ef(r); energy += q * r['ncv']
            f = 1
            if opt == 'Option A':
                pc = energy / ref(area) * 365 / hn(area); over += pc > thr; f = min(1, cap(area) / pc)   # Eq. 17
            th_mean[area], th_adj[area] = mean, adj * f * fac[area]['fuel']                         # Eq. 8
        else:
            rows = [r for r in d['baseline_devices'] if r['area'] == area]
            num = sum(r['prop'] * r['ncv'] * ef(r) for r in rows)
            e1 = sum(r['prop'] * r['ncv'] * r['eta_b_mean'] for r in rows)
            e2 = sum(r['prop'] * r['ncv'] * min(1, bound(r['eta_b_mean'], r['eta_b_sd'], r['sample_n'], 'up')) for r in rows)   # Eq. 14
            etap = bound(d['eta_p_mean'], d['eta_p_sd'], d['eta_p_n'], 'low')                       # Eq. 15
            high = False
            for y in {r['year'] for r in a['biogas_metered'] if r['area'] == area}:                 # t per person in each year (7.4.2.1)
                useful = sum(r['q_biogas'] for r in a['biogas_metered'] if r['area'] == area and r['year'] == y) * d['ncv_biogas'] / 1000 * etap
                person_years = sum(r['technology_days'] for r in a['usage'] if r['area'] == area and r['year'] == y) / 365 * hn(area)
                pc = useful / e2 * sum(r['prop'] * r['ncv'] for r in rows) / ref(area) / (person_years or 1)
                high = high or pc > thr; cap2[y, area] = min(1, cap(area) / pc) if pc else 1
            over += high
            th_mean[area], th_adj[area] = d['eta_p_mean'] * num / e1, etap * num / e2 * fac[area]['fuel']   # Eq. 9 to 11
    pot = {k: GWP_CH4 * D_CH4 * sum(herd[k, r['livestock_type']]['b0'] * herd[k, r['livestock_type']]['adj'] * herd[k, r['livestock_type']]['vs'] * min(1, bound(r['ms_p_mean'], r['ms_p_sd'], r['sample_n'], 'up'))
                                    for r in a['manure_to_digester'] if r['area'] == k) for k in areas}
    def storage(area):
        t = 0
        for r in a.get('storage', []):
            if r['area'] != area or r['ai'] <= 1 or r['dry_matter'] >= 0.2: continue
            h = herd[area, r['livestock_type']]
            t += 365 / r['ai'] * sum(h['adj'] * h['vs'] / h['nd'] * r['ms_l'] * (1 - math.exp(-K * (r['ai'] - x))) * r['mcf_l'] * h['b0'] for x in range(1, min(45, int(r['ai'])) + 1))
        return GWP_CH4 * D_CH4 * t
    out = []
    years = a['years']
    left = {r['batch']: None for r in a['embodied']}
    for r in a['embodied']:
        if r['kind'] == 'Digester up to 20 m3': u = r['ef_lca'] if r['ef_source'] == 'Verified LCA' else 2.9          # Eq. 34
        elif r['kind'] == 'Digester above 20 m3': u = r['e_baseline'] * (r['cap_activity'] / r['cap_baseline']) ** 0.6  # Eq. 35
        else: u = 0.017                                                                                              # Eq. 36
        r = left[r['batch']] = dict(r, total=u * r['units'])
        r['open'] = max(0, r['total'] - r['deducted_before'])
    rows = lambda key, y: [r for r in a.get(key, []) if r['year'] == y]
    for i, yr in enumerate(years):
        y, nd = yr['year'], yr['days']
        o = dict(year=y, days=nd)
        beA = sum(days(y, k) / 365 * awms_rate(k, 'n') for k in areas)
        uA = sum(days(y, k) / 365 * awms_rate(k, 'adj') * fac[k]['ms'] for k in areas)
        if tm1:
            beT = sum(days(y, k) * th_mean[k] for k in areas); uT = sum(days(y, k) * th_adj[k] for k in areas)
        else:
            e = lambda k: sum(r['q_biogas'] for r in rows('biogas_metered', y) if r['area'] == k) * d['ncv_biogas'] / 1000
            beT = sum(e(k) * th_mean[k] for k in areas); uT = sum(e(k) * th_adj[k] * cap2.get((y, k), 1) for k in areas)
        o.update(be_awms_unadj=beA, be_ta_unadj=beT, be_unadj=beA + beT, be_unc=uA + uT, bau=uA + uT)
        cA, cT = uA * (1 - d['daf']), uT * (1 - d['daf'])                                            # Eq. 18 to 20
        o.update(be=cA + cT, delta=uA + uT - cA - cT, be_awms=cA, be_ta=cT)                          # Eq. 21
        pl = GWP_CH4 * sum(r['ch4_tonnes'] for r in rows('leakage_monitored', y)) if a['leakage_option'] == 'Option 2' else 0.10 * sum(days(y, k) / 365 * pot[k] for k in areas)   # Eq. 25
        pw = sum(r['quantity'] * r['ncv'] * r['ef'] * (1 + r['tdl']) for r in rows('energy_use', y))
        tr = 0
        if not m1 or a.get('transport_included') == 'Yes':
            for r in rows('transport', y):
                km = r['q'] / r['ct'] * r['d_w'] + (r['q_res'] / r['ct_res'] * r['d_res'] if r['q_res'] else 0)
                tr += r['ef_km'] * km / 1000                                                          # Eq. 26
        st = 0 if m1 else sum(days(y, k, False) / 365 * storage(k) for k in areas)                   # Eq. 27
        n2o = sum(r['n_kg'] * (0.005 if r['route'].startswith('Aerobic') else 0.01) for r in rows('digestate_nitrogen', y)) * 44 / 28 * GWP_N2O / 1000
        ven = GWP_CH4 * o_vent(a, y)                                                                 # 3.2.11.1
        aeA = pl + ven + pw + tr + st + n2o
        if tm1: aeT = sum(days(y, r['area']) * bound(r['p_p_mean'], r['p_p_sd'], r['sample_n'], 'up') * r['ncv'] * ef(r) for r in a['activity_fuels'])   # Eq. 28 to 30
        else: aeT = sum(r['q_biogas'] for r in rows('biogas_metered', y)) * d['ncv_biogas'] / 1000 * 0.13   # Eq. 31
        aeT += sum(r['tonnes'] * r['ncv'] * ef(r) for r in rows('other_devices', y))
        o.update(ae_pl=pl, ae_venting=ven, ae_power=pw, ae_transport=tr, ae_storage=st, ae_n2o=n2o, ae_awms=aeA, ae_ta=aeT, ae=aeA + aeT)
        em = 0
        for r in left.values():                                                                      # 9.3.5
            if y >= r['from_year']:
                cut = r['open'] if r['lifetime'] < 5 else min(r['open'], r['total'] / 5 * nd / 365)
                em += cut; r['open'] -= cut
            if i == len(years) - 1 and a['final_issuance'] == 'Yes' and r['lifetime'] >= 5: em += r['open']; r['open'] = 0
        res = sum(r['tonnes'] * r['ef_substitute'] for r in rows('feedstock', y) if r['genuine_waste'] == 'No')
        dig = 0
        if a['digestate_tier'] == 'Tier 2':
            q = GWP_CH4 * sum(r['q_ch4'] for r in rows('digestate_methane', y)) if a['digestate_measured'] == 'Yes' else sum(days(y, k) / 365 * pot[k] for k in areas)
            dig = 2.4 * a['digestate_ch4_factor'] * q                                                 # Eq. 38
        elif a['digestate_tier'] == 'Tier 3': dig = sum(GWP_CH4 * r['ch4_tier3'] + GWP_N2O * r['n2o_tier3'] for r in rows('digestate_methane', y))
        pos = sum(r['q_digestate'] * r['sf_displaced'] * r['ef_sf'] for r in rows('fertiliser', y))   # Eq. 39
        if not tm1 or a['hawthorne_option'] == 'Digital monitoring or non-cooking use': he = 1.0
        elif a['hawthorne_option'] == 'Default': he = 0.90 if y <= 2027 else 0.85 if y <= 2029 else 0.75
        else: he = min(1, a['ptc_m'] / a['ptc_kpt'])                                                  # Eq. 41
        bal = cT - aeT
        erT = bal * he if bal > 0 else bal
        mk = 0.02 * max(0, erT) if a['stoves_documented'] == 'No' else 0
        net = max(0, res + dig - pos + mk)                                                           # Eq. 37
        o.update(le_embodied=em, le_resource=res, le_digestate=dig, le_positive=pos, le_thermal=mk, le_net=net, le=em + net, he_ind=he, er_awms=cA - aeA, er_ta=erT)
        o['er'] = cA - aeA + erT - em - net                                                          # Eq. 40
        out.append(o)
    debt = a['deficit_brought_forward'] + sum(-o['er'] for o in out if o['er'] < 0)
    for o in out:
        x = max(0, o['er']); use = min(x, debt); debt -= use
        o['er_issuable'] = math.floor(x - use + 1e-6)
    batches = [dict(batch=r['batch'], total=r['total'], before=r['deducted_before'], deducted=max(0, r['total'] - r['deducted_before']) - r['open'], open=r['open']) for r in left.values()]
    tot = lambda k: sum(o[k] for o in out)
    nd = tot('days'); units = sum(r['technology_days'] for r in a['usage']) / 365
    per = tot('er_awms') / units
    return out, dict(total_be_unadj=tot('be_unadj'), total_be_unc=tot('be_unc'), total_be=tot('be'), total_ae=tot('ae'), total_le=tot('le'), total_er=tot('er'), total_delta=tot('delta'),
                     er_per_year=tot('er') / nd * 365, awms_er_per_digester=per, method_1_not_allowed=int(m1 and per > 5), areas_above_threshold=over,
                     areas_new_survey=sum(min(f.values()) < 0.8 for f in fac.values()), deficit_carried_forward=debt, issuable_total=tot('er_issuable'), rows_to_correct=wrong_rows(d, a), total_days=nd, batches=batches)


def wrong_rows(d, a):
    """Rows that do not fit together: unknown or repeated keys, years, shares above 1, and rows that are missing."""
    from collections import Counter
    tm1, am2 = d['thermal_method'] == 'Method 1', d['awms_method'] == 'Method 2'
    areas = Counter(r['area'] for r in d['target_areas']); types = Counter((r['area'], r['livestock_type']) for r in d['livestock']); years = Counter(r['year'] for r in a['years'])
    n = 0
    for t in [d['target_areas'], d['livestock'], a['usage']] + ([d['baseline_fuels'], a['activity_fuels']] if tm1 else [d['baseline_devices'], a['biogas_metered']]) + ([a['consistency']] if a['consistency_done'] == 'Yes' else []):
        n += sum(areas[r['area']] != 1 for r in t)
    for t in [d['livestock'], d['baseline_systems'], a['manure_to_digester']] + ([a['storage']] if am2 and a['storage_present'] == 'Yes' else []):
        n += sum(types[r['area'], r['livestock_type']] != 1 for r in t)
    for t in [a['years'], a['usage']] + ([] if tm1 else [a['biogas_metered']]): n += sum(years[r['year']] != 1 for r in t)
    n += sum(r['days'] > 366 or r['days'] < 1 for r in a['years']) + sum(r['u_mean'] > 1 for r in a['usage']) + sum(r['ms_p_mean'] > 1 for r in a['manure_to_digester'])
    n += sum(sum(x['ms_bl'] for x in d['baseline_systems'] if (x['area'], x['livestock_type']) == (r['area'], r['livestock_type'])) > 1.000001 for r in d['livestock'])
    n += a['digestate_tier'] == 'Tier 3' and a['digestate_measured'] != 'Yes'
    n += am2 and a['transport_included'] != 'Yes'
    fed = {(r['area'], r['livestock_type']) for r in a['manure_to_digester']}; kept = {(r['area'], r['livestock_type']) for r in d['baseline_systems']}
    n += sum(((r['area'], r['livestock_type']) not in fed) + ((r['area'], r['livestock_type']) not in kept) for r in d['livestock'])
    if tm1: n += sum(all(x['area'] != r['area'] for x in t) for t in (d['baseline_fuels'], a['activity_fuels']) for r in d['target_areas'])
    if a['consistency_done'] == 'Yes': n += sum(all(x['area'] != r['area'] for x in a['consistency']) for r in d['target_areas'])
    if not tm1: n += sum(abs(sum(x['prop'] for x in d['baseline_devices'] if x['area'] == r['area']) - 1) > 1e-6 for r in d['target_areas'])
    return n

def o_vent(a, y): return sum(r['vented_ch4'] for r in a['years'] if r['year'] == y)


# ---------------------------------------------------------------- run on the test documents of this folder
def load(folder, name):
    """One test document with its tables; numbers are converted, text is kept."""
    import csv, json, os
    here = os.path.dirname(os.path.abspath(__file__)); keys = json.load(open(os.path.join(here, 'tables.json'), encoding='utf-8'))
    def num(x):
        try: return float(x)
        except ValueError: return x
    def walk(v):
        if isinstance(v, dict): return {k: walk(x) for k, x in v.items()}
        if isinstance(v, str) and v.startswith('TABLE:'):
            rows = list(csv.reader(open(os.path.join(here, v[6:]), encoding='utf-8', newline='')))
            return [dict(zip(keys[v[6:]], map(num, r))) for r in rows[1:]]
        return v
    return walk(json.load(open(os.path.join(here, folder, name), encoding='utf-8')))

class Data(dict):
    """Fields that the form hides are absent; the calculation reads them as empty."""
    def __missing__(self, key): return []

if __name__ == '__main__':
    import json, os
    bad = 0
    for folder in ('A', 'B'):
        balance, deducted = 0, {}                                      # carried from one report to the next
        design = load(folder, 'design.json'); base = Data(design['baseline'], daf=0.0345)
        want = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), folder, 'expected results.json'), encoding='utf-8'))
        for name in want:
            data = Data((design if name == 'design' else load(folder, name + '.json'))['activity'])
            if name != 'design':
                data['deficit_brought_forward'] = balance
                for r in data['embodied']: r['deducted_before'] = deducted.get(r['batch'], 0)
            years, total = solve(base, data)
            if name != 'design': balance, deducted = total['deficit_carried_forward'], {r['batch']: r['before'] + r['deducted'] for r in total['batches']}
            wrong = [k for k, v in want[name]['totals'].items() if k != 'batches' and abs(total[k] - v) > 1e-6 * max(1, abs(v))]; bad += len(wrong)
            print(folder, name, 'emission reductions %.2f tCO2e, GSVERs %d' % (total['total_er'], total['issuable_total']), 'differences: ' + ', '.join(wrong) if wrong else 'equal to the expected results')
    for case in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'options.json'), encoding='utf-8')):
        total = solve(Data(case['baseline']), Data(case['activity']))[1]
        wrong = [k for k, v in case['expected'].items() if abs(total[k] - v) > 1e-6 * max(1, abs(v))]; bad += len(wrong)
        print(case['name'], 'GSVERs %d' % total['issuable_total'], 'differences: ' + ', '.join(wrong) if wrong else 'equal to the expected results')
    raise SystemExit(bad > 0)
