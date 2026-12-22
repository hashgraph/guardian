/**
 * VM0010 v1.4 Section 8.2.3, Equations (38)-(39) - annual and cumulative
 * project net change (kernel on reconciled annual inputs):
 *
 *   DC_NET,t|PRJ = DC_AB,t|PRJ - (DC_DIST-FR,t|PRJ + DC_DIST,t|PRJ
 *                                 + DC_DIST-IL,t|PRJ)                      (38)
 *   DC_NET|PRJ   = SUM_{t=1..t*} DC_NET,t|PRJ                             (39)
 *
 * PROVENANCE. PHASE3-CALCULATION-SPEC.md, Equations (38)-(39): S1 pp.46-47.
 * Annual bucket values are explicit inputs (`annualNetChange`) already
 * normalized by the caller into the same one-year/event accounting bucket
 * (Eq. (32) growth rate, Eq. (33) fire, Eq. (35) non-fire, Eqs. (36)/(37)
 * illegal logging). This kernel performs only the Eq. (38) subtraction and
 * the Eq. (39) cumulative sum over complete, non-overlapping annual
 * buckets; duplicate years reject. The result is signed and retained as
 * computed - period reconciliation against the annual baseline remains
 * HOLD B05 downstream (Eqs. (40)/(41) consume this cumulative value).
 *
 * Guardian customLogicBlock expression. Style follows the repository
 * precedent (see logic/calculate-woodproducts-immediate-813.js).
 */

function calc() {
    const project = documents[documents.length - 1].document.credentialSubject[0];

    if (!Array.isArray(project.annualNetChange) || project.annualNetChange.length < 1) {
        throw new Error('at least one annualNetChange record (annual bucket) is required');
    }

    const seenYears = new Set();
    const rows = project.annualNetChange.map(function (entry) {
        if (!entry || typeof entry !== 'object') {
            throw new Error('annualNetChange entries must be objects');
        }
        const year = entry.year;
        if (!Number.isInteger(year)) {
            throw new Error('annualNetChange.year must be an integer, got ' + year);
        }
        if (seenYears.has(year)) {
            throw new Error('duplicate annual bucket for year ' + year + ' (Eq. (39) requires non-overlapping annual buckets)');
        }
        seenYears.add(year);

        const gain = entry.dcAbTPrj;
        if (typeof gain !== 'number' || !isFinite(gain)) {
            throw new Error('dcAbTPrj (Eq. (32) annual gain, tCO2e) must be a finite number at year ' + year);
        }
        const distFields = [
            ['dcDistFrTPrj', 'DC_DIST-FR,t|PRJ (Eq. (33))'],
            ['dcDistTPrj', 'DC_DIST,t|PRJ (Eq. (35))'],
            ['dcDistIlTPrj', 'DC_DIST-IL,t|PRJ (Eqs. (36)/(37))'],
        ];
        const distValues = {};
        distFields.forEach(function (pair) {
            const v = entry[pair[0]];
            if (typeof v !== 'number' || !isFinite(v) || v < 0) {
                throw new Error(pair[0] + ' (' + pair[1] + ', tCO2e) must be a finite number >= 0 at year ' + year);
            }
            distValues[pair[0]] = v;
        });

        // Equation (38): DC_NET,t|PRJ = DC_AB,t|PRJ - (fire + non-fire + illegal)
        return {
            year: year,
            dcAbTPrj: gain,
            dcDistFrTPrj: distValues.dcDistFrTPrj,
            dcDistTPrj: distValues.dcDistTPrj,
            dcDistIlTPrj: distValues.dcDistIlTPrj,
            dcNetTPrj: gain - (distValues.dcDistFrTPrj + distValues.dcDistTPrj + distValues.dcDistIlTPrj),
        };
    });

    rows.sort(function (a, b) { return a.year - b.year; });

    done({
        ref: project.id,
        year: project.monitoringYear,
        rows: rows,
        // Equation (39): cumulative sum over annual buckets, tCO2e
        totalDCNetPrjTCo2e: rows.reduce(function (s, r) { return s + r.dcNetTPrj; }, 0),
    });
}

calc();
