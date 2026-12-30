"""Records the results of reference.py in cases.json, in the field names of the policy.

    python3 test/reference/record.py [cases.json with the inputs]
"""
import json, os, sys
import reference as ref

HERE = os.path.dirname(os.path.abspath(__file__))
NAMES = dict(BE_CH4='baselineCh4', BE_N2O='baselineN2o', PE_Aer='projectAerobic', PE_Sl='projectSludge', PE_N2O='projectN2o', PE_unchanged='projectUnchanged', LE_BL_N2O='leakageN2oBaseline',
             LE_PJ_N2O='leakageN2oProject', LE_BL_CH4='leakageCh4Baseline', LE_PJ_CH4='leakageCh4Project', BE_EC='baselineElectricity', BE_HG='baselineHeat', BE='baselineTotal', PE_AD='projectDigester',
             LE_AD='leakageDigester', PE_flare='projectFlare', PE_EC_FC='projectEnergy', PE_TR='projectTransport', PE='projectTotal', LE='leakageTotal', MD='methaneDestroyed', term1='baselineTerm',
             term2='methaneDestroyedTerm', ER='emissionReductions', credits='creditsToIssue')
FARM = ['BE_CH4', 'BE_N2O', 'PE_Aer', 'PE_N2O']
LIVESTOCK = dict(N='animals', vb='vsBaselineKg', vp='vsProjectKg', nb='nexBaselineKg', np='nexProjectKg')

def policy_names(r):
    out = {NAMES[k]: v for k, v in r.items() if k in NAMES}
    out['farmResults'] = [dict({NAMES[k]: f[k] for k in FARM}, farmId=f['farmId'], livestockResults=[{n: l[k] for k, n in LIVESTOCK.items()} for l in f['livestock']]) for f in r['farms']]
    return out

if __name__ == '__main__':
    cases = json.load(open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'cases.json')))
    for c in cases:
        c['expected'] = {'exAnte': policy_names(ref.ex_ante(c['project'])), 'exPost': policy_names(ref.ex_post(c['project'], c['report']))}
    json.dump(cases, open(os.path.join(HERE, 'cases.json'), 'w'), separators=(',', ':'))
    print(len(cases), 'cases recorded')
