/*
 * controls.js
 * The bank-side controls from the five-layer framework, applied to an inbound remittance.
 *
 *   Layer 1 Asset            Layer 2 Ledger            Layer 3 Bank integration
 *   Layer 4 Security and compliance                    Layer 5 Governance
 *
 * processRemittance() runs the controls in order. If a control fails, the transfer is blocked
 * and nothing is posted. If all controls pass, the tokens are redeemed and the beneficiary is
 * credited in naira. Every control can be switched off in the policy to show what it protects.
 */
(function () {
  "use strict";
  window.SG = window.SG || {};

  const LAYER_NAMES = {
    1: "Asset",
    2: "Ledger",
    3: "Bank integration",
    4: "Security and compliance",
    5: "Governance",
  };

  /* Names, layers and plain descriptions of each control. The order is the order they run in. */
  const CONTROL_DEFINITIONS = [
    { id: "partnerLicence", layer: 5, name: "Partner licence check", description: "The payment partner holds a central bank licence." },
    { id: "issuerLicence", layer: 1, name: "Issuer licence check", description: "The token issuer is licensed." },
    { id: "approvedToken", layer: 1, name: "Approved token list", description: "The token is on the bank's approved list." },
    { id: "reserveAttestation", layer: 1, name: "Reserve attestation check", description: "The latest reserve attestation is recent enough." },
    { id: "approvedChain", layer: 2, name: "Approved chain list", description: "The blockchain is on the bank's approved list." },
    { id: "finalityThreshold", layer: 2, name: "Finality threshold", description: "The chain settles within the bank's maximum finality time." },
    { id: "concentrationLimit", layer: 2, name: "Concentration limit", description: "One token cannot dominate the day's volume." },
    { id: "walletScreening", layer: 4, name: "Wallet screening", description: "The sending wallet is not on the sanctions list." },
    { id: "transferLimit", layer: 4, name: "Transfer limits", description: "The transfer is within the single and daily limits." },
    { id: "roundTheClockPosting", layer: 3, name: "Round-the-clock posting and reconciliation", description: "The bank can post and reconcile on weekends and holidays." },
  ];

  function createDefaultPolicy() {
    const enabledByControlId = {};
    CONTROL_DEFINITIONS.forEach((control) => { enabledByControlId[control.id] = true; });
    return {
      enabledByControlId,
      maximumReserveAttestationAgeInDays: 30,
      maximumFinalityInSeconds: 900,
      singleTransferLimitInUsd: 10000,
      dailyTransferLimitInUsd: 50000,
      concentrationMinimumVolumeInUsd: 20000,
      concentrationMaximumShareOfVolume: 0.6,
    };
  }

  function createEmptyBankState() {
    return {
      bankLedger: window.SG.createBankLedger(window.SG.registry.beneficiaryAccounts),
      tokenLedger: window.SG.createTokenLedger(),
      dailyVolumeInUsd: 0,
      dailyVolumeInUsdBySymbol: {},
    };
  }

  function findByKey(list, keyName, keyValue) {
    return list.find((item) => item[keyName] === keyValue);
  }

  /* Each check returns { passed, detail }. */
  const CHECKS = {
    partnerLicence(request) {
      const partner = findByKey(window.SG.registry.partners, "name", request.partnerName);
      const passed = Boolean(partner && partner.centralBankLicensed);
      return { passed, detail: passed ? "Partner holds a central bank licence." : "Partner is not licensed by the central bank." };
    },
    issuerLicence(request) {
      const token = findByKey(window.SG.registry.tokens, "symbol", request.tokenSymbol);
      const passed = Boolean(token && token.issuerLicensed);
      return { passed, detail: passed ? "Issuer " + token.issuerName + " is licensed." : "Issuer is not licensed." };
    },
    approvedToken(request) {
      const token = findByKey(window.SG.registry.tokens, "symbol", request.tokenSymbol);
      const passed = Boolean(token && token.approvedByBank);
      return { passed, detail: passed ? request.tokenSymbol + " is on the approved list." : request.tokenSymbol + " is not on the approved list." };
    },
    reserveAttestation(request, policy) {
      const token = findByKey(window.SG.registry.tokens, "symbol", request.tokenSymbol);
      const ageInDays = token ? token.daysSinceReserveAttestation : Infinity;
      const passed = ageInDays <= policy.maximumReserveAttestationAgeInDays;
      return { passed, detail: "Latest attestation is " + ageInDays + " days old (limit " + policy.maximumReserveAttestationAgeInDays + " days)." };
    },
    approvedChain(request) {
      const chain = findByKey(window.SG.registry.chains, "name", request.chainName);
      const passed = Boolean(chain && chain.approvedByBank);
      return { passed, detail: passed ? request.chainName + " is on the approved list." : request.chainName + " is not on the approved list." };
    },
    finalityThreshold(request, policy) {
      const chain = findByKey(window.SG.registry.chains, "name", request.chainName);
      const finalityInSeconds = chain ? chain.typicalFinalitySeconds : Infinity;
      const passed = finalityInSeconds <= policy.maximumFinalityInSeconds;
      return { passed, detail: "Illustrative finality " + finalityInSeconds + " s (limit " + policy.maximumFinalityInSeconds + " s)." };
    },
    concentrationLimit(request, policy, state) {
      const volumeAfter = state.dailyVolumeInUsd + request.amountInUsd;
      const tokenVolumeAfter = (state.dailyVolumeInUsdBySymbol[request.tokenSymbol] || 0) + request.amountInUsd;
      const share = tokenVolumeAfter / volumeAfter;
      const limitApplies = volumeAfter >= policy.concentrationMinimumVolumeInUsd;
      const passed = !limitApplies || share <= policy.concentrationMaximumShareOfVolume;
      const percent = Math.round(share * 100);
      return {
        passed,
        detail: limitApplies
          ? request.tokenSymbol + " would be " + percent + "% of today's volume (limit " + Math.round(policy.concentrationMaximumShareOfVolume * 100) + "%)."
          : "Daily volume is below " + policy.concentrationMinimumVolumeInUsd + " USD, so the limit does not apply yet.",
      };
    },
    walletScreening(request) {
      const isSanctioned = window.SG.registry.sanctionedWallets.includes(request.senderWallet);
      return { passed: !isSanctioned, detail: isSanctioned ? "Sending wallet is on the sanctions list." : "Sending wallet is not on the sanctions list." };
    },
    transferLimit(request, policy, state) {
      const exceedsSingleLimit = request.amountInUsd > policy.singleTransferLimitInUsd;
      const exceedsDailyLimit = state.dailyVolumeInUsd + request.amountInUsd > policy.dailyTransferLimitInUsd;
      const passed = !exceedsSingleLimit && !exceedsDailyLimit;
      let detail = "Within the single limit (" + policy.singleTransferLimitInUsd + " USD) and the daily limit (" + policy.dailyTransferLimitInUsd + " USD).";
      if (exceedsSingleLimit) detail = "Amount exceeds the single transfer limit of " + policy.singleTransferLimitInUsd + " USD.";
      else if (exceedsDailyLimit) detail = "Amount would exceed the daily limit of " + policy.dailyTransferLimitInUsd + " USD.";
      return { passed, detail };
    },
    roundTheClockPosting() {
      return { passed: true, detail: "Posting and reconciliation run on every day of the week." };
    },
  };

  function isWeekend(dayOfWeek) { return dayOfWeek === "Saturday" || dayOfWeek === "Sunday"; }

  /*
   * Runs the controls and, if they all pass, completes the remittance.
   * request: { partnerName, tokenSymbol, chainName, amountInUsd, senderWallet,
   *            beneficiaryAccount, dayOfWeek, nairaPerUsd }
   */
  function processRemittance(request, policy, state) {
    const steps = [];
    let blockedAtControl = null;

    for (const control of CONTROL_DEFINITIONS) {
      if (blockedAtControl) {
        steps.push({ controlId: control.id, layer: control.layer, name: control.name, outcome: "notReached", detail: "Not reached because an earlier control blocked the transfer." });
        continue;
      }
      if (!policy.enabledByControlId[control.id]) {
        steps.push({ controlId: control.id, layer: control.layer, name: control.name, outcome: "switchedOff", detail: "Control is switched off, so this risk is not checked." });
        continue;
      }
      const result = CHECKS[control.id](request, policy, state);
      steps.push({ controlId: control.id, layer: control.layer, name: control.name, outcome: result.passed ? "passed" : "failed", detail: result.detail });
      if (!result.passed) blockedAtControl = control;
    }

    if (blockedAtControl) {
      return { status: "Blocked", blockedAtControl, steps, reconciliation: null, summary: "Blocked by: " + blockedAtControl.name + " (Layer " + blockedAtControl.layer + ")." };
    }

    /* Weekend rule: without round-the-clock posting, the bank waits for the next business day. */
    if (isWeekend(request.dayOfWeek) && !policy.enabledByControlId.roundTheClockPosting) {
      return { status: "Pending", blockedAtControl: null, steps, reconciliation: null, summary: "Pending: the bank cannot post on a " + request.dayOfWeek + " and the beneficiary waits until Monday." };
    }

    const ledgers = { bank: state.bankLedger, token: state.tokenLedger };
    ledgers.token.mint(request.tokenSymbol, request.senderWallet, request.amountInUsd);
    ledgers.token.transfer(request.tokenSymbol, request.senderWallet, window.SG.registry.bankSettlementWallet, request.amountInUsd);
    ledgers.token.burn(request.tokenSymbol, window.SG.registry.bankSettlementWallet, request.amountInUsd);
    const amountInNaira = Math.round(request.amountInUsd * request.nairaPerUsd);
    ledgers.bank.creditAccount(request.beneficiaryAccount, amountInNaira, request.amountInUsd, "Remittance via " + request.partnerName, request.dayOfWeek);

    state.dailyVolumeInUsd += request.amountInUsd;
    state.dailyVolumeInUsdBySymbol[request.tokenSymbol] = (state.dailyVolumeInUsdBySymbol[request.tokenSymbol] || 0) + request.amountInUsd;

    const reconciliation = window.SG.reconcileLedgers(ledgers.bank, ledgers.token);
    return { status: "Completed", blockedAtControl: null, steps, reconciliation, summary: "Completed: beneficiary credited NGN " + amountInNaira.toLocaleString("en-US") + "." };
  }

  window.SG.Controls = { LAYER_NAMES, CONTROL_DEFINITIONS, createDefaultPolicy, createEmptyBankState, processRemittance };
})();
