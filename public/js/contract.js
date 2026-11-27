/*
 * contract.js
 * A simulated stablecoin contract with the safeguards the framework recommends:
 *   - multi-party approval for minting       - a daily mint cap
 *   - a reserve backing check on minting      - pause and freeze functions
 * Each safeguard can be switched off, so you can see what happens without it.
 * This is plain JavaScript that behaves like a contract. It does not run on a blockchain.
 */
(function () {
  "use strict";
  window.SG = window.SG || {};

  /* Calibration: the Resolv incident reportedly minted about 80 million unbacked tokens and the
     price fell about 74 percent. This model scales the price fall to match those two public figures. */
  const REPORTED_UNBACKED_TOKENS = 80000000;
  const REPORTED_PRICE_FALL = 0.74;

  function createStablecoinContract(settings) {
    const configuration = Object.assign({
      tokenName: "Demo Dollar",
      requiredApprovals: 2,
      dailyMintCapInTokens: 1000000,
      initialSupplyInTokens: 100000000,
      initialReservesInUsd: 100000000,
      validApproverKeys: ["Issuer key A", "Issuer key B", "Issuer key C"],
      safeguardsEnabled: { multiPartyApproval: true, mintCap: true, reserveBackingCheck: true, pauseFunction: true, freezeFunction: true },
    }, settings || {});
    configuration.safeguardsEnabled = Object.assign({ multiPartyApproval: true, mintCap: true, reserveBackingCheck: true, pauseFunction: true, freezeFunction: true }, configuration.safeguardsEnabled);

    const state = {
      totalSupply: configuration.initialSupplyInTokens,
      reservesInUsd: configuration.initialReservesInUsd,
      mintedToday: 0,
      isPaused: false,
      frozenWallets: new Set(),
      balances: { "Issuer treasury": configuration.initialSupplyInTokens },
      activityLog: [],
    };

    function record(action, succeeded, reason) {
      const entry = { action, succeeded, reason };
      state.activityLog.push(entry);
      return { ok: succeeded, reason };
    }

    function uniqueValidApprovals(approverKeys) {
      const unique = Array.from(new Set(approverKeys || []));
      return unique.filter((key) => configuration.validApproverKeys.includes(key));
    }

    /* Price in USD. If supply is not backed by reserves, the price falls (illustrative model). */
    function marketPriceInUsd() {
      let frozenTokens = 0;
      state.frozenWallets.forEach((wallet) => { frozenTokens += state.balances[wallet] || 0; });
      /* Tokens locked in frozen wallets cannot be sold, so they do not push the price down. */
      const unbackedTokens = Math.max(0, state.totalSupply - state.reservesInUsd - frozenTokens);
      const fallFraction = Math.min(1, unbackedTokens / REPORTED_UNBACKED_TOKENS);
      return Math.round((1 - REPORTED_PRICE_FALL * fallFraction) * 100) / 100;
    }

    return {
      configuration,
      state,
      marketPriceInUsd,

      mint(amountInTokens, toWallet, approverKeys) {
        const label = "Mint " + amountInTokens.toLocaleString("en-US") + " to " + toWallet;
        if (state.isPaused && configuration.safeguardsEnabled.pauseFunction) return record(label, false, "Contract is paused.");
        if (configuration.safeguardsEnabled.multiPartyApproval) {
          const approvals = uniqueValidApprovals(approverKeys);
          if (approvals.length < configuration.requiredApprovals) {
            return record(label, false, "Needs " + configuration.requiredApprovals + " valid approvals but has " + approvals.length + ".");
          }
        } else if (uniqueValidApprovals(approverKeys).length < 1) {
          return record(label, false, "Needs at least one valid signing key.");
        }
        if (configuration.safeguardsEnabled.mintCap && state.mintedToday + amountInTokens > configuration.dailyMintCapInTokens) {
          return record(label, false, "Daily mint cap of " + configuration.dailyMintCapInTokens.toLocaleString("en-US") + " would be exceeded.");
        }
        if (configuration.safeguardsEnabled.reserveBackingCheck && state.reservesInUsd < state.totalSupply + amountInTokens) {
          return record(label, false, "Reserves would not fully back the new supply.");
        }
        state.totalSupply += amountInTokens;
        state.mintedToday += amountInTokens;
        state.balances[toWallet] = (state.balances[toWallet] || 0) + amountInTokens;
        return record(label, true, "Minted.");
      },

      transfer(fromWallet, toWallet, amountInTokens) {
        const label = "Transfer " + amountInTokens.toLocaleString("en-US") + " from " + fromWallet + " to " + toWallet;
        if (state.isPaused && configuration.safeguardsEnabled.pauseFunction) return record(label, false, "Contract is paused.");
        if (configuration.safeguardsEnabled.freezeFunction && (state.frozenWallets.has(fromWallet) || state.frozenWallets.has(toWallet))) {
          return record(label, false, "A wallet in this transfer is frozen.");
        }
        if ((state.balances[fromWallet] || 0) < amountInTokens) return record(label, false, "Insufficient balance.");
        state.balances[fromWallet] -= amountInTokens;
        state.balances[toWallet] = (state.balances[toWallet] || 0) + amountInTokens;
        return record(label, true, "Transferred.");
      },

      redeem(fromWallet, amountInTokens) {
        const label = "Redeem " + amountInTokens.toLocaleString("en-US") + " from " + fromWallet;
        if (state.isPaused && configuration.safeguardsEnabled.pauseFunction) return record(label, false, "Contract is paused, so redemption is paused.");
        if (configuration.safeguardsEnabled.freezeFunction && state.frozenWallets.has(fromWallet)) return record(label, false, "Wallet is frozen.");
        if ((state.balances[fromWallet] || 0) < amountInTokens) return record(label, false, "Insufficient balance.");
        state.balances[fromWallet] -= amountInTokens;
        state.totalSupply -= amountInTokens;
        state.reservesInUsd -= amountInTokens;
        return record(label, true, "Redeemed at par from reserves.");
      },

      freezeWallet(wallet) {
        if (!configuration.safeguardsEnabled.freezeFunction) return record("Freeze " + wallet, false, "Freeze function is switched off.");
        state.frozenWallets.add(wallet);
        return record("Freeze " + wallet, true, "Wallet frozen.");
      },
      unfreezeWallet(wallet) {
        state.frozenWallets.delete(wallet);
        return record("Unfreeze " + wallet, true, "Wallet unfrozen.");
      },
      pause() {
        if (!configuration.safeguardsEnabled.pauseFunction) return record("Pause contract", false, "Pause function is switched off.");
        state.isPaused = true;
        return record("Pause contract", true, "Contract paused.");
      },
      unpause() {
        state.isPaused = false;
        return record("Unpause contract", true, "Contract unpaused.");
      },
      depositReserves(amountInUsd) {
        state.reservesInUsd += amountInUsd;
        return record("Deposit " + amountInUsd.toLocaleString("en-US") + " USD into reserves", true, "Reserves increased.");
      },
      resetDailyMintCounter() { state.mintedToday = 0; },
    };
  }

  window.SG.createStablecoinContract = createStablecoinContract;
  window.SG.REPORTED_UNBACKED_TOKENS = REPORTED_UNBACKED_TOKENS;
})();
