/*
 * registry.js
 * Illustrative reference data used by the simulation: tokens, chains, partners and sanctioned wallets.
 * The values are examples for testing the controls. They are NOT real licence records,
 * real measurements or real sanctions lists.
 */
(function () {
  "use strict";
  window.SG = window.SG || {};

  window.SG.registry = {
    tokens: [
      { symbol: "USDC", issuerName: "Circle", issuerLicensed: true, approvedByBank: true, daysSinceReserveAttestation: 12 },
      { symbol: "USDT", issuerName: "Tether", issuerLicensed: true, approvedByBank: true, daysSinceReserveAttestation: 25 },
      { symbol: "cNGN", issuerName: "Wrapped CBDC (naira-pegged)", issuerLicensed: true, approvedByBank: true, daysSinceReserveAttestation: 10 },
      { symbol: "NEWCOIN", issuerName: "Unknown Labs", issuerLicensed: false, approvedByBank: false, daysSinceReserveAttestation: 90 },
      { symbol: "STALECOIN", issuerName: "Old Reserve Co", issuerLicensed: true, approvedByBank: true, daysSinceReserveAttestation: 75 },
    ],
    chains: [
      { name: "Ethereum", approvedByBank: true, typicalFinalitySeconds: 780 },
      { name: "Tron", approvedByBank: true, typicalFinalitySeconds: 60 },
      { name: "Tempo", approvedByBank: true, typicalFinalitySeconds: 1 },
      { name: "Arc", approvedByBank: true, typicalFinalitySeconds: 1 },
      { name: "SlowExampleChain", approvedByBank: false, typicalFinalitySeconds: 3600 },
    ],
    partners: [
      { name: "Lagos Remit Partner Ltd", centralBankLicensed: true },
      { name: "Unlicensed Transfer Co", centralBankLicensed: false },
    ],
    sanctionedWallets: [
      "0xBAD0000000000000000000000000000000000001",
      "0xBAD0000000000000000000000000000000000002",
    ],
    beneficiaryAccounts: {
      "Ada Obi (0123456789)": 250000,
      "Tunde Bello (0234567890)": 90000,
      "Chioma Eze (0345678901)": 480000,
    },
    bankSettlementWallet: "0xBANK0000000000000000000000000000000000AA",
  };
})();
