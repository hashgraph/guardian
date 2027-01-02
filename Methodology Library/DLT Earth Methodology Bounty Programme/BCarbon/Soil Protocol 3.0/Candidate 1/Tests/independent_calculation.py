"""Independent calculation of the BCarbon Soil Carbon Protocol 3.0 in plain Python."""
import math
ACRES_PER_HA = 2.4710538147
CO2 = 44 / 12

def t_cdf(t, df):                       # through the regularised incomplete beta function (continued fraction)
    x = df / (df + t * t); a, b = df / 2, .5
    def cf(a, b, x):
        c, d = 1.0, 1 - (a + b) * x / (a + 1); d = 1 / d; h = d
        for m in range(1, 400):
            n = m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m)); d = 1 / (1 + n * d); c = 1 + n / c; h *= d * c
            n = -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1)); d = 1 / (1 + n * d); c = 1 + n / c; h *= d * c
            if abs(d * c - 1) < 1e-15: break
        return h
    front = math.exp(math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b) + a * math.log(x) + b * math.log(1 - x)) if 0 < x < 1 else 0
    ib = front * cf(a, b, x) / a if x < (a + 1) / (a + b + 2) else 1 - front * cf(b, a, 1 - x) / b
    return 1 - ib / 2

def quantile(n0, nf):                   # two-sided 50 % confidence: 25 % in each tail
    if min(n0, nf) >= 30: return 0.6744897501960817
    df = max(1, min(n0 + nf - 2, 60)); lo, hi = 0.1, 3.0
    for _ in range(80):
        mid = (lo + hi) / 2
        if t_cdf(mid, df) < .75: lo = mid
        else: hi = mid
    return (lo + hi) / 2

def mean(x): return sum(x) / len(x) if x else 0.0
def sd(x): m = mean(x); return math.sqrt(sum((v - m) ** 2 for v in x) / (len(x) - 1)) if len(x) > 1 else 0.0
def needed(change, dev, z_power):       # paired two-sided test, alpha 0.05: all six rows of Table 1 (page 40) follow from this
    return math.ceil((1.959963984540054 + z_power) ** 2 * (dev / change) ** 2 + 1.959963984540054 ** 2 / 2 - 1e-9)

def points(layers, pts, samples):
    out, k = {}, len(layers)
    for i, p in enumerate(pts):
        rows = samples[i * k:i * k + k]
        soil = [r['bulk_density'] * (l['bottom'] - l['top']) * 100 for r, l in zip(rows, layers)]      # t soil per ha
        conc = [(r['total_carbon'] - r['inorganic_carbon']) / 100 for r in rows]
        out[p['point']] = dict(area=p.get('sub_area'), stock=sum(s * c for s, c in zip(soil, conc)), soil=sum(soil), deep=conc[-1], below=p.get('carbon_below', 0) / 100)
    return out

def application(d):
    pts, rows = points(d['layers'], d['points'], d['samples']), []
    for a in d['sub_areas']:
        x = [p['stock'] for p in pts.values() if p['area'] == a['sub_area']]
        dev = sd(x); acres = a['acres'] - a['excluded_acres']
        rows.append(dict(acres=acres, hectares=acres / ACRES_PER_HA, n=len(x), mean=mean(x), sd=dev, n60=needed(d['target_change'], dev, 0.2533471031357997), n80=needed(d['target_change'], dev, 0.8416212335729143)))
    return rows, dict(acres=sum(r['acres'] for r in rows), stock=sum(r['mean'] * r['hectares'] for r in rows), soil_volume=sum(r['hectares'] for r in rows) * 10000 * d['layers'][-1]['bottom'] / 100)

def net_emissions(rows): return max(0.0, sum((r['project_quantity'] - r['baseline_quantity']) * r['factor'] for r in rows if r['waived'] != 'Yes'))

def interim(d, r):
    lost = {x['sub_area']: x['removed_acres'] for x in r['areas']}
    acres = {a['sub_area']: a['acres'] - a['excluded_acres'] - lost[a['sub_area']] for a in d['sub_areas']}
    gain = sum((x['project_rate'] - max(0, x['bau_rate'])) * acres[x['sub_area']] for x in r['areas'])
    share = {'Literature only': 50, 'Partial resampling and literature': r.get('share_partial', 0), 'Full resampling': 75, 'No credits requested': 0}[r['basis']]
    by_share, by_acre = max(0, gain) * share / 100, sum(acres.values())
    em = net_emissions(r['emissions'])
    limited = min(by_share, by_acre) * (1 - r['reduction'] / 100)
    room = max(0, limited - em); short = r.get('open_shortfall', 0)      # an open shortfall of the last period comes first
    return [], dict(acres=by_acre, gain=gain, share=share, by_share=by_share, by_acre=by_acre, net_emissions=em, credits=math.floor(max(0, room - short) + 1e-9), shortfall_left=max(0, short - room))

