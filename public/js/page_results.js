/* page_results.js: behaviour of results.html */
(function () {
  "use strict";
  const UI = window.SG.UI;
  const Store = window.SG.Store;
  let latestResults = null;
  let latestAuditEntries = [];

  function drawResults(summary) {
    latestResults = summary;
    document.getElementById("results-summary").innerHTML =
      '<div class="metrics"><div class="metric"><div class="value">' + summary.passedCount + " of " + summary.totalCount +
      '</div><div class="label">scenarios passed' + (summary.savedAt ? " (saved " + new Date(summary.savedAt).toLocaleString() + ")" : "") + "</div></div></div>";
    document.getElementById("results-table").innerHTML =
      "<table><tr><th>ID</th><th>Scenario</th><th>Layers</th><th>Expected</th><th>Observed</th><th>Result</th></tr>" +
      summary.results.map((result) =>
        "<tr><td>" + result.id + "</td><td>" + UI.escapeHtml(result.name) + "</td><td>" + result.layers + "</td><td>" + UI.escapeHtml(result.expected) + "</td><td>" + UI.escapeHtml(result.observed) +
        '</td><td><span class="badge ' + (result.passed ? "pass" : "fail") + '">' + (result.passed ? "Pass" : "Fail") + "</span></td></tr>"
      ).join("") + "</table>";
  }

  function drawRuleTests(ruleTests) {
    if (!ruleTests) return;
    document.getElementById("rule-tests-summary").innerHTML = '<div class="metrics"><div class="metric"><div class="value">' + ruleTests.passedCount + " of " + ruleTests.totalCount + '</div><div class="label">rule tests passed</div></div></div>';
    document.getElementById("rule-tests-table").innerHTML =
      "<table><tr><th>ID</th><th>Clause</th><th>Test</th><th>Expected</th><th>Observed</th><th>Result</th></tr>" +
      ruleTests.results.map((test) =>
        "<tr><td>" + test.id + "</td><td>" + UI.escapeHtml(test.clauses) + "</td><td>" + UI.escapeHtml(test.name) + "</td><td>" + UI.escapeHtml(test.expected) + "</td><td>" + UI.escapeHtml(test.observed) +
        '</td><td><span class="badge ' + (test.passed ? "pass" : "fail") + '">' + (test.passed ? "Pass" : "Fail") + "</span></td></tr>"
      ).join("") + "</table>";
  }

  async function drawAuditLog() {
    latestAuditEntries = await Store.getAuditEntries();
    const rows = latestAuditEntries.slice().reverse().slice(0, 100).map((entry) =>
      "<tr><td>" + new Date(entry.recordedAt).toLocaleString() + "</td><td>" + UI.escapeHtml(entry.source || "") + "</td><td>" + UI.escapeHtml(entry.summary || "") +
      "</td><td>" + UI.escapeHtml(entry.status || "") + "</td><td>" + UI.escapeHtml(entry.detail || "") + "</td></tr>"
    ).join("");
    document.getElementById("audit-table").innerHTML = rows
      ? "<p>" + latestAuditEntries.length + " entries (showing the latest 100).</p><table><tr><th>Time</th><th>Page</th><th>Action</th><th>Outcome</th><th>Detail</th></tr>" + rows + "</table>"
      : "<p>The audit log is empty. Use the Gateway, Contract, Resolv or Checklist pages and the actions will appear here.</p>";
  }

  function toCsv(entries) {
    const columns = ["recordedAt", "source", "summary", "status", "detail"];
    const quote = (value) => '"' + String(value === undefined ? "" : value).replace(/"/g, '""') + '"';
    return [columns.join(",")].concat(entries.map((entry) => columns.map((column) => quote(entry[column])).join(","))).join("\n");
  }

  document.getElementById("run-all").addEventListener("click", async () => {
    const summary = window.SG.Scenarios.runAllScenarios();
    summary.ruleTests = window.SG.CbnRules.runRuleTests();
    const saved = await Store.saveTestResults(summary);
    drawResults(saved);
    drawRuleTests(saved.ruleTests);
    await Store.addAuditEntry({ source: "Results", summary: "Ran all scenarios and rule tests", status: summary.passedCount + " of " + summary.totalCount + " scenarios and " + summary.ruleTests.passedCount + " of " + summary.ruleTests.totalCount + " rule tests passed", detail: "" });
    drawAuditLog();
  });
  document.getElementById("export-results").addEventListener("click", () => {
    if (latestResults) UI.downloadTextFile("test_results.json", JSON.stringify(latestResults, null, 2), "application/json");
    else alert("Run the scenarios first.");
  });
  document.getElementById("refresh-log").addEventListener("click", drawAuditLog);
  document.getElementById("export-json").addEventListener("click", () => UI.downloadTextFile("audit_log.json", JSON.stringify(latestAuditEntries, null, 2), "application/json"));
  document.getElementById("export-csv").addEventListener("click", () => UI.downloadTextFile("audit_log.csv", toCsv(latestAuditEntries), "text/csv"));
  document.getElementById("clear-log").addEventListener("click", async () => {
    if (!confirm("Clear the whole audit log?")) return;
    await Store.clearAuditEntries();
    drawAuditLog();
  });

  UI.buildPage("results");
  UI.showServerStatus();
  Store.getTestResults().then((saved) => { if (saved && saved.results) { drawResults(saved); drawRuleTests(saved.ruleTests); } });
  drawAuditLog();
})();
