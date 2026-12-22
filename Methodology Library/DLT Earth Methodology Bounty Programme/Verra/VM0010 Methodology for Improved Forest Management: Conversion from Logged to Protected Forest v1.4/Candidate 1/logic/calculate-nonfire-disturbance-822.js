/**
 * VM0010 v1.4 Section 8.2.2, Equation (35) - non-fire natural disturbance
 * (multiplication kernel on explicitly verified stock inputs):
 *
 *   DC_DIST,t|PRJ = SUM_i [ A_dist,i,t * SUM_j(C_AB,i,j|BSL) ] * 44/12    (35)
 *
 * PROVENANCE. PHASE3-CALCULATION-SPEC.md, Equation (35): S1 p.43. The
 * baseline aboveground carbon stock density C_AB,i,j|BSL [tC/ha] has no
 * preceding numbered equation output in the slice; its exact derivation
 * remains HOLD B07. This kernel therefore requires the verified baseline
 * stocks as explicit inputs (`nonfireDisturbance[].baselineStocksTCo2eHa`)
 * and rejects when they are missing - it does not alias the input to
 * Eq. (3), (4), (29) or (34) outputs. Emissions occur in the event year
 * (stand-replacing non-fire disturbance).
 *
 * Guardian customLogicBlock expression. Style follows the repository
 * precedent (see logic/calculate-woodproducts-immediate-813.js).
 */

function calc() {
    const project = documents[documents.length - 1].document.credentialSubject[0];

    if (!Array.isArray(project.nonfireDisturbance) || project.nonfireDisturbance.length < 1) {
        throw new Error('at least one nonfireDisturbance entry (stratum i) is required');
    }

    const rows = [];
    const seenStrata = new Set();
    project.nonfireDisturbance.forEach(function (entry) {
        if (!entry || typeof entry !== 'object') {
            throw new Error('nonfireDisturbance entries must be objects');
        }
        const i = entry.stratum;
        if (!Number.isInteger(i) || i < 1) {
            throw new Error('stratum i must be a positive integer (arbitrary finite count per spec), got ' + i);
        }
        if (seenStrata.has(i)) {
            throw new Error('duplicate nonfireDisturbance entry for stratum i=' + i);
        }
        seenStrata.add(i);

        const area = entry.areaDistHa;
        if (typeof area !== 'number' || !isFinite(area) || area < 0) {
            throw new Error('areaDistHa (A_dist,i,t, ha) must be a finite number >= 0 at i=' + i);
        }
        const stocks = entry.baselineStocksTCo2eHa;
        if (!Array.isArray(stocks) || stocks.length < 1) {
            throw new Error('verified baseline stocks C_AB,i,j|BSL must be supplied at i=' + i +
                ' (upstream derivation is HOLD B07; no alias is applied)');
        }
        let stockSum = 0;
        stocks.forEach(function (s) {
            if (typeof s !== 'number' || !isFinite(s) || s < 0) {
                throw new Error('baselineStocksTCo2eHa values must be finite numbers >= 0 (tC/ha) at i=' + i);
            }
            stockSum += s;
        });

        rows.push({
            stratum: i,
            areaDistHa: area,
            baselineStocksTCo2eHa: stocks.slice(),
            // Equation (35): A_dist,i,t * SUM_j(C_AB,i,j|BSL) * 44/12, tCO2e
            dcDistTPrj: area * stockSum * (44 / 12),
        });
    });

    done({
        ref: project.id,
        year: project.monitoringYear,
        rows: rows,
        totalDCDistTPrjTCo2e: rows.reduce(function (s, r) { return s + r.dcDistTPrj; }, 0),
    });
}

calc();
