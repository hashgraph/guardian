/**
 * VM0010 v1.4 Section 8.2.2, Equation (36) - no significant illegal logging
 * (evidence gate for selecting DC_DIST-IL,t|PRJ = 0):
 *
 *   DC_DIST-IL,t|PRJ = 0                                                   (36)
 *
 * PROVENANCE. PHASE3-CALCULATION-SPEC.md, Equation (36): S1 p.45. Zero is
 * an evidence-gated outcome, not a default: it may only be selected with a
 * documented no-pressure PRA or a qualifying insignificant-logging outcome
 * from the limited-sampling pathway. At least 10% positive survey responses
 * triggers limited sampling; a failed or missing assessment cannot select
 * zero. When the gate triggers, this module rejects into the Eq. (37)
 * pathway, whose computation remains HOLD B08 (unresolved stratum/species
 * scope in the printed expression) - the gate never computes Eq. (37).
 *
 * Guardian customLogicBlock expression. Style follows the repository
 * precedent (see logic/calculate-woodproducts-immediate-813.js).
 */

const ASSESSMENT_TYPES = ['no-pressure-pra', 'limited-sampling-insignificant'];

function calc() {
    const project = documents[documents.length - 1].document.credentialSubject[0];
    const gate = project.illegalLogging822;

    if (!gate || typeof gate !== 'object') {
        throw new Error('illegalLogging822 assessment evidence is required to select Eq. (36) zero (missing assessment cannot select zero)');
    }
    if (ASSESSMENT_TYPES.indexOf(gate.assessmentType) === -1) {
        throw new Error('illegalLogging822.assessmentType must be one of ' + ASSESSMENT_TYPES.join(', ') + ', got ' + gate.assessmentType);
    }
    if (gate.documented !== true) {
        throw new Error('illegalLogging822.documented must be true: a failed/undocumented assessment cannot select Eq. (36) zero');
    }
    const total = gate.totalResponses;
    const positive = gate.positiveResponses;
    if (!Number.isInteger(total) || total < 1) {
        throw new Error('illegalLogging822.totalResponses must be a positive integer, got ' + total);
    }
    if (!Number.isInteger(positive) || positive < 0 || positive > total) {
        throw new Error('illegalLogging822.positiveResponses must be an integer within [0, totalResponses], got ' + positive);
    }

    if (gate.assessmentType === 'no-pressure-pra' && positive !== 0) {
        throw new Error('no-pressure PRA requires zero positive responses to select Eq. (36) zero, got ' + positive +
            '; a positive PRA outcome must use the limited-sampling pathway');
    }

    const positiveRate = positive / total;
    if (positiveRate >= 0.1) {
        throw new Error('positive response rate ' + positiveRate + ' >= 10%: limited sampling is triggered; ' +
            'Eq. (36) zero cannot be selected - use the Eq. (37) pathway (computation HOLD B08)');
    }

    done({
        ref: project.id,
        year: project.monitoringYear,
        assessmentType: gate.assessmentType,
        positiveResponses: positive,
        totalResponses: total,
        positiveRate: positiveRate,
        // Equation (36): DC_DIST-IL,t|PRJ = 0, evidence-gated, tCO2e
        dcDistIlTPrj: 0,
    });
}

calc();
