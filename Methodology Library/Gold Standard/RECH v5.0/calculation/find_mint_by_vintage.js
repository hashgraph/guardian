// =============================================================================
// Gold Standard RECH V5.0 - issuance record of one vintage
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
    var request = documents[0].document.credentialSubject[0];
    var reportId = request.ref;
    var vintage = Number(request.vintage_year);
    var found = findReport(reportId);
    if (!found) {
        throw new Error('Issuance refused: the monitoring report is not approved by the Standard, or all its vintages have been issued.');
    }
    var report = found.document.credentialSubject[0];
    var rows = vintageRows(report);
    var row = null;
    var years = [];
    for (var i = 0; i < rows.length; i++) {
        years.push(rows[i].year);
        if (Number(rows[i].year) === vintage) { row = rows[i]; }
    }
    if (!row) {
        throw new Error('Issuance refused: the monitoring report has no vintage ' + request.vintage_year + ' (it covers ' + years.join(', ') + ').');
    }
    if (issuedVintages(reportId).indexOf(vintage) >= 0) {
        throw new Error('Issuance refused: vintage ' + vintage + ' of this monitoring report has already been issued.');
    }
    var quantity = Number(row.er_issuable);
    if (report.calculation_valid !== 'Yes' || !(quantity > 0) || Math.floor(quantity) !== quantity) {
        throw new Error('Issuance refused: the monitoring report has blocking calculation errors or no issuable emission reductions for vintage ' + vintage + '.');
    }
    var information = report.report_information || {};
    var start = String(information.monitoring_period_start || '').slice(0, 10);
    var end = String(information.monitoring_period_end || '').slice(0, 10);
    var record = {
        vintage_year: vintage,
        gs_id: information.gs_id,
        activity_title: information.activity_title,
        // the part of the monitoring period that falls in the vintage
        monitoring_period_start: start > vintage + '-01-01' ? start : vintage + '-01-01',
        monitoring_period_end: end < vintage + '-12-31' ? end : vintage + '-12-31',
        issued_quantity: quantity
    };
    if (request.issuance_comment) {
        record.issuance_comment = request.issuance_comment;
    }
    done(record);
})();