def final(d, r):
    k0, k1 = points(d['layers'], d['points'], d['samples']), points(d['layers'], r['points'], r['samples'])
    gone = {x['point'] for x in r['removed_points']}; lost = {x['sub_area']: x for x in r['areas']}; rows = []
    for a in d['sub_areas']:
        key = a['sub_area']; acres = a['acres'] - a['excluded_acres'] - lost[key]['removed_acres']
        first = {n: p for n, p in k0.items() if p['area'] == key and n not in gone and n in k1}      # only points that were sampled twice
        last = {n: p for n, p in k1.items() if k0[n]['area'] == key and n not in gone}
        if not last: change = 0; acres = max(acres, 0)
        else: change = mean([p['soil'] for p in last.values()]) / mean([p['soil'] for p in first.values()]) - 1
        end = {}
        for n, p in last.items():
            surplus = p['soil'] - k0[n]['soil'] if abs(change) > .05 else 0
            end[n] = p['stock'] - surplus * (p['deep'] if surplus > 0 else min(p['below'], p['deep']))
        x0, x1 = [p['stock'] for p in first.values()], list(end.values())
        n0, n1 = len(x0), len(x1); s0, s1 = sd(x0), sd(x1)
        sp = math.sqrt(((n0 - 1) * s0 ** 2 + (n1 - 1) * s1 ** 2) / max(1, n0 + n1 - 2))
        q = quantile(n0, n1); cut = q * sp * math.sqrt(1 / n0 + 1 / n1) if n0 else 0
        dc = mean(x1) - mean(x0) - cut; bau = max(0, lost[key]['bau_change']); diff = [end[n] - k0[n]['stock'] for n in end]
        rows.append(dict(acres=acres, n0=n0, mean0=mean(x0), sd0=s0, n1=n1, mean1=mean(x1), sd1=s1, density_change=change * 100, pooled=sp, factor=q, deduction=cut, change=dc, bau=bau,
                         carbon=(dc - bau) * acres / ACRES_PER_HA, n60=needed(d['target_change'], sd(diff), 0.2533471031357997), n80=needed(d['target_change'], sd(diff), 0.8416212335729143),
                         t_paired=mean(diff) / (sd(diff) / math.sqrt(len(diff))) if diff else 0))
    carbon = sum(x['carbon'] for x in rows) - r['amendment_carbon']; gain = carbon * CO2
    disc = sum(x['percent'] for x in r['discounts']); em = net_emissions(r['emissions'])
    creditable = gain * (1 - disc / 100 if gain > 0 else 1) - em
    open_ = creditable - r['issued_before']; true_up = math.floor(max(0, open_) + 1e-9)
    buffer = math.ceil(true_up * r['buffer_percent'] / 100 - 1e-9)
    return rows, dict(carbon=carbon, gain=gain, discount=disc, net_emissions=em, creditable=creditable, true_up=true_up, buffer=buffer, credits=true_up - buffer, shortfall=max(0, r['issued_before'] - max(0, creditable)))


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

if __name__ == '__main__':
    import json, os
    bad = 0; close = lambda a, b: abs(a - b) <= 1e-6 * max(1, abs(b))
    for folder in ('A', 'B'):
        app = load(folder, 'application.json'); issued = 0; short = 0        # carried from one report to the next
        base = dict(layers=app['sampling_plan']['layers'], target_change=app['sampling_plan']['target_change'], sub_areas=app['stratification']['sub_areas'], points=app['baseline']['points'], samples=app['baseline']['samples'])
        want = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), folder, 'expected results.json'), encoding='utf-8'))
        for name, w in want.items():
            if name == 'application': rows, total = application(base)
            elif name.startswith('interim'):
                doc = load(folder, name + '.json'); rows, total = interim(base, dict(doc['credit_request'], open_shortfall=short)); short = total['shortfall_left']; issued += doc['credit_request']['requested_credits']
            else:
                doc = load(folder, name + '.json'); a = doc['accounting']
                rows, total = final(base, dict(doc['data'], emissions=a['emissions'], discounts=a['discounts'], amendment_carbon=a['amendment_carbon'], buffer_percent=a['buffer_percent'], issued_before=issued)); issued += total['true_up']; short = total['shortfall']
            wrong = [k for k, v in w['totals'].items() if not close(total[k], v)] + ['%s %s' % (e['sub_area'], k) for r, e in zip(rows, w['rows']) for k, v in e.items() if k != 'sub_area' and not close(r[k], v)]; bad += len(wrong)
            print(folder, name, '%s %d' % ('credits' if name.startswith('final') else 'limit for Interim Credits', total['credits']) if 'credits' in total else 'stock %.0f tC' % total['stock'], 'differences: ' + ', '.join(wrong) if wrong else 'equal to the expected results')
    raise SystemExit(bad > 0)
