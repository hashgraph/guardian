// =============================================================================
// Gold Standard RECH V5.0 - status of the monitoring report after an issuance
// Part of the Guardian policy published at https://github.com/Climate-Solutions/RECH_v5-Tool7
// Generated file: the same script runs inside the policy bundle.
// =============================================================================

function findReport(reportId) {
    for (var i = 0; i < sources.length; i++) {
        var subject = sources[i].document.credentialSubject[0];
        if (subject.id === reportId && subject.vintages) { return sources[i]; }
    }
    return null;
}
function issuedVintages(reportId) {
    var years = [];
    for (var i = 0; i < sources.length; i++) {
        var subject = sources[i].document.credentialSubject[0];
        if (subject.ref === reportId && subject.issued_quantity !== undefined && years.indexOf(Number(subject.vintage_year)) < 0) {
            years.push(Number(subject.vintage_year));
        }
    }
    return years;
}
function vintageRows(report) {
    var rows = report.vintages;
    return Array.isArray(rows) ? rows : (rows ? [rows] : []);
}

(function () {
    var subject = documents[0].document.credentialSubject[0];
    var found = findReport(subject.ref);
    if (!found) {
        throw new Error('Issuance: the approved monitoring report of the issuance record was not found.');
    }
    var issued = issuedVintages(subject.ref);
    if (issued.indexOf(Number(subject.vintage_year)) < 0) { issued.push(Number(subject.vintage_year)); }
    var rows = vintageRows(found.document.credentialSubject[0]);
    var open = 0;
    for (var i = 0; i < rows.length; i++) {
        if (Number(rows[i].er_issuable) > 0 && issued.indexOf(Number(rows[i].year)) < 0) { open++; }
    }
    found.option = found.option || {};
    found.option.status = open > 0 ? 'Partly issued' : 'Issued';
    done(found);
})();
