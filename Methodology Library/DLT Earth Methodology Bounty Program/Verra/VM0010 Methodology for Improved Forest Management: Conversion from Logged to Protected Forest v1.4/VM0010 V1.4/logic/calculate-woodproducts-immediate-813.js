/**
 * VM0010 v1.4 Section 8.1.3, Equation (9) - immediate wood-product emissions:
 *
 *   DC_WP0,i|BSL = SUM_k ( C_EX,i,k|BSL * (WW_k + SLF_k) )               (9)
 *
 * PROVENANCE. PHASE3-CALCULATION-SPEC.md, Equation (9): S1 p.25,
 * DC_WP0,i|BSL = SUM_k[C_EX,i,k|BSL * (WW_k + SLF_k)]; tC/ha. WW_k is the
 * waste fraction and SLF_k the slash/biomass left-in-forest fraction for
 * wood product class k (Section 9.1 factors, Winjum et al. 1998, reported
 * for traceability by the caller - no defaults are applied here).
 *
 * EXPLICIT-INPUT KERNEL ONLY (B01). Class-specific carbon C_EX,i,k|BSL is
 * an explicitly verified input supplied in `woodProductsImmediate[].classes`.
 * This module does NOT allocate total extracted carbon to classes by volume
 * fractions: that automatic adapter is HOLD B01 pending an approved
 * class-carbon allocation method. The supplied class carbons must reconcile
 * to the entry total (the Equation (8) species sum) or the module rejects.
 *
 * Equally, WW_k/SLF_k are explicit inputs: missing values reject, including
 * for the "other" class (the methodology tabulates no default for it, and no
 * value is invented here). Fractions must lie in [0,1] with WW+SLF <= 1.
 *
 * Downstream use: DC_WP0 is the input to Equation (10) (DLT_WP), whose
 * multiclass interpretation remains HOLD B02; this module does not chain
 * into Equation (10)/(11).
 *
 * Guardian customLogicBlock expression. Style follows the repository
 * precedent (see logic/calculate-woodproducts-813.js).
 */

const PRODUCT_CLASSES = ['sawnwood', 'woodbasePanels', 'otherIndustrialRoundwood', 'paperAndPaperboard', 'other'];

function calc() {
    const project = documents[documents.length - 1].document.credentialSubject[0];

    if (!Array.isArray(project.woodProductsImmediate) || project.woodProductsImmediate.length < 1) {
        throw new Error('at least one woodProductsImmediate entry (stratum i) is required');
    }

    const rows = [];
    const seenStrata = new Set();
    project.woodProductsImmediate.forEach(function (entry) {
        if (!entry || typeof entry !== 'object') {
            throw new Error('woodProductsImmediate entries must be objects');
        }
        const i = entry.stratum;
        if (!Number.isInteger(i) || i < 1) {
            throw new Error('stratum i must be a positive integer (arbitrary finite count per spec), got ' + i);
        }
        if (seenStrata.has(i)) {
            throw new Error('duplicate woodProductsImmediate entry for stratum i=' + i);
        }
        seenStrata.add(i);

        const total = entry.totalCExJiBsl;
        if (typeof total !== 'number' || !isFinite(total) || total < 0) {
            throw new Error('totalCExJiBsl (C_EX,i|BSL total, tC/ha) must be a finite number >= 0 at i=' + i);
        }
        if (!Array.isArray(entry.classes) || entry.classes.length === 0) {
            throw new Error('at least one product class with explicit class carbon is required at i=' + i);
        }

        const seenClasses = new Set();
        let classCarbonSum = 0;
        const terms = entry.classes.map(function (c) {
            if (!c || typeof c !== 'object') {
                throw new Error('wood product class entries must be objects at i=' + i);
            }
            const k = c.productClass;
            if (PRODUCT_CLASSES.indexOf(k) === -1) {
                throw new Error('unknown wood product class ' + k + ' at i=' + i);
            }
            if (seenClasses.has(k)) {
                throw new Error('duplicate product class ' + k + ' at i=' + i);
            }
            seenClasses.add(k);

            const cExK = c.cExKJiBsl;
            if (typeof cExK !== 'number' || !isFinite(cExK)) {
                throw new Error('class carbon C_EX,i,k|BSL must be supplied (explicit inputs only, B01) for class ' + k + ' at i=' + i);
            }
            if (cExK < 0) {
                throw new Error('class carbon C_EX,i,k|BSL must be >= 0 for class ' + k + ' at i=' + i);
            }
            const wwK = c.wwK;
            const slfK = c.slfK;
            if (typeof wwK !== 'number' || !isFinite(wwK) || wwK < 0 || wwK > 1) {
                throw new Error('WW_k must be supplied within [0, 1] for class ' + k + ' at i=' + i + ' (no default is applied)');
            }
            if (typeof slfK !== 'number' || !isFinite(slfK) || slfK < 0 || slfK > 1) {
                throw new Error('SLF_k must be supplied within [0, 1] for class ' + k + ' at i=' + i + ' (no default is applied; "other" has no tabulated default)');
            }
            if (wwK + slfK > 1 + 1e-12) {
                throw new Error('WW_k + SLF_k must not exceed 1 for class ' + k + ' at i=' + i);
            }

            classCarbonSum += cExK;
            return {
                productClass: k,
                cExKJiBsl: cExK,
                wwK: wwK,
                slfK: slfK,
                // Equation (9): C_EX,i,k|BSL * (WW_k + SLF_k)
                termTCo2eHa: cExK * (wwK + slfK),
            };
        });

        const tolerance = 1e-6 * Math.max(1, total);
        if (Math.abs(classCarbonSum - total) > tolerance) {
            throw new Error('class carbon does not reconcile to total extracted carbon at i=' + i +
                ': sum(C_EX,i,k|BSL)=' + classCarbonSum + ' vs totalCExJiBsl=' + total +
                ' (automatic allocation is HOLD B01; supply verified class carbon)');
        }

        rows.push({
            stratum: i,
            totalCExJiBsl: total,
            classes: terms,
            // Equation (9): SUM_k ( C_EX,i,k|BSL * (WW_k + SLF_k) ), tC/ha
            dcWp0JiBsl: terms.reduce(function (s, t) { return s + t.termTCo2eHa; }, 0),
        });
    });

    done({
        ref: project.id,
        year: project.monitoringYear,
        rows: rows,
        totalDCWp0TCo2eHa: rows.reduce(function (s, r) { return s + r.dcWp0JiBsl; }, 0),
    });
}

calc();
