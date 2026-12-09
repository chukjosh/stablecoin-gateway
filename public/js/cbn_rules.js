/*
 * cbn_rules.js
 * "Compliance as code": rules from the Central Bank of Nigeria's Regulations for the Operations of
 * Non-Security Virtual Assets (effective 5 November 2026), written as small checks that a bank or
 * a regulated firm could run against a product, a payment or a trade.
 *
 * IMPORTANT: the clause numbers, amounts and deadlines below come from a law-firm summary of the
 * Regulations (Legal 500, 2026), not from the CBN text itself. Check each one against the official
 * document before relying on it. The software is an educational model, not legal advice.
 *
 * Every rule has:
 *   id, clauses, title, layer (framework layer 1 to 5), appliesTo (case types), description,
 *   appliesWhen (optional extra condition), check(caseData) -> { passed, detail },
 *   consequence (optional text), and two examples (one compliant, one not) used as tests.
 *
 * Case types: issuer, serviceProvider, redemption, tradePayment, p2pTrade, transfer,
 *             depositMoneyToken, operator
 */
(function () {
  "use strict";
  window.SG = window.SG || {};

  const CAPITAL_MINIMUM_IN_NGN_BILLION = { class1: 10, class2: 15, otherServices: 1 };
  const MINIMUM_RESERVE_RATIO = 1.02;               // one for one plus a 2 percent buffer
  const MINIMUM_SHARE_OF_CLASS_1_RESERVES_AT_CBN = 0.20;
  const MAXIMUM_DAYS_SINCE_ATTESTATION = 31;        // monthly independent attestation
  const SYSTEMIC_SUPPLY_IN_NGN_BILLION = 500;
  const SYSTEMIC_USER_COUNT = 5000000;
  const SYSTEMIC_DAYS = 30;

  function formatBillion(value) { return "NGN " + value + " billion"; }

  const RULES = [
    {
      id: "R01", clauses: "s.2.1.1, s.6.1", layer: 5, appliesTo: ["issuer", "serviceProvider"],
      title: "A CBN licence is needed to operate in or towards Nigeria",
      description: "No one may run a regulated virtual asset activity in or from Nigeria, or aimed at people in Nigeria, without the right CBN licence.",
      consequence: "Operating without a licence can attract a fine of at least NGN 100 million plus NGN 1 million for each day it continues (s.51.1, per the summary).",
      check(c) {
        const passed = !c.directedAtNigeria || Boolean(c.hasCbnLicence);
        return { passed, detail: passed ? "Licensed, or not directed at Nigeria." : "Directed at Nigeria without a CBN licence." };
      },
      examples: { compliant: { directedAtNigeria: true, hasCbnLicence: true }, nonCompliant: { directedAtNigeria: true, hasCbnLicence: false } },
    },
    {
      id: "R02", clauses: "s.6.5, s.15.3", layer: 5, appliesTo: ["issuer", "serviceProvider"],
      title: "A Nigerian entity is required, with no offshore exemption",
      description: "A foreign licence, or a local partner acting for a foreign firm, does not replace a licensed Nigerian company.",
      check(c) {
        const passed = !c.directedAtNigeria || Boolean(c.incorporatedInNigeria);
        return { passed, detail: passed ? "Operates through a Nigerian entity." : "No Nigerian entity: a foreign licence or partner is not enough." };
      },
      examples: { compliant: { directedAtNigeria: true, incorporatedInNigeria: true }, nonCompliant: { directedAtNigeria: true, incorporatedInNigeria: false } },
    },
    {
      id: "R03", clauses: "s.15.1, s.15.2, s.16.1", layer: 5, appliesTo: ["issuer", "serviceProvider"],
      title: "Minimum paid-up capital",
      description: "Class 1 (naira) issuers need NGN 10 billion, Class 2 (foreign currency) issuers NGN 15 billion, and other service providers (exchange, custody, wallet, on-ramp and off-ramp) NGN 1 billion.",
      check(c) {
        const minimum = CAPITAL_MINIMUM_IN_NGN_BILLION[c.licenceType];
        if (minimum === undefined) return { passed: false, detail: "Licence type is not stated, so capital cannot be checked." };
        const passed = c.paidUpCapitalInNgnBillion >= minimum;
        return { passed, detail: "Capital " + formatBillion(c.paidUpCapitalInNgnBillion) + " against a minimum of " + formatBillion(minimum) + "." };
      },
      examples: { compliant: { licenceType: "class2", paidUpCapitalInNgnBillion: 15 }, nonCompliant: { licenceType: "class2", paidUpCapitalInNgnBillion: 6 } },
    },
    {
      id: "R04", clauses: "s.2.2", layer: 1, appliesTo: ["issuer"],
      title: "Prohibited token designs",
      description: "Algorithmic stablecoins, tokens backed mainly by other virtual assets, tokens linked to sanctioned persons and tokens that cannot be redeemed at par are not allowed.",
      check(c) {
        const problems = [];
        if (c.isAlgorithmic) problems.push("algorithmic design");
        if (c.backedMainlyByVirtualAssets) problems.push("backed mainly by other virtual assets");
        if (c.linkedToSanctionedPersons) problems.push("linked to sanctioned persons");
        if (c.redeemableAtPar === false) problems.push("cannot be redeemed at par");
        return { passed: problems.length === 0, detail: problems.length ? "Prohibited: " + problems.join(", ") + "." : "Reserve-backed and redeemable at par." };
      },
      examples: { compliant: { isAlgorithmic: false, backedMainlyByVirtualAssets: false, linkedToSanctionedPersons: false, redeemableAtPar: true }, nonCompliant: { isAlgorithmic: true, redeemableAtPar: true } },
    },
    {
      id: "R05", clauses: "s.13.3, s.27.7", layer: 4, appliesTo: ["issuer", "serviceProvider"],
      title: "No yield or interest for holding a stablecoin",
      description: "Issuers and the firms that distribute their tokens may not pay yield or interest to holders, directly or through an intermediary.",
      consequence: "A penalty of twice the amount of yield paid can apply (s.51.1, per the summary).",
      check(c) { return { passed: !c.paysYield, detail: c.paysYield ? "Pays yield or interest to holders." : "No yield is paid for holding." }; },
      examples: { compliant: { paysYield: false }, nonCompliant: { paysYield: true } },
    },
    {
      id: "R06", clauses: "s.2.7", layer: 4, appliesTo: ["issuer", "serviceProvider"],
      title: "Not presented as a bank deposit or as insured",
      description: "A stablecoin may not be marketed as a bank deposit or as covered by deposit insurance.",
      check(c) { return { passed: !c.marketedAsDepositOrInsured, detail: c.marketedAsDepositOrInsured ? "Marketed as a deposit or as insured." : "Not marketed as a deposit or as insured." }; },
      examples: { compliant: { marketedAsDepositOrInsured: false }, nonCompliant: { marketedAsDepositOrInsured: true } },
    },
    {
      id: "R07", clauses: "s.24.3, s.24.4", layer: 1, appliesTo: ["issuer"],
      title: "Full reserves with a 2 percent buffer, before minting",
      description: "Reserves must cover tokens one for one plus a 2 percent buffer, and tokens may not be minted until the matching reserves have been received.",
      check(c) {
        const passed = c.reserveRatio >= MINIMUM_RESERVE_RATIO && !c.mintedBeforeReserveReceived;
        return { passed, detail: "Reserve ratio " + c.reserveRatio.toFixed(2) + " (minimum " + MINIMUM_RESERVE_RATIO.toFixed(2) + ")" + (c.mintedBeforeReserveReceived ? "; tokens were minted before reserves arrived." : ".") };
      },
      examples: { compliant: { reserveRatio: 1.03, mintedBeforeReserveReceived: false }, nonCompliant: { reserveRatio: 1.0, mintedBeforeReserveReceived: true } },
    },
    {
      id: "R08", clauses: "s.24.25", layer: 1, appliesTo: ["issuer"], appliesWhen: (c) => c.licenceType === "class1",
      title: "Class 1 issuers keep part of the reserves as cash at the CBN",
      description: "A Class 1 (naira) issuer must hold at least 20 percent of its reserves as a cash deposit with the CBN.",
      check(c) {
        const passed = c.shareOfReservesAsCbnDeposit >= MINIMUM_SHARE_OF_CLASS_1_RESERVES_AT_CBN;
        return { passed, detail: Math.round(c.shareOfReservesAsCbnDeposit * 100) + "% of reserves are held at the CBN (minimum 20%)." };
      },
      examples: { compliant: { licenceType: "class1", shareOfReservesAsCbnDeposit: 0.25 }, nonCompliant: { licenceType: "class1", shareOfReservesAsCbnDeposit: 0.05 } },
    },
    {
      id: "R09", clauses: "s.13.4", layer: 1, appliesTo: ["issuer"],
      title: "Reserves are ring-fenced",
      description: "Reserve assets may not be lent, staked or otherwise used to earn a return.",
      consequence: "Misuse of reserves can attract a fine of up to NGN 500 million (s.51.1, per the summary).",
      check(c) { return { passed: !c.reservesUsedForLendingOrStaking, detail: c.reservesUsedForLendingOrStaking ? "Reserves are being lent or staked." : "Reserves are not lent or staked." }; },
      examples: { compliant: { reservesUsedForLendingOrStaking: false }, nonCompliant: { reservesUsedForLendingOrStaking: true } },
    },
    {
      id: "R10", clauses: "s.24.5, s.24.42", layer: 1, appliesTo: ["issuer"],
      title: "Daily reserve reconciliation and monthly independent attestation",
      description: "Reserves are reconciled every day and attested by an independent party every month.",
      check(c) {
        const passed = c.daysSinceReserveReconciliation <= 1 && c.daysSinceIndependentAttestation <= MAXIMUM_DAYS_SINCE_ATTESTATION;
        return { passed, detail: "Last reconciliation " + c.daysSinceReserveReconciliation + " day(s) ago; last attestation " + c.daysSinceIndependentAttestation + " day(s) ago." };
      },
      examples: { compliant: { daysSinceReserveReconciliation: 1, daysSinceIndependentAttestation: 20 }, nonCompliant: { daysSinceReserveReconciliation: 1, daysSinceIndependentAttestation: 75 } },
    },
    {
      id: "R11", clauses: "s.23.2 to s.23.4", layer: 1, appliesTo: ["redemption"],
      title: "Redemption at par by the end of the next business day, free of charge",
      description: "A holder can redeem at par, and a standard redemption is paid by the end of the next business day without a fee.",
      check(c) {
        const passed = c.redeemedAtPar && c.businessDaysToPay <= 1 && c.feeChargedInNgn === 0;
        return { passed, detail: "Paid in " + c.businessDaysToPay + " business day(s), " + (c.redeemedAtPar ? "at par" : "not at par") + ", fee NGN " + c.feeChargedInNgn + "." };
      },
      examples: { compliant: { redeemedAtPar: true, businessDaysToPay: 1, feeChargedInNgn: 0 }, nonCompliant: { redeemedAtPar: true, businessDaysToPay: 3, feeChargedInNgn: 500 } },
    },
    {
      id: "R12", clauses: "s.11.10.2, s.11.10.5", layer: 4, appliesTo: ["tradePayment"], appliesWhen: (c) => c.direction === "import",
      title: "Paying for imports with a stablecoin needs a Form M",
      description: "A stablecoin payment for imported goods counts as a foreign exchange transaction and needs the import documentation (Form M).",
      check(c) { return { passed: Boolean(c.hasFormM), detail: c.hasFormM ? "Form M is on file." : "No Form M for this import payment." }; },
      examples: { compliant: { direction: "import", hasFormM: true }, nonCompliant: { direction: "import", hasFormM: false } },
    },
    {
      id: "R13", clauses: "s.11.10.5", layer: 4, appliesTo: ["tradePayment"], appliesWhen: (c) => c.direction === "export",
      title: "Export proceeds need a Form NXP and must come home",
      description: "Export proceeds received in stablecoins must reference the Form NXP and be brought back through the banking system. Holding them on a blockchain does not count.",
      check(c) {
        const passed = Boolean(c.referencesFormNxp) && Boolean(c.proceedsRepatriatedToBank);
        return { passed, detail: (c.referencesFormNxp ? "Form NXP referenced" : "No Form NXP") + "; " + (c.proceedsRepatriatedToBank ? "proceeds repatriated to a bank." : "proceeds still held on chain.") };
      },
      examples: { compliant: { direction: "export", referencesFormNxp: true, proceedsRepatriatedToBank: true }, nonCompliant: { direction: "export", referencesFormNxp: true, proceedsRepatriatedToBank: false } },
    },
    {
      id: "R14", clauses: "s.11.10.15", layer: 4, appliesTo: ["tradePayment", "p2pTrade"],
      title: "No splitting of payments to avoid the rules",
      description: "A payment may not be broken into smaller parts to stay under a limit or avoid a check.",
      check(c) { return { passed: !c.splitToAvoidRules, detail: c.splitToAvoidRules ? "The payment was split to avoid a rule." : "No sign of structuring." }; },
      examples: { compliant: { splitToAvoidRules: false }, nonCompliant: { splitToAvoidRules: true } },
    },
    {
      id: "R15", clauses: "s.10.2.2", layer: 5, appliesTo: ["p2pTrade"],
      title: "A peer-to-peer platform needs CBN approval",
      description: "A platform that matches buyers and sellers of virtual assets needs CBN approval to operate in Nigeria.",
      check(c) { return { passed: Boolean(c.platformHasCbnApproval), detail: c.platformHasCbnApproval ? "The platform has CBN approval." : "The platform has no CBN approval." }; },
      examples: { compliant: { platformHasCbnApproval: true }, nonCompliant: { platformHasCbnApproval: false } },
    },
    {
      id: "R16", clauses: "s.10.3.3", layer: 4, appliesTo: ["p2pTrade"],
      title: "Name and BVN must match before tokens are released",
      description: "The platform must verify that the name on the paying bank account matches the customer's BVN record before it releases tokens. Third-party payments are refused.",
      check(c) { return { passed: Boolean(c.bvnNameMatchesCustomer), detail: c.bvnNameMatchesCustomer ? "The bank account name matches the customer's BVN record." : "The paying account name does not match the customer's BVN record." }; },
      examples: { compliant: { bvnNameMatchesCustomer: true }, nonCompliant: { bvnNameMatchesCustomer: false } },
    },
    {
      id: "R17", clauses: "s.26.14, s.26.15", layer: 4, appliesTo: ["p2pTrade", "transfer"],
      title: "Travel Rule data, and checks on unhosted wallets",
      description: "Sender and receiver information travels with a transfer between regulated firms. For an unhosted (self-held) wallet, extra checks are needed.",
      check(c) {
        const passed = Boolean(c.travelRuleDataPresent) || (Boolean(c.counterpartyIsUnhostedWallet) && Boolean(c.unhostedWalletChecksDone));
        return { passed, detail: passed ? "Travel Rule data is present, or the unhosted wallet checks were done." : "No Travel Rule data and no unhosted wallet checks." };
      },
      examples: { compliant: { travelRuleDataPresent: true }, nonCompliant: { travelRuleDataPresent: false, counterpartyIsUnhostedWallet: true, unhostedWalletChecksDone: false } },
    },
    {
      id: "R18", clauses: "s.39.1, s.41", layer: 5, appliesTo: ["depositMoneyToken"],
      title: "Deposit money tokens only from approved deposit money banks",
      description: "Only a deposit money bank with the CBN's prior written approval may issue a deposit money token, which is a direct claim on that bank.",
      check(c) {
        const passed = Boolean(c.issuerIsDepositMoneyBank) && Boolean(c.hasCbnPriorWrittenApproval);
        return { passed, detail: passed ? "Issued by an approved deposit money bank." : "The issuer is not an approved deposit money bank." };
      },
      examples: { compliant: { issuerIsDepositMoneyBank: true, hasCbnPriorWrittenApproval: true }, nonCompliant: { issuerIsDepositMoneyBank: true, hasCbnPriorWrittenApproval: false } },
    },
    {
      id: "R19", clauses: "s.39.1, s.41", layer: 3, appliesTo: ["depositMoneyToken"],
      title: "Deposit money tokens must match existing naira deposits",
      description: "The value of deposit money tokens outstanding must be matched by existing naira deposits at the issuing bank.",
      check(c) {
        const passed = c.tokensOutstandingInNgnBillion <= c.matchingNairaDepositsInNgnBillion;
        return { passed, detail: "Tokens outstanding " + formatBillion(c.tokensOutstandingInNgnBillion) + " against matching deposits of " + formatBillion(c.matchingNairaDepositsInNgnBillion) + "." };
      },
      examples: { compliant: { tokensOutstandingInNgnBillion: 5.0, matchingNairaDepositsInNgnBillion: 5.0 }, nonCompliant: { tokensOutstandingInNgnBillion: 5.2, matchingNairaDepositsInNgnBillion: 5.0 } },
    },
    {
      id: "R20", clauses: "s.3.6, s.17.8", layer: 5, appliesTo: ["issuer"],
      title: "Systemic stablecoins carry extra duties",
      description: "A stablecoin that exceeds NGN 500 billion in circulation for 30 consecutive days, or has more than 5 million users, can be designated systemic and then needs real-time reserve reporting and stress testing.",
      check(c) {
        const isSystemic = (c.circulationInNgnBillion > SYSTEMIC_SUPPLY_IN_NGN_BILLION && c.daysAboveSupplyThreshold >= SYSTEMIC_DAYS) || c.userCount > SYSTEMIC_USER_COUNT;
        if (!isSystemic) return { passed: true, detail: "Below the systemic thresholds." };
        const passed = Boolean(c.hasSystemicObligations);
        return { passed, detail: passed ? "Above the thresholds, and the extra duties are in place." : "Above the thresholds, but real-time reporting and stress testing are not in place." };
      },
      examples: { compliant: { circulationInNgnBillion: 40, daysAboveSupplyThreshold: 0, userCount: 120000 }, nonCompliant: { circulationInNgnBillion: 620, daysAboveSupplyThreshold: 35, userCount: 900000, hasSystemicObligations: false } },
    },
    {
      id: "R21", clauses: "s.54.1, s.56.1", layer: 5, appliesTo: ["operator"],
      title: "Transition deadlines for firms already operating",
      description: "A firm that was already operating must register within 30 days, report within 60 days and apply for a licence within 180 days of the Regulations taking effect.",
      check(c) {
        const lateRegistration = c.daysSinceCommencement > 30 && !c.registered;
        const lateReporting = c.daysSinceCommencement > 60 && !c.reportingSubmitted;
        const lateLicence = c.daysSinceCommencement > 180 && !c.licenceApplied;
        const problems = [];
        if (lateRegistration) problems.push("registration (30 days)");
        if (lateReporting) problems.push("reporting (60 days)");
        if (lateLicence) problems.push("licence application (180 days)");
        return { passed: problems.length === 0, detail: problems.length ? "Overdue: " + problems.join(", ") + "." : "All deadlines that have fallen due were met." };
      },
      examples: { compliant: { daysSinceCommencement: 90, registered: true, reportingSubmitted: true, licenceApplied: false }, nonCompliant: { daysSinceCommencement: 90, registered: true, reportingSubmitted: false, licenceApplied: false } },
    },
  ];

  /* Runs every rule that applies to the case and returns the results. */
  function evaluateCase(caseData) {
    const results = RULES.filter((rule) => rule.appliesTo.includes(caseData.caseType)).map((rule) => {
      if (rule.appliesWhen && !rule.appliesWhen(caseData)) {
        return { ruleId: rule.id, clauses: rule.clauses, title: rule.title, layer: rule.layer, status: "notApplicable", detail: "Does not apply to this case.", consequence: "" };
      }
      const outcome = rule.check(caseData);
      return { ruleId: rule.id, clauses: rule.clauses, title: rule.title, layer: rule.layer, status: outcome.passed ? "passed" : "failed", detail: outcome.detail, consequence: outcome.passed ? "" : (rule.consequence || "") };
    });
    const failedCount = results.filter((result) => result.status === "failed").length;
    const passedCount = results.filter((result) => result.status === "passed").length;
    return { caseType: caseData.caseType, results, passedCount, failedCount, compliant: failedCount === 0 };
  }

  /* ----- ready-made cases for the page ----- */

  const goodIssuer = {
    caseType: "issuer", licenceType: "class2", directedAtNigeria: true, hasCbnLicence: true, incorporatedInNigeria: true, paidUpCapitalInNgnBillion: 15,
    isAlgorithmic: false, backedMainlyByVirtualAssets: false, linkedToSanctionedPersons: false, redeemableAtPar: true,
    paysYield: false, marketedAsDepositOrInsured: false, reserveRatio: 1.03, mintedBeforeReserveReceived: false,
    reservesUsedForLendingOrStaking: false, daysSinceReserveReconciliation: 1, daysSinceIndependentAttestation: 20,
    circulationInNgnBillion: 40, daysAboveSupplyThreshold: 0, userCount: 120000, hasSystemicObligations: false,
  };

  const CASE_SCENARIOS = [
    { id: "goodIssuer", title: "A compliant Class 2 issuer", description: "A dollar stablecoin issuer that meets every rule.", data: Object.assign({}, goodIssuer) },
    { id: "algorithmic", title: "An algorithmic stablecoin", description: "A token that holds its peg by an algorithm, not by reserves.", data: Object.assign({}, goodIssuer, { isAlgorithmic: true }) },
    { id: "yield", title: "A token that pays yield", description: "Holders earn interest just for holding the token.", data: Object.assign({}, goodIssuer, { paysYield: true }) },
    { id: "thinReserves", title: "Thin reserves and an old attestation", description: "Reserves exactly one for one, minted early, attested 45 days ago.", data: Object.assign({}, goodIssuer, { reserveRatio: 1.0, mintedBeforeReserveReceived: true, daysSinceIndependentAttestation: 45 }) },
    { id: "foreignExchange", title: "A foreign exchange with no Nigerian entity", description: "An offshore platform serving Nigerians with a small local office.", data: { caseType: "serviceProvider", directedAtNigeria: true, hasCbnLicence: false, incorporatedInNigeria: false, licenceType: "otherServices", paidUpCapitalInNgnBillion: 0.3, paysYield: false, marketedAsDepositOrInsured: false } },
    { id: "p2pNoBvn", title: "A peer-to-peer trade with a name mismatch", description: "The paying account name does not match the customer's BVN record.", data: { caseType: "p2pTrade", platformHasCbnApproval: true, bvnNameMatchesCustomer: false, travelRuleDataPresent: true, splitToAvoidRules: false } },
    { id: "importNoFormM", title: "An import paid in USDT with no Form M", description: "A business pays a foreign supplier in a stablecoin.", data: { caseType: "tradePayment", direction: "import", hasFormM: false, splitToAvoidRules: false } },
    { id: "lateRedemption", title: "A redemption paid after three days with a fee", description: "A holder redeems tokens and waits too long.", data: { caseType: "redemption", redeemedAtPar: true, businessDaysToPay: 3, feeChargedInNgn: 500 } },
    { id: "overIssuedToken", title: "A deposit token that is over-issued", description: "A bank issues more deposit tokens than it has matching deposits.", data: { caseType: "depositMoneyToken", issuerIsDepositMoneyBank: true, hasCbnPriorWrittenApproval: true, tokensOutstandingInNgnBillion: 5.2, matchingNairaDepositsInNgnBillion: 5.0 } },
    { id: "lateOperator", title: "An existing operator that missed a deadline", description: "Operating for 90 days, registered, but has not reported.", data: { caseType: "operator", daysSinceCommencement: 90, registered: true, reportingSubmitted: false, licenceApplied: false } },
    { id: "systemic", title: "A very large issuer without systemic duties", description: "NGN 620 billion in circulation for 35 days.", data: Object.assign({}, goodIssuer, { circulationInNgnBillion: 620, daysAboveSupplyThreshold: 35, userCount: 900000, hasSystemicObligations: false }) },
  ];

  /* ----- the rule tests ----- */

  function runRuleTests() {
    const tests = [];
    RULES.forEach((rule) => {
      const compliantOutcome = rule.check(rule.examples.compliant);
      tests.push({ id: rule.id + "a", ruleId: rule.id, clauses: rule.clauses, name: rule.title + ": a compliant case passes", expected: "Pass", observed: compliantOutcome.passed ? "Pass" : "Fail", passed: compliantOutcome.passed === true });
      const nonCompliantOutcome = rule.check(rule.examples.nonCompliant);
      tests.push({ id: rule.id + "b", ruleId: rule.id, clauses: rule.clauses, name: rule.title + ": a non-compliant case fails", expected: "Fail", observed: nonCompliantOutcome.passed ? "Pass" : "Fail", passed: nonCompliantOutcome.passed === false });
    });
    // The engine must also pick only the rules that apply to a case type
    const redemptionRules = evaluateCase({ caseType: "redemption", redeemedAtPar: true, businessDaysToPay: 1, feeChargedInNgn: 0 }).results.map((result) => result.ruleId);
    tests.push({ id: "E1", ruleId: "engine", clauses: "", name: "A redemption case is checked only against the redemption rule", expected: "R11 only", observed: redemptionRules.join(", "), passed: redemptionRules.length === 1 && redemptionRules[0] === "R11" });
    const importResults = evaluateCase({ caseType: "tradePayment", direction: "import", hasFormM: true, splitToAvoidRules: false }).results;
    const exportRule = importResults.find((result) => result.ruleId === "R13");
    tests.push({ id: "E2", ruleId: "engine", clauses: "", name: "The export rule is not applicable to an import payment", expected: "notApplicable", observed: exportRule ? exportRule.status : "missing", passed: Boolean(exportRule) && exportRule.status === "notApplicable" });
    const goodIssuerResult = evaluateCase(CASE_SCENARIOS[0].data);
    tests.push({ id: "E3", ruleId: "engine", clauses: "", name: "The compliant issuer scenario passes every rule", expected: "0 failed", observed: goodIssuerResult.failedCount + " failed", passed: goodIssuerResult.compliant });
    CASE_SCENARIOS.slice(1).forEach((scenario, index) => {
      const outcome = evaluateCase(scenario.data);
      tests.push({ id: "E" + (4 + index), ruleId: "engine", clauses: "", name: "Scenario \"" + scenario.title + "\" is flagged", expected: "At least 1 failed", observed: outcome.failedCount + " failed", passed: outcome.failedCount >= 1 });
    });
    const passedCount = tests.filter((test) => test.passed).length;
    return { results: tests, passedCount, totalCount: tests.length };
  }

  window.SG.CbnRules = { RULES, CASE_SCENARIOS, evaluateCase, runRuleTests };
})();
