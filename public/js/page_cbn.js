/* page_cbn.js: behaviour of cbn_rules.html */
(function () {
  "use strict";
  const UI = window.SG.UI;
  const CbnRules = window.SG.CbnRules;
  const LAYER_NAMES = { 1: "Asset", 2: "Ledger", 3: "Bank integration", 4: "Security and compliance", 5: "Governance" };
  const CASE_TYPE_LABELS = {
    issuer: "Stablecoin issuer", serviceProvider: "Service provider", redemption: "Redemption", tradePayment: "Trade payment",
    p2pTrade: "Peer-to-peer trade", transfer: "Transfer", depositMoneyToken: "Deposit money token", operator: "Existing operator",
  };
  const STATUS_LABELS = { passed: "Passed", failed: "Failed", notApplicable: "Not applicable" };
  const STATUS_SYMBOLS = { passed: "\u2713", failed: "\u2717", notApplicable: "\u2013" };

  function drawCaseCards() {
    document.getElementById("case-cards").innerHTML = CbnRules.CASE_SCENARIOS.map((scenario) =>
      '<button type="button" class="scenario-card" data-case="' + scenario.id + '"><b>' + UI.escapeHtml(scenario.title) + "</b><span>" + UI.escapeHtml(scenario.description) + "</span></button>"
    ).join("");
    document.querySelectorAll("[data-case]").forEach((button) => button.addEventListener("click", () => runCase(button.dataset.case)));
  }

  async function runCase(caseId) {
    const scenario = CbnRules.CASE_SCENARIOS.find((item) => item.id === caseId);
    const outcome = CbnRules.evaluateCase(scenario.data);
    document.querySelectorAll(".scenario-card").forEach((card) => card.classList.toggle("selected", card.dataset.case === caseId));
    document.getElementById("case-caption").textContent = scenario.title + " (" + CASE_TYPE_LABELS[scenario.data.caseType] + "): " + outcome.results.length + " rules checked.";
    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stepDelay = reducedMotion ? 0 : 0.18;
    const banner = outcome.compliant
      ? '<div class="status-banner completed reveal">Compliant: all ' + outcome.passedCount + " applicable rules passed.</div>"
      : '<div class="status-banner blocked reveal">Not compliant: ' + outcome.failedCount + " rule" + (outcome.failedCount === 1 ? "" : "s") + " failed, " + outcome.passedCount + " passed.</div>";
    const rows = outcome.results.map((result, index) =>
      '<li class="reveal" style="animation-delay:' + (index * stepDelay) + 's">' +
      '<span class="step-icon ' + (result.status === "passed" ? "passed" : result.status === "failed" ? "failed" : "notReached") + '" aria-label="' + STATUS_LABELS[result.status] + '">' + STATUS_SYMBOLS[result.status] + "</span><div>" +
      '<div class="step-title">' + result.ruleId + ": " + UI.escapeHtml(result.title) + ' <span class="badge">' + UI.escapeHtml(result.clauses) + '</span> <span class="badge">Layer ' + result.layer + ": " + LAYER_NAMES[result.layer] + "</span> " +
      '<span class="badge ' + (result.status === "passed" ? "pass" : result.status === "failed" ? "fail" : "off") + '">' + STATUS_LABELS[result.status] + "</span></div>" +
      '<div class="step-detail">' + UI.escapeHtml(result.detail) + "</div>" +
      (result.consequence ? '<div class="step-detail" style="color:var(--fail)"><b>Possible consequence:</b> ' + UI.escapeHtml(result.consequence) + "</div>" : "") +
      "</div></li>"
    ).join("");
    document.getElementById("case-result").innerHTML = banner + '<ol class="steps">' + rows + "</ol>";
    const resultCard = document.getElementById("result-card");
    if (resultCard.scrollIntoView) resultCard.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
    await window.SG.Store.addAuditEntry({
      source: "CBN rules", summary: scenario.title, status: outcome.compliant ? "Compliant" : outcome.failedCount + " rule(s) failed",
      detail: outcome.results.filter((result) => result.status === "failed").map((result) => result.ruleId + " " + result.clauses).join(", "),
    });
  }

  function drawRuleLibrary() {
    document.getElementById("rule-library").innerHTML =
      "<table><tr><th>Rule</th><th>Clause</th><th>What it requires</th><th>Applies to</th><th>Layer</th></tr>" +
      CbnRules.RULES.map((rule) =>
        "<tr><td>" + rule.id + "</td><td>" + UI.escapeHtml(rule.clauses) + "</td><td><b>" + UI.escapeHtml(rule.title) + "</b><br>" + UI.escapeHtml(rule.description) + "</td><td>" +
        rule.appliesTo.map((type) => CASE_TYPE_LABELS[type]).join(", ") + "</td><td>" + rule.layer + ": " + LAYER_NAMES[rule.layer] + "</td></tr>"
      ).join("") + "</table>";
  }

  document.getElementById("run-rule-tests").addEventListener("click", async () => {
    const summary = CbnRules.runRuleTests();
    document.getElementById("rule-tests-summary").innerHTML = '<div class="metrics"><div class="metric"><div class="value">' + summary.passedCount + " of " + summary.totalCount + '</div><div class="label">rule tests passed</div></div></div>';
    document.getElementById("rule-tests-table").innerHTML =
      "<table><tr><th>ID</th><th>Clause</th><th>Test</th><th>Expected</th><th>Observed</th><th>Result</th></tr>" +
      summary.results.map((test) =>
        "<tr><td>" + test.id + "</td><td>" + UI.escapeHtml(test.clauses) + "</td><td>" + UI.escapeHtml(test.name) + "</td><td>" + UI.escapeHtml(test.expected) + "</td><td>" + UI.escapeHtml(test.observed) +
        '</td><td><span class="badge ' + (test.passed ? "pass" : "fail") + '">' + (test.passed ? "Pass" : "Fail") + "</span></td></tr>"
      ).join("") + "</table>";
    await window.SG.Store.addAuditEntry({ source: "CBN rules", summary: "Ran the rule tests", status: summary.passedCount + " of " + summary.totalCount + " passed", detail: "" });
  });

  UI.buildPage("cbn");
  drawCaseCards();
  drawRuleLibrary();
})();
