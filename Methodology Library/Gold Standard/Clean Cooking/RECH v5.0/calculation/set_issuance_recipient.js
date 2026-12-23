// =============================================================================
// Gold Standard RECH V5.0 - issue to the owner of the monitoring report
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
    var record = documents[0];
    var subject = record.document.credentialSubject[0];
    var report = findReport(subject.ref);
    if (!report) {
        throw new Error('Issuance stopped: the approved monitoring report of the issuance record was not found.');
    }
    record.owner = report.owner;
    record.relayerAccount = report.relayerAccount;
    done(record);
})();
