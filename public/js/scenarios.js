/*
 * scenarios.js
 * 1. The Resolv replay: a simulated key compromise, with each defence switchable.
 * 2. A set of test scenarios with expected outcomes. They are the evaluation of the framework
 *    in this project: each scenario states what the framework should do and checks that it does.
 *
 * The Resolv figures (about 80 million unbacked tokens and a 74 percent price fall) come from
 * public reports (Decrypt, 2026; BlockEden, 2026). The model reproduces them for illustration.
 */
(function () {
  "use strict";
  window.SG = window.SG || {};

  const ATTACKER_WALLET = "Attacker wallet";
  const ATTACKER_MINT_AMOUNT = 80000000;
  const BANK_EXISTING_HOLDINGS = 2000000;
  const BANK_INCOMING_DURING_CRASH = 500000;

  const RESOLV_DEFENCES = [
    { id: "multiPartyApproval", name: "Multi-party key approval", layer: "3 and 4" },
    { id: "mintCap", name: "Hard mint cap and rate limit", layer: "4" },
    { id: "reserveBackingCheck", name: "Reserve backing check on minting", layer: "1 and 4" },
    { id: "monitoringAndFreeze", name: "Monitoring with pause and freeze response", layer: "4" },
    { id: "depegCircuitBreaker", name: "Depeg alert and redemption pause at the bank", layer: "4" },
  ];

  function allDefences(isOn) {
    const settings = {};
    RESOLV_DEFENCES.forEach((defence) => { settings[defence.id] = isOn; });
    return settings;
  }

  /* Replays the attack. defenceSettings maps each defence id to true (on) or false (off). */
  function runResolvReplay(defenceSettings) {
    const timeline = [];
    const contract = window.SG.createStablecoinContract({
      safeguardsEnabled: {
        multiPartyApproval: defenceSettings.multiPartyApproval,
        mintCap: defenceSettings.mintCap,
        reserveBackingCheck: defenceSettings.reserveBackingCheck,
        pauseFunction: defenceSettings.monitoringAndFreeze,
        freezeFunction: defenceSettings.monitoringAndFreeze,
      },
    });

    timeline.push("The attacker compromises one signing key held in a cloud service.");
    timeline.push("The attacker signs a request to mint " + ATTACKER_MINT_AMOUNT.toLocaleString("en-US") + " tokens using only that key.");
    const mintResult = contract.mint(ATTACKER_MINT_AMOUNT, ATTACKER_WALLET, ["Issuer key A"]);
    timeline.push(mintResult.ok ? "The contract accepts the request and mints the tokens." : "The contract rejects the request: " + mintResult.reason);

    let alertRaised = false;
    if (mintResult.ok && defenceSettings.monitoringAndFreeze) {
      alertRaised = true;
      contract.pause();
      contract.freezeWallet(ATTACKER_WALLET);
      timeline.push("Monitoring flags a mint far above the normal daily amount, pauses the contract and freezes the attacker's wallet.");
    }

    const priceAfterAttack = contract.marketPriceInUsd();
    if (mintResult.ok && priceAfterAttack < 1) timeline.push("The market price falls to USD " + priceAfterAttack.toFixed(2) + ".");
    if (mintResult.ok && priceAfterAttack === 1) timeline.push("The tokens are locked in a frozen wallet, so the market price holds at USD 1.00.");

    let incomingTokensAccepted = BANK_INCOMING_DURING_CRASH;
    if (defenceSettings.depegCircuitBreaker && priceAfterAttack < 0.98) {
      incomingTokensAccepted = 0;
      timeline.push("The bank's depeg alert fires and the bank stops accepting this token.");
    } else if (priceAfterAttack < 0.98) {
      timeline.push("The bank has no depeg alert, so it keeps accepting this token during the crash.");
    }

    const bankLossInUsd = Math.round((BANK_EXISTING_HOLDINGS + incomingTokensAccepted) * (1 - priceAfterAttack));
    return {
      unbackedTokensMinted: mintResult.ok ? ATTACKER_MINT_AMOUNT : 0,
      priceAfterAttackInUsd: priceAfterAttack,
      bankLossInUsd,
      alertRaised,
      mintBlockedReason: mintResult.ok ? null : mintResult.reason,
      timeline,
    };
  }

  /* Runs the attack once for each single defence alone, plus all off and all on. */
  function runResolvDefenceMatrix() {
    const rows = [];
    rows.push({ label: "No defences (all off)", result: runResolvReplay(allDefences(false)) });
    RESOLV_DEFENCES.forEach((defence) => {
      const settings = allDefences(false);
      settings[defence.id] = true;
      rows.push({ label: defence.name + " only", result: runResolvReplay(settings) });
    });
    rows.push({ label: "All defences on", result: runResolvReplay(allDefences(true)) });
    return rows;
  }

  /* ----- Test scenarios for the remittance gateway and the Resolv replay ----- */

  function buildBaseRequest(overrides) {
    return Object.assign({
      partnerName: "Lagos Remit Partner Ltd",
      tokenSymbol: "USDC",
      chainName: "Tempo",
      amountInUsd: 200,
      senderWallet: "0xSENDER0000000000000000000000000000000001",
      beneficiaryAccount: "Ada Obi (0123456789)",
      dayOfWeek: "Wednesday",
      nairaPerUsd: 1500,
    }, overrides || {});
  }

  function runGateway(requestOverrides, policyChanger, stateSeed) {
    const policy = window.SG.Controls.createDefaultPolicy();
    if (policyChanger) policyChanger(policy);
    const state = window.SG.Controls.createEmptyBankState();
    if (stateSeed) stateSeed(state);
    return window.SG.Controls.processRemittance(buildBaseRequest(requestOverrides), policy, state);
  }

  function expectBlockedAt(result, controlId) {
    const passed = result.status === "Blocked" && result.blockedAtControl.id === controlId
      || (result.status === "Blocked" && result.blockedAtControl.controlId === controlId);
    return { passed, observed: result.summary };
  }

  const SCENARIOS = [
    { id: "S1", name: "Normal remittance with USDC", layers: "1 to 4",
      expected: "Completed, and the bank and token ledgers reconcile.",
      run() { const r = runGateway({}); return { passed: r.status === "Completed" && r.reconciliation.matched, observed: r.summary + " Reconciled: " + (r.reconciliation && r.reconciliation.matched) }; } },
    { id: "S2", name: "Unlicensed payment partner", layers: "5",
      expected: "Blocked by the partner licence check.",
      run() { return expectBlockedAt(runGateway({ partnerName: "Unlicensed Transfer Co" }), "partnerLicence"); } },
    { id: "S3", name: "Token from an unlicensed issuer", layers: "1",
      expected: "Blocked by the issuer licence check.",
      run() { return expectBlockedAt(runGateway({ tokenSymbol: "NEWCOIN" }), "issuerLicence"); } },
    { id: "S4", name: "Stale reserve attestation (75 days)", layers: "1",
      expected: "Blocked by the reserve attestation check.",
      run() { return expectBlockedAt(runGateway({ tokenSymbol: "STALECOIN" }), "reserveAttestation"); } },
    { id: "S5", name: "Chain not on the approved list", layers: "2",
      expected: "Blocked by the approved chain list.",
      run() { return expectBlockedAt(runGateway({ chainName: "SlowExampleChain" }), "approvedChain"); } },
    { id: "S6", name: "Sending wallet on the sanctions list", layers: "4",
      expected: "Blocked by wallet screening.",
      run() { return expectBlockedAt(runGateway({ senderWallet: window.SG.registry.sanctionedWallets[0] }), "walletScreening"); } },
    { id: "S7", name: "Single transfer above the limit", layers: "4",
      expected: "Blocked by the transfer limits.",
      run() { return expectBlockedAt(runGateway({ amountInUsd: 15000 }), "transferLimit"); } },
    { id: "S8", name: "Transfer that would break the daily limit", layers: "4",
      expected: "Blocked by the transfer limits.",
      run() { return expectBlockedAt(runGateway({ tokenSymbol: "USDT", amountInUsd: 5000 }, null, (state) => { state.dailyVolumeInUsd = 48000; state.dailyVolumeInUsdBySymbol = { USDC: 24000, USDT: 24000 }; }), "transferLimit"); } },
    { id: "S9", name: "One token would dominate the day's volume", layers: "2",
      expected: "Blocked by the concentration limit.",
      run() { return expectBlockedAt(runGateway({ amountInUsd: 5000 }, null, (state) => { state.dailyVolumeInUsd = 30000; state.dailyVolumeInUsdBySymbol = { USDC: 30000 }; }), "concentrationLimit"); } },
    { id: "S10", name: "Saturday remittance with round-the-clock posting", layers: "3",
      expected: "Completed on Saturday and reconciled.",
      run() { const r = runGateway({ dayOfWeek: "Saturday" }); return { passed: r.status === "Completed" && r.reconciliation.matched, observed: r.summary }; } },
    { id: "S11", name: "Saturday remittance without round-the-clock posting", layers: "3",
      expected: "Pending until the next business day (shows what the control prevents).",
      run() { const r = runGateway({ dayOfWeek: "Saturday" }, (policy) => { policy.enabledByControlId.roundTheClockPosting = false; }); return { passed: r.status === "Pending", observed: r.summary }; } },
    { id: "S12", name: "Resolv replay with all defences on", layers: "3 and 4",
      expected: "Mint rejected, no unbacked tokens, no bank loss.",
      run() { const r = runResolvReplay(allDefences(true)); return { passed: r.unbackedTokensMinted === 0 && r.bankLossInUsd === 0, observed: "Unbacked tokens: " + r.unbackedTokensMinted.toLocaleString("en-US") + ", bank loss: USD " + r.bankLossInUsd.toLocaleString("en-US") }; } },
    { id: "S13", name: "Resolv replay with all defences off", layers: "3 and 4",
      expected: "About 80 million unbacked tokens, price falls to USD 0.26 (a 74 percent fall).",
      run() { const r = runResolvReplay(allDefences(false)); return { passed: r.unbackedTokensMinted === 80000000 && r.priceAfterAttackInUsd === 0.26, observed: "Unbacked tokens: " + r.unbackedTokensMinted.toLocaleString("en-US") + ", price: USD " + r.priceAfterAttackInUsd.toFixed(2) + ", bank loss: USD " + r.bankLossInUsd.toLocaleString("en-US") }; } },
    { id: "S14", name: "Each preventive defence alone stops the mint", layers: "1 and 4",
      expected: "Multi-party approval alone, the mint cap alone, and the reserve check alone each reject the mint.",
      run() {
        const preventiveIds = ["multiPartyApproval", "mintCap", "reserveBackingCheck"];
        const outcomes = preventiveIds.map((id) => { const s = allDefences(false); s[id] = true; return runResolvReplay(s).unbackedTokensMinted === 0; });
        return { passed: outcomes.every(Boolean), observed: preventiveIds.map((id, index) => id + ": " + (outcomes[index] ? "blocked" : "not blocked")).join("; ") };
      } },
    { id: "S15", name: "Monitoring and freeze limits the damage when a mint gets through", layers: "4",
      expected: "Price holds at USD 1.00 and the bank loses nothing even though the tokens were minted.",
      run() { const s = allDefences(false); s.monitoringAndFreeze = true; const r = runResolvReplay(s); return { passed: r.alertRaised && r.priceAfterAttackInUsd === 1 && r.bankLossInUsd === 0, observed: "Alert: " + r.alertRaised + ", price: USD " + r.priceAfterAttackInUsd.toFixed(2) + ", bank loss: USD " + r.bankLossInUsd }; } },
    { id: "S16", name: "Depeg alert at the bank reduces the loss", layers: "4",
      expected: "Bank loss with the alert is lower than without it.",
      run() { const withoutAlert = runResolvReplay(allDefences(false)); const s = allDefences(false); s.depegCircuitBreaker = true; const withAlert = runResolvReplay(s); return { passed: withAlert.bankLossInUsd < withoutAlert.bankLossInUsd, observed: "Loss without alert: USD " + withoutAlert.bankLossInUsd.toLocaleString("en-US") + "; with alert: USD " + withAlert.bankLossInUsd.toLocaleString("en-US") }; } },
  ];

  function runAllScenarios() {
    const results = SCENARIOS.map((scenario) => {
      let outcome;
      try { outcome = scenario.run(); } catch (error) { outcome = { passed: false, observed: "Error: " + error.message }; }
      return { id: scenario.id, name: scenario.name, layers: scenario.layers, expected: scenario.expected, observed: outcome.observed, passed: Boolean(outcome.passed) };
    });
    const passedCount = results.filter((result) => result.passed).length;
    return { results, passedCount, totalCount: results.length };
  }

  window.SG.Scenarios = { RESOLV_DEFENCES, runResolvReplay, runResolvDefenceMatrix, runAllScenarios, buildBaseRequest, SCENARIOS };
})();
