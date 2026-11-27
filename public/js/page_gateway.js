/* page_gateway.js: behaviour of gateway.html */
(function () {
  "use strict";
  const registry = window.SG.registry;
  const Controls = window.SG.Controls;
  const UI = window.SG.UI;

  let policy = Controls.createDefaultPolicy();
  let bankState = Controls.createEmptyBankState();

  function fillSelect(selectId, optionTexts) {
    document.getElementById(selectId).innerHTML = optionTexts.map((text) => "<option>" + UI.escapeHtml(text) + "</option>").join("");
  }

  function fillForm() {
    fillSelect("partner", registry.partners.map((partner) => partner.name));
    fillSelect("token", registry.tokens.map((token) => token.symbol));
    fillSelect("chain", registry.chains.map((chain) => chain.name));
    fillSelect("beneficiary", Object.keys(registry.beneficiaryAccounts));
    document.getElementById("chain").value = "Tempo";
  }

  function drawControlToggles() {
    document.getElementById("control-toggles").innerHTML = Controls.CONTROL_DEFINITIONS.map((control) =>
      '<div class="toggle-row"><input type="checkbox" id="toggle-' + control.id + '"' + (policy.enabledByControlId[control.id] ? " checked" : "") + ">" +
      '<label for="toggle-' + control.id + '" style="margin:0;font-weight:600">' + UI.escapeHtml(control.name) +
      ' <span class="badge">Layer ' + control.layer + "</span><small>" + UI.escapeHtml(control.description) + "</small></label></div>"
    ).join("");
    Controls.CONTROL_DEFINITIONS.forEach((control) => {
      document.getElementById("toggle-" + control.id).addEventListener("change", (event) => {
        policy.enabledByControlId[control.id] = event.target.checked;
      });
    });
  }

  function setAllControls(isOn) {
    Controls.CONTROL_DEFINITIONS.forEach((control) => { policy.enabledByControlId[control.id] = isOn; });
    drawControlToggles();
  }

  function readPolicyLimits() {
    policy.singleTransferLimitInUsd = Number(document.getElementById("single-limit").value) || 10000;
    policy.dailyTransferLimitInUsd = Number(document.getElementById("daily-limit").value) || 50000;
    policy.maximumReserveAttestationAgeInDays = Number(document.getElementById("attestation-days").value) || 30;
  }

  function readRequest() {
    return {
      partnerName: document.getElementById("partner").value,
      tokenSymbol: document.getElementById("token").value,
      chainName: document.getElementById("chain").value,
      amountInUsd: Number(document.getElementById("amount").value),
      nairaPerUsd: Number(document.getElementById("rate").value),
      senderWallet: document.getElementById("sender").value.trim(),
      beneficiaryAccount: document.getElementById("beneficiary").value,
      dayOfWeek: document.getElementById("day").value,
    };
  }

  function drawLedgers() {
    const bank = bankState.bankLedger;
    document.getElementById("metrics").innerHTML =
      '<div class="metric"><div class="value">USD ' + UI.formatNumber(bankState.dailyVolumeInUsd) + '</div><div class="label">Completed volume today</div></div>' +
      '<div class="metric"><div class="value">' + bank.postedEntries.length + '</div><div class="label">Bank postings</div></div>' +
      '<div class="metric"><div class="value">USD ' + UI.formatNumber(bank.totalCreditedInUsd()) + '</div><div class="label">Credited to customers</div></div>' +
      '<div class="metric"><div class="value">USD ' + UI.formatNumber(bankState.tokenLedger.totalRedeemedInUsd()) + '</div><div class="label">Tokens redeemed</div></div>';
    document.getElementById("bank-ledger").innerHTML =
      "<table><tr><th>Account</th><th>Balance (NGN)</th></tr>" +
      Object.entries(bank.accountBalancesInNaira).map(([name, balance]) => "<tr><td>" + UI.escapeHtml(name) + '</td><td class="number">' + UI.formatNumber(balance) + "</td></tr>").join("") +
      "</table>" +
      (bank.postedEntries.length
        ? "<table style='margin-top:.6rem'><tr><th>Posting</th><th>NGN</th><th>Day</th></tr>" + bank.postedEntries.map((entry) => "<tr><td>" + UI.escapeHtml(entry.accountName) + '</td><td class="number">' + UI.formatNumber(entry.amountInNaira) + "</td><td>" + entry.postedOnDay + "</td></tr>").join("") + "</table>"
        : "");
    const events = bankState.tokenLedger.events;
    document.getElementById("token-ledger").innerHTML = events.length
      ? "<table><tr><th>Event</th><th>Token</th><th>Amount</th></tr>" + events.map((event) => "<tr><td>" + event.type + "</td><td>" + UI.escapeHtml(event.symbol) + '</td><td class="number">' + UI.formatNumber(event.amount) + "</td></tr>").join("") + "</table>"
      : "<p>No token events yet.</p>";
  }

  function showResult(result) {
    document.getElementById("result-area").hidden = false;
    const bannerClass = result.status.toLowerCase();
    let reconciliationText = "";
    if (result.reconciliation) {
      reconciliationText = " Reconciliation: tokens redeemed USD " + UI.formatNumber(result.reconciliation.tokensRedeemedInUsd) +
        ", bank credited USD " + UI.formatNumber(result.reconciliation.bankCreditedInUsd) + (result.reconciliation.matched ? " (matched)." : " (MISMATCH).");
    }
    document.getElementById("result-banner").innerHTML = '<div class="status-banner ' + bannerClass + '">' + UI.escapeHtml(result.summary + reconciliationText) + "</div>";
    document.getElementById("result-steps").innerHTML = UI.renderSteps(result.steps);
  }

  const EXAMPLES = {
    normal: {},
    partner: { partner: "Unlicensed Transfer Co" },
    issuer: { token: "NEWCOIN" },
    stale: { token: "STALECOIN" },
    sanctioned: { sender: registry.sanctionedWallets[0] },
    large: { amount: 15000 },
    weekend: { day: "Saturday" },
  };

  function applyExample(exampleName) {
    document.getElementById("partner").value = registry.partners[0].name;
    document.getElementById("token").value = "USDC";
    document.getElementById("chain").value = "Tempo";
    document.getElementById("amount").value = 200;
    document.getElementById("sender").value = "0xSENDER0000000000000000000000000000000001";
    document.getElementById("day").value = "Wednesday";
    const changes = EXAMPLES[exampleName];
    Object.keys(changes).forEach((fieldId) => { document.getElementById(fieldId).value = changes[fieldId]; });
  }

  function resetSimulation() {
    policy = Controls.createDefaultPolicy();
    bankState = Controls.createEmptyBankState();
    document.getElementById("single-limit").value = policy.singleTransferLimitInUsd;
    document.getElementById("daily-limit").value = policy.dailyTransferLimitInUsd;
    document.getElementById("attestation-days").value = policy.maximumReserveAttestationAgeInDays;
    document.getElementById("result-area").hidden = true;
    drawControlToggles();
    drawLedgers();
  }

  document.getElementById("request-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    readPolicyLimits();
    const request = readRequest();
    if (!(request.amountInUsd > 0) || !(request.nairaPerUsd > 0) || !request.senderWallet) {
      alert("Please enter a positive amount, a positive rate and a sending wallet.");
      return;
    }
    const result = Controls.processRemittance(request, policy, bankState);
    showResult(result);
    drawLedgers();
    await window.SG.Store.addAuditEntry({
      source: "Gateway",
      summary: request.tokenSymbol + " " + request.amountInUsd + " USD on " + request.chainName + " via " + request.partnerName,
      status: result.status,
      detail: result.summary,
      controlsSwitchedOff: Controls.CONTROL_DEFINITIONS.filter((control) => !policy.enabledByControlId[control.id]).map((control) => control.name),
    });
  });

  document.querySelectorAll("[data-example]").forEach((button) => {
    button.addEventListener("click", () => applyExample(button.dataset.example));
  });
  document.getElementById("all-on").addEventListener("click", () => setAllControls(true));
  document.getElementById("all-off").addEventListener("click", () => setAllControls(false));
  document.getElementById("reset").addEventListener("click", resetSimulation);

  UI.buildPage("gateway");
  UI.showServerStatus();
  fillForm();
  drawControlToggles();
  drawLedgers();
})();
