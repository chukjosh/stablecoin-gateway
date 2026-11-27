/*
 * ledger.js
 * Simulated ledgers: a bank ledger (naira accounts) and a token ledger (stablecoin balances).
 * Nothing here is a real blockchain or a real bank. It exists to test the framework controls.
 */
(function () {
  "use strict";
  window.SG = window.SG || {};

  function createBankLedger(openingAccounts) {
    const accountBalancesInNaira = Object.assign({}, openingAccounts);
    const postedEntries = [];

    return {
      accountBalancesInNaira,
      postedEntries,
      creditAccount(accountName, amountInNaira, amountInUsd, reference, postedOnDay) {
        if (!(accountName in accountBalancesInNaira)) throw new Error("Unknown account: " + accountName);
        accountBalancesInNaira[accountName] += amountInNaira;
        const entry = { accountName, amountInNaira, amountInUsd, reference, postedOnDay };
        postedEntries.push(entry);
        return entry;
      },
      totalCreditedInUsd() {
        return postedEntries.reduce((sum, entry) => sum + entry.amountInUsd, 0);
      },
    };
  }

  function createTokenLedger() {
    const balancesBySymbol = {};
    const events = [];

    function balanceOf(symbol, wallet) {
      return (balancesBySymbol[symbol] && balancesBySymbol[symbol][wallet]) || 0;
    }
    function setBalance(symbol, wallet, amount) {
      balancesBySymbol[symbol] = balancesBySymbol[symbol] || {};
      balancesBySymbol[symbol][wallet] = amount;
    }

    return {
      balancesBySymbol,
      events,
      balanceOf,
      mint(symbol, wallet, amount) {
        setBalance(symbol, wallet, balanceOf(symbol, wallet) + amount);
        events.push({ type: "mint", symbol, wallet, amount });
      },
      transfer(symbol, fromWallet, toWallet, amount) {
        if (balanceOf(symbol, fromWallet) < amount) throw new Error("Insufficient token balance");
        setBalance(symbol, fromWallet, balanceOf(symbol, fromWallet) - amount);
        setBalance(symbol, toWallet, balanceOf(symbol, toWallet) + amount);
        events.push({ type: "transfer", symbol, fromWallet, toWallet, amount });
      },
      burn(symbol, wallet, amount) {
        if (balanceOf(symbol, wallet) < amount) throw new Error("Insufficient token balance");
        setBalance(symbol, wallet, balanceOf(symbol, wallet) - amount);
        events.push({ type: "burn", symbol, wallet, amount });
      },
      totalRedeemedInUsd() {
        return events.filter((event) => event.type === "burn").reduce((sum, event) => sum + event.amount, 0);
      },
    };
  }

  /* Compares what the token ledger says was redeemed with what the bank ledger says was credited. */
  function reconcileLedgers(bankLedger, tokenLedger) {
    const tokensRedeemedInUsd = tokenLedger.totalRedeemedInUsd();
    const bankCreditedInUsd = bankLedger.totalCreditedInUsd();
    const differenceInUsd = Math.round((tokensRedeemedInUsd - bankCreditedInUsd) * 100) / 100;
    return { tokensRedeemedInUsd, bankCreditedInUsd, differenceInUsd, matched: differenceInUsd === 0 };
  }

  window.SG.createBankLedger = createBankLedger;
  window.SG.createTokenLedger = createTokenLedger;
  window.SG.reconcileLedgers = reconcileLedgers;
})();
