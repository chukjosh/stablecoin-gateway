/*
 * page_gateway.js: behaviour of gateway.html
 *
 * The page works in two steps:
 *   1. The user picks a situation (or customizes a request).
 *   2. The remittance is processed by SG.Controls.processRemittance(), and the result is then
 *      replayed as an animation: a token moves along six stages and the ten bank controls light
 *      up one by one. The animation never changes the result, it only shows it.
 */
(function () {
  "use strict";
  const registry = window.SG.registry;
  const Controls = window.SG.Controls;
  const UI = window.SG.UI;

  let policy = Controls.createDefaultPolicy();
  let bankState = Controls.createEmptyBankState();
  let currentRunId = 0;          // lets a new run cancel an older animation that is still playing
  let lastRun = null;            // remembered so that Replay can play it again

  const STAGE_NODES = [
    { title: "Sender abroad" },
    { title: "Licensed partner" },
    { title: "Blockchain" },
    { title: "Bank controls" },
    { title: "Redemption" },
    { title: "Beneficiary" },
  ];
  const BANK_CONTROLS_NODE_INDEX = 3;

  const SITUATIONS = [
    { id: "normal", title: "Normal remittance", description: "USD 200 in USDC to Ada Obi. Everything should pass.", changes: {},
      lesson: "When every control passes, the tokens are redeemed, the customer is credited in naira, and the token and bank ledgers reconcile." },
    { id: "partner", title: "Unlicensed partner", description: "The payment partner has no central bank licence.", changes: { partner: "Unlicensed Transfer Co" },
      lesson: "Layer 5, governance: the bank only works with licensed partners, which follows the Nigerian rule that payment services need CBN authorisation." },
    { id: "issuer", title: "Unlicensed token issuer", description: "The token comes from an issuer that is not licensed.", changes: { "token-select": "NEWCOIN" },
      lesson: "Layer 1, asset: a token from an unlicensed issuer is stopped before any money moves." },
    { id: "stale", title: "Old reserve proof", description: "The token's last reserve attestation is 75 days old.", changes: { "token-select": "STALECOIN" },
      lesson: "Layer 1, asset: reserves must be attested recently, so the bank can trust that the token is backed." },
    { id: "sanctioned", title: "Sanctioned wallet", description: "The sending wallet is on the sanctions list.", changes: { sender: registry.sanctionedWallets[0] },
      lesson: "Layer 4, security and compliance: wallet screening blocks funds from sanctioned wallets, which supports anti-money laundering." },
    { id: "large", title: "Over the limit", description: "A USD 15,000 transfer when the limit is USD 10,000.", changes: { amount: 15000 },
      lesson: "Layer 4: transfer limits cap the size of any one payment, so one mistake or attack cannot move a very large amount." },
    { id: "weekend", title: "Saturday remittance", description: "A payment on a weekend. Switch the controls off to see it wait.", changes: { day: "Saturday" },
      lesson: "Layer 3, bank integration: round-the-clock posting lets the bank credit the customer on a Saturday. Without it, the customer waits until Monday." },
  ];

  /* ---------- small helpers ---------- */

  function $(elementId) { return document.getElementById(elementId); }

  function readSpeedFactor() {
    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) return 0;
    return Number($("speed").value);
  }

  /* Waits for the given time, scaled by the chosen speed. A factor of 0 skips all waiting. */
  function pause(milliseconds, speedFactor) {
    if (speedFactor === 0) return Promise.resolve();
    return new Promise((resolve) => setTimeout(resolve, milliseconds * speedFactor));
  }

  /* ---------- building the page ---------- */

  function fillSelect(selectId, optionTexts) {
    $(selectId).innerHTML = optionTexts.map((text) => "<option>" + UI.escapeHtml(text) + "</option>").join("");
  }

  function fillForm() {
    fillSelect("partner", registry.partners.map((partner) => partner.name));
    fillSelect("token-select", registry.tokens.map((token) => token.symbol));
    fillSelect("chain", registry.chains.map((chain) => chain.name));
    fillSelect("beneficiary", Object.keys(registry.beneficiaryAccounts));
    $("chain").value = "Tempo";
  }

  function drawSituationCards() {
    $("scenario-cards").innerHTML = SITUATIONS.map((situation) =>
      '<button type="button" class="scenario-card" data-situation="' + situation.id + '"><b>' + UI.escapeHtml(situation.title) + "</b><span>" + UI.escapeHtml(situation.description) + "</span></button>"
    ).join("");
    document.querySelectorAll("[data-situation]").forEach((button) => {
      button.addEventListener("click", () => chooseSituation(button.dataset.situation));
    });
  }

  function drawStage() {
    const stage = $("stage");
    stage.querySelectorAll(".stage-node").forEach((node) => node.remove());
    STAGE_NODES.forEach((node, index) => {
      const element = document.createElement("div");
      element.className = "stage-node";
      element.id = "stage-node-" + index;
      element.innerHTML = "<b>" + (index + 1) + ". " + UI.escapeHtml(node.title) + '</b><small id="stage-detail-' + index + '">&nbsp;</small>';
      stage.insertBefore(element, $("token"));
    });
  }

  function drawChips() {
    $("gate-chips").innerHTML = Controls.CONTROL_DEFINITIONS.map((control, index) =>
      '<div class="chip" id="chip-' + control.id + '"><b>' + (index + 1) + ". " + UI.escapeHtml(control.name) + "</b><small>Layer " + control.layer + ": " + Controls.LAYER_NAMES[control.layer] + "</small></div>"
    ).join("");
  }

  function drawControlToggles() {
    $("control-toggles").innerHTML = Controls.CONTROL_DEFINITIONS.map((control) =>
      '<div class="toggle-row"><input type="checkbox" id="toggle-' + control.id + '"' + (policy.enabledByControlId[control.id] ? " checked" : "") + ">" +
      '<label for="toggle-' + control.id + '" style="margin:0;font-weight:600">' + UI.escapeHtml(control.name) +
      ' <span class="badge">Layer ' + control.layer + "</span><small>" + UI.escapeHtml(control.description) + "</small></label></div>"
    ).join("");
    Controls.CONTROL_DEFINITIONS.forEach((control) => {
      $("toggle-" + control.id).addEventListener("change", (event) => {
        policy.enabledByControlId[control.id] = event.target.checked;
        updateMasterSwitch();
      });
    });
    updateMasterSwitch();
  }

  function updateMasterSwitch() {
    const enabledCount = Controls.CONTROL_DEFINITIONS.filter((control) => policy.enabledByControlId[control.id]).length;
    const total = Controls.CONTROL_DEFINITIONS.length;
    const stateElement = $("master-state");
    $("master-controls").checked = enabledCount === total;
    $("master-controls").indeterminate = enabledCount > 0 && enabledCount < total;
    stateElement.className = "master-state" + (enabledCount === total ? "" : enabledCount === 0 ? " off" : " custom");
    stateElement.textContent = enabledCount === total ? "ON" : enabledCount === 0 ? "OFF" : "CUSTOM";
  }

  function setAllControls(isOn) {
    Controls.CONTROL_DEFINITIONS.forEach((control) => { policy.enabledByControlId[control.id] = isOn; });
    drawControlToggles();
  }

  function readPolicyLimits() {
    policy.singleTransferLimitInUsd = Number($("single-limit").value) || 10000;
    policy.dailyTransferLimitInUsd = Number($("daily-limit").value) || 50000;
    policy.maximumReserveAttestationAgeInDays = Number($("attestation-days").value) || 30;
  }

  function readRequest() {
    return {
      partnerName: $("partner").value,
      tokenSymbol: $("token-select").value,
      chainName: $("chain").value,
      amountInUsd: Number($("amount").value),
      nairaPerUsd: Number($("rate").value),
      senderWallet: $("sender").value.trim(),
      beneficiaryAccount: $("beneficiary").value,
      dayOfWeek: $("day").value,
    };
  }

  function setFormToNormal() {
    $("partner").value = registry.partners[0].name;
    $("token-select").value = "USDC";
    $("chain").value = "Tempo";
    $("amount").value = 200;
    $("rate").value = 1500;
    $("sender").value = "0xSENDER0000000000000000000000000000000001";
    $("beneficiary").value = Object.keys(registry.beneficiaryAccounts)[0];
    $("day").value = "Wednesday";
  }

  /* ---------- ledgers ---------- */

  function drawLedgers() {
    const bank = bankState.bankLedger;
    $("metrics").innerHTML =
      '<div class="metric"><div class="value">USD ' + UI.formatNumber(bankState.dailyVolumeInUsd) + '</div><div class="label">Completed volume today</div></div>' +
      '<div class="metric"><div class="value">' + bank.postedEntries.length + '</div><div class="label">Bank postings</div></div>' +
      '<div class="metric"><div class="value">USD ' + UI.formatNumber(bank.totalCreditedInUsd()) + '</div><div class="label">Credited to customers</div></div>' +
      '<div class="metric"><div class="value">USD ' + UI.formatNumber(bankState.tokenLedger.totalRedeemedInUsd()) + '</div><div class="label">Tokens redeemed</div></div>';
    $("bank-ledger").innerHTML =
      "<table><tr><th>Account</th><th>Balance (NGN)</th></tr>" +
      Object.entries(bank.accountBalancesInNaira).map(([name, balance]) => "<tr><td>" + UI.escapeHtml(name) + '</td><td class="number">' + UI.formatNumber(balance) + "</td></tr>").join("") +
      "</table>" +
      (bank.postedEntries.length
        ? "<table style='margin-top:.6rem'><tr><th>Posting</th><th>NGN</th><th>Day</th></tr>" + bank.postedEntries.map((entry) => "<tr><td>" + UI.escapeHtml(entry.accountName) + '</td><td class="number">' + UI.formatNumber(entry.amountInNaira) + "</td><td>" + entry.postedOnDay + "</td></tr>").join("") + "</table>"
        : "");
    const events = bankState.tokenLedger.events;
    $("token-ledger").innerHTML = events.length
      ? "<table><tr><th>Event</th><th>Token</th><th>Amount</th></tr>" + events.map((event) => "<tr><td>" + event.type + "</td><td>" + UI.escapeHtml(event.symbol) + '</td><td class="number">' + UI.formatNumber(event.amount) + "</td></tr>").join("") + "</table>"
      : "<p>No token events yet.</p>";
  }

  /* ---------- the animation ---------- */

  function resetStage() {
    document.querySelectorAll(".stage-node").forEach((node) => { node.className = "stage-node"; });
    document.querySelectorAll(".chip").forEach((chip) => { chip.className = "chip"; });
    const token = $("token");
    token.className = "token";
    $("result-banner").innerHTML = "";
    $("lesson").innerHTML = "";
    $("next-step").innerHTML = "";
    $("result-steps-wrapper").innerHTML = "";
  }

  /* The token travels on a lane above the stages (on wide screens) or beside them (on phones),
     so it never covers the text inside a stage. */
  function moveTokenToNode(nodeIndex) {
    const stage = $("stage");
    const node = $("stage-node-" + nodeIndex);
    const stageBox = stage.getBoundingClientRect();
    const nodeBox = node.getBoundingClientRect();
    const tokenElement = $("token");
    const tokenSize = tokenElement.offsetWidth || 34;
    const stagesAreStacked = window.getComputedStyle(stage).flexDirection === "column";
    const laneOffset = 22 - tokenSize / 2;                    // the dashed lane is 22 px from the edge
    const x = stagesAreStacked ? laneOffset : nodeBox.left - stageBox.left + nodeBox.width / 2 - tokenSize / 2;
    const y = stagesAreStacked ? nodeBox.top - stageBox.top + nodeBox.height / 2 - tokenSize / 2 : laneOffset;
    tokenElement.style.transform = "translate(" + Math.round(x) + "px, " + Math.round(y) + "px)";
  }

  function setCaption(text) { $("caption").textContent = text; }

  function setNodeState(nodeIndex, stateName) {
    $("stage-node-" + nodeIndex).className = "stage-node" + (stateName ? " " + stateName : "");
  }

  function setNodeDetail(nodeIndex, text) { $("stage-detail-" + nodeIndex).textContent = text; }

  async function playAnimation(request, result, situationLesson, runId) {
    const speedFactor = readSpeedFactor();
    const isCancelled = () => runId !== currentRunId;
    $("stage").style.setProperty("--move-ms", Math.round(700 * speedFactor) + "ms");
    resetStage();
    STAGE_NODES.forEach((node, index) => setNodeDetail(index, ""));
    setNodeDetail(0, "USD " + UI.formatNumber(request.amountInUsd));
    setNodeDetail(1, request.partnerName);
    setNodeDetail(2, request.tokenSymbol + " on " + request.chainName);
    setNodeDetail(3, Controls.CONTROL_DEFINITIONS.length + " controls");
    setNodeDetail(4, "Tokens to money");
    setNodeDetail(5, request.beneficiaryAccount);

    async function travelTo(nodeIndex, captionText, holdMilliseconds) {
      for (let earlier = 0; earlier < nodeIndex; earlier++) setNodeState(earlier, "done");
      setNodeState(nodeIndex, "active");
      moveTokenToNode(nodeIndex);
      setCaption(captionText);
      await pause(700 + holdMilliseconds, speedFactor);
    }

    // Stage 1 to 3: the journey before the bank
    $("token").style.transition = "none";
    moveTokenToNode(0);
    void $("token").offsetWidth;            // force the browser to apply the start position
    $("token").style.transition = "";
    $("token").classList.add("visible");
    await travelTo(0, "1. The sender abroad pays USD " + UI.formatNumber(request.amountInUsd) + " to " + request.partnerName + ".", 300);
    if (isCancelled()) return;
    await travelTo(1, "2. The partner turns the payment into " + request.tokenSymbol + " tokens.", 300);
    if (isCancelled()) return;
    await travelTo(2, "3. The tokens travel across the " + request.chainName + " blockchain to the bank's wallet.", 300);
    if (isCancelled()) return;
    await travelTo(BANK_CONTROLS_NODE_INDEX, "4. The tokens reach the bank. Now the controls check them one by one.", 200);
    if (isCancelled()) return;

    // Stage 4: the ten controls
    let blockedStepName = null;
    for (let stepIndex = 0; stepIndex < result.steps.length; stepIndex++) {
      const step = result.steps[stepIndex];
      const chip = $("chip-" + step.controlId);
      if (step.outcome === "notReached") { chip.className = "chip notReached"; continue; }
      chip.className = "chip checking";
      setCaption("Checking: " + step.name + " (Layer " + step.layer + ")...");
      await pause(450, speedFactor);
      if (isCancelled()) return;
      chip.className = "chip " + step.outcome;
      setCaption(step.name + ": " + step.detail);
      await pause(step.outcome === "failed" ? 1300 : 550, speedFactor);
      if (isCancelled()) return;
      if (step.outcome === "failed") { blockedStepName = step.name; break; }
    }
    result.steps.forEach((step) => { const chip = $("chip-" + step.controlId); if (step.outcome === "notReached") chip.className = "chip notReached"; });

    if (result.status === "Blocked") {
      setNodeState(BANK_CONTROLS_NODE_INDEX, "blocked");
      $("token").classList.add("blocked");
      setCaption("Blocked at the bank: " + blockedStepName + ". The payment stops here and nothing is posted.");
    } else if (result.status === "Pending") {
      setNodeState(BANK_CONTROLS_NODE_INDEX, "pending");
      setCaption("Waiting: " + result.summary);
    } else {
      // Stage 5 and 6: the bank redeems the tokens and credits the customer
      setNodeState(BANK_CONTROLS_NODE_INDEX, "done");
      await travelTo(4, "5. The bank redeems the tokens for USD " + UI.formatNumber(request.amountInUsd) + ".", 300);
      if (isCancelled()) return;
      await travelTo(5, "6. The bank credits the beneficiary in naira.", 0);
      if (isCancelled()) return;
      const amountInNaira = Math.round(request.amountInUsd * request.nairaPerUsd);
      await UI.animateNumber($("stage-detail-5"), 0, amountInNaira, 900 * speedFactor, "NGN ");
      if (isCancelled()) return;
      setNodeState(5, "done");
      $("token").classList.add("finished");
      setCaption("Done: every control passed and the customer was credited.");
    }

    // Final summary
    let reconciliationText = "";
    if (result.reconciliation) {
      reconciliationText = " Reconciliation: tokens redeemed USD " + UI.formatNumber(result.reconciliation.tokensRedeemedInUsd) +
        ", bank credited USD " + UI.formatNumber(result.reconciliation.bankCreditedInUsd) + (result.reconciliation.matched ? " (matched)." : " (MISMATCH).");
    }
    const failedStep = result.steps.find((step) => step.outcome === "failed");
    const bannerText = failedStep
      ? result.summary + " " + failedStep.detail + " Nothing was posted."
      : result.summary + reconciliationText;
    $("result-banner").innerHTML = '<div class="status-banner ' + result.status.toLowerCase() + ' reveal">' + UI.escapeHtml(bannerText) + "</div>";
    if (situationLesson) $("lesson").innerHTML = '<div class="lesson reveal"><b>What to learn:</b> ' + UI.escapeHtml(situationLesson) + "</div>";
    $("result-steps-wrapper").innerHTML = "<details style='margin-top:.6rem'><summary>Show the control results as a list</summary>" + UI.renderSteps(result.steps) + "</details>";
    drawNextStepButton();
    drawLedgers();
  }

  /* Offers the most useful next action: compare the same situation with the controls switched off, or back on. */
  function drawNextStepButton() {
    if (!lastRun || !lastRun.situation) return;
    const controlsAreOn = Controls.CONTROL_DEFINITIONS.every((control) => policy.enabledByControlId[control.id]);
    $("next-step").innerHTML = '<div class="next-step reveal"><button class="button gold" id="next-step-button" type="button">' +
      (controlsAreOn ? "Run this again with the controls OFF" : "Turn the controls back ON and run it again") + "</button></div>";
    $("next-step-button").addEventListener("click", () => {
      setAllControls(!controlsAreOn);
      chooseSituation(lastRun.situation.id);
    });
  }

  /* ---------- running a remittance ---------- */

  async function runRemittance(request, situation) {
    readPolicyLimits();
    if (!(request.amountInUsd > 0) || !(request.nairaPerUsd > 0) || !request.senderWallet) {
      alert("Please enter a positive amount, a positive rate and a sending wallet.");
      return;
    }
    currentRunId += 1;
    const runId = currentRunId;
    const result = Controls.processRemittance(request, policy, bankState);   // the real work happens here
    scrollStageIntoView();
    lastRun = { request, result, situation };
    await window.SG.Store.addAuditEntry({
      source: "Gateway",
      summary: (situation ? situation.title + ": " : "") + request.tokenSymbol + " " + request.amountInUsd + " USD on " + request.chainName + " via " + request.partnerName,
      status: result.status,
      detail: result.summary,
      controlsSwitchedOff: Controls.CONTROL_DEFINITIONS.filter((control) => !policy.enabledByControlId[control.id]).map((control) => control.name),
    });
    await playAnimation(request, result, situation ? situation.lesson : "", runId);
  }

  function scrollStageIntoView() {
    const stage = $("stage");
    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (stage.scrollIntoView) stage.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
  }

  function chooseSituation(situationId) {
    const situation = SITUATIONS.find((item) => item.id === situationId);
    setFormToNormal();
    Object.keys(situation.changes).forEach((fieldId) => { $(fieldId).value = situation.changes[fieldId]; });
    document.querySelectorAll(".scenario-card").forEach((card) => card.classList.toggle("selected", card.dataset.situation === situationId));
    runRemittance(readRequest(), situation);
  }

  function replayLastRun() {
    if (!lastRun) { setCaption("Nothing to replay yet. Pick a situation first."); return; }
    currentRunId += 1;
    playAnimation(lastRun.request, lastRun.result, lastRun.situation ? lastRun.situation.lesson : "", currentRunId);
  }

  function resetSimulation() {
    currentRunId += 1;
    policy = Controls.createDefaultPolicy();
    bankState = Controls.createEmptyBankState();
    lastRun = null;
    $("single-limit").value = policy.singleTransferLimitInUsd;
    $("daily-limit").value = policy.dailyTransferLimitInUsd;
    $("attestation-days").value = policy.maximumReserveAttestationAgeInDays;
    document.querySelectorAll(".scenario-card").forEach((card) => card.classList.remove("selected"));
    setFormToNormal();
    drawControlToggles();
    resetStage();
    setCaption("Pick a situation above to start.");
    drawLedgers();
  }

  /* ---------- wiring ---------- */

  $("request-form").addEventListener("submit", (event) => {
    event.preventDefault();
    document.querySelectorAll(".scenario-card").forEach((card) => card.classList.remove("selected"));
    runRemittance(readRequest(), null);
  });
  $("master-controls").addEventListener("change", (event) => setAllControls(event.target.checked));
  $("replay").addEventListener("click", replayLastRun);
  $("reset").addEventListener("click", resetSimulation);

  UI.buildPage("gateway");
  UI.showServerStatus();
  fillForm();
  drawSituationCards();
  drawStage();
  drawChips();
  drawControlToggles();
  drawLedgers();
})();
