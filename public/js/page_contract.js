/* page_contract.js: behaviour of contract.html */
(function () {
  "use strict";
  const UI = window.SG.UI;
  const SAFEGUARD_LABELS = {
    multiPartyApproval: ["Multi-party approval for minting", "Minting needs two valid signing keys."],
    mintCap: ["Daily mint cap", "Total minted in one day cannot pass the cap (1,000,000 tokens)."],
    reserveBackingCheck: ["Reserve backing check", "A mint is refused if reserves would not cover the new supply."],
    pauseFunction: ["Pause function", "The issuer can stop minting, transfers and redemption."],
    freezeFunction: ["Freeze function", "The issuer can lock a wallet."],
  };
  const APPROVER_KEYS = ["Issuer key A", "Issuer key B", "Issuer key C", "Attacker cloud key (not a valid key)"];

  let contract = window.SG.createStablecoinContract();
  let safeguardSettings = Object.assign({}, contract.configuration.safeguardsEnabled);

  function newContract() {
    contract = window.SG.createStablecoinContract({ safeguardsEnabled: safeguardSettings });
    draw();
  }

  function drawToggles() {
    document.getElementById("safeguard-toggles").innerHTML = Object.keys(SAFEGUARD_LABELS).map((id) =>
      '<div class="toggle-row"><input type="checkbox" id="safeguard-' + id + '"' + (safeguardSettings[id] ? " checked" : "") + ">" +
      '<label for="safeguard-' + id + '" style="margin:0;font-weight:600">' + SAFEGUARD_LABELS[id][0] + "<small>" + SAFEGUARD_LABELS[id][1] + "</small></label></div>"
    ).join("");
    Object.keys(SAFEGUARD_LABELS).forEach((id) => {
      document.getElementById("safeguard-" + id).addEventListener("change", (event) => {
        safeguardSettings[id] = event.target.checked;
        contract.configuration.safeguardsEnabled[id] = event.target.checked;
        draw();
      });
    });
  }

  function drawApproverKeys() {
    document.getElementById("approver-keys").innerHTML = APPROVER_KEYS.map((key, index) =>
      '<label><input type="checkbox" name="approver" value="' + (index < 3 ? key : "Attacker cloud key") + '"' + (index === 0 ? " checked" : "") + "> " + key + "</label>"
    ).join("");
  }

  function selectedApprovals() {
    return Array.from(document.querySelectorAll('input[name="approver"]:checked')).map((box) => box.value);
  }

  function draw() {
    const state = contract.state;
    const price = contract.marketPriceInUsd();
    document.getElementById("state-metrics").innerHTML =
      '<div class="metric"><div class="value">' + UI.formatNumber(state.totalSupply) + '</div><div class="label">Total supply (tokens)</div></div>' +
      '<div class="metric"><div class="value">USD ' + UI.formatNumber(state.reservesInUsd) + '</div><div class="label">Reserves</div></div>' +
      '<div class="metric"><div class="value">USD ' + price.toFixed(2) + '</div><div class="label">Market price (illustrative)</div></div>' +
      '<div class="metric"><div class="value">' + UI.formatNumber(state.mintedToday) + '</div><div class="label">Minted today</div></div>' +
      '<div class="metric"><div class="value">' + (state.isPaused ? "Paused" : "Active") + '</div><div class="label">Contract status</div></div>' +
      '<div class="metric"><div class="value">' + state.frozenWallets.size + '</div><div class="label">Frozen wallets</div></div>';
    document.getElementById("balances").innerHTML = "<table><tr><th>Wallet</th><th>Tokens</th><th>Status</th></tr>" +
      Object.entries(state.balances).map(([wallet, amount]) =>
        "<tr><td>" + UI.escapeHtml(wallet) + '</td><td class="number">' + UI.formatNumber(amount) + "</td><td>" + (state.frozenWallets.has(wallet) ? '<span class="badge fail">Frozen</span>' : '<span class="badge pass">Normal</span>') + "</td></tr>"
      ).join("") + "</table>";
    const rows = state.activityLog.slice().reverse().slice(0, 30).map((entry) =>
      "<tr><td>" + UI.escapeHtml(entry.action) + '</td><td><span class="badge ' + (entry.succeeded ? "pass" : "fail") + '">' + (entry.succeeded ? "OK" : "Rejected") + "</span></td><td>" + UI.escapeHtml(entry.reason) + "</td></tr>"
    ).join("");
    document.getElementById("activity-log").innerHTML = rows ? "<table><tr><th>Action</th><th>Result</th><th>Reason</th></tr>" + rows + "</table>" : "<p>No actions yet.</p>";
  }

  async function runAction(label, action) {
    const result = action();
    draw();
    await window.SG.Store.addAuditEntry({ source: "Contract", summary: label, status: result.ok ? "OK" : "Rejected", detail: result.reason });
  }

  function numberFrom(elementId) { return Number(document.getElementById(elementId).value); }
  function textFrom(elementId) { return document.getElementById(elementId).value.trim(); }

  document.getElementById("deposit").addEventListener("click", () => runAction("Deposit reserves", () => contract.depositReserves(numberFrom("deposit-amount"))));
  document.getElementById("mint").addEventListener("click", () => runAction("Mint", () => contract.mint(numberFrom("mint-amount"), textFrom("mint-wallet"), selectedApprovals())));
  document.getElementById("transfer").addEventListener("click", () => runAction("Transfer", () => contract.transfer(textFrom("from-wallet"), textFrom("to-wallet"), numberFrom("move-amount"))));
  document.getElementById("redeem").addEventListener("click", () => runAction("Redeem", () => contract.redeem(textFrom("from-wallet"), numberFrom("move-amount"))));
  document.getElementById("freeze").addEventListener("click", () => runAction("Freeze", () => contract.freezeWallet(textFrom("freeze-wallet"))));
  document.getElementById("unfreeze").addEventListener("click", () => runAction("Unfreeze", () => contract.unfreezeWallet(textFrom("freeze-wallet"))));
  document.getElementById("pause").addEventListener("click", () => runAction("Pause", () => contract.pause()));
  document.getElementById("unpause").addEventListener("click", () => runAction("Unpause", () => contract.unpause()));
  document.getElementById("reset").addEventListener("click", () => { safeguardSettings = { multiPartyApproval: true, mintCap: true, reserveBackingCheck: true, pauseFunction: true, freezeFunction: true }; drawToggles(); newContract(); });
  document.getElementById("new-day").addEventListener("click", () => { contract.resetDailyMintCounter(); draw(); });

  /* ---------- quick tries: ready-made situations with a plain-English explanation ---------- */

  const QUICK_TRIES = {
    oneKey: {
      title: "Mint with one key",
      learn: "Multi-party approval means one stolen key cannot create tokens alone (the weakness in the Resolv attack).",
      run() { contract.depositReserves(500000); return contract.mint(500000, "Customer wallet", ["Issuer key A"]); },
    },
    twoKeys: {
      title: "Mint with two keys",
      learn: "With two valid approvals and enough reserves, a normal mint goes through.",
      run() { contract.depositReserves(500000); return contract.mint(500000, "Customer wallet", ["Issuer key A", "Issuer key B"]); },
    },
    aboveCap: {
      title: "Mint above the daily cap",
      learn: "A daily cap limits the damage if keys are ever misused, because only a small amount can be created in a day.",
      run() { contract.depositReserves(2000000); return contract.mint(2000000, "Customer wallet", ["Issuer key A", "Issuer key B"]); },
    },
    noReserves: {
      title: "Mint without reserves",
      learn: "The reserve check refuses to create tokens that are not backed one for one, which protects the peg.",
      run() { return contract.mint(500000, "Customer wallet", ["Issuer key A", "Issuer key B"]); },
    },
    frozen: {
      title: "Transfer from a frozen wallet",
      learn: "Freezing lets the issuer or a bank stop suspicious funds quickly, which supports financial crime controls.",
      run() { contract.transfer("Issuer treasury", "Customer wallet", 1000); contract.freezeWallet("Customer wallet"); return contract.transfer("Customer wallet", "Other wallet", 500); },
    },
    paused: {
      title: "Mint while paused",
      learn: "A pause lets the issuer stop everything at once while an incident is investigated.",
      run() { contract.depositReserves(500000); contract.pause(); return contract.mint(500000, "Customer wallet", ["Issuer key A", "Issuer key B"]); },
    },
  };

  async function runQuickTry(tryId) {
    const quickTry = QUICK_TRIES[tryId];
    newContract();                                   // a fresh contract, using the safeguards currently ticked
    const result = quickTry.run();
    draw();
    const resultText = result.ok ? "Allowed: " + result.reason : "Rejected: " + result.reason;
    document.getElementById("quick-result").innerHTML =
      "<b>" + UI.escapeHtml(quickTry.title) + ":</b> " + UI.escapeHtml(resultText) + "<br><span style='font-weight:400'>" + UI.escapeHtml(quickTry.learn) + "</span>";
    await window.SG.Store.addAuditEntry({ source: "Contract", summary: "Quick try: " + quickTry.title, status: result.ok ? "OK" : "Rejected", detail: result.reason });
  }

  document.querySelectorAll("[data-try]").forEach((button) => {
    button.addEventListener("click", () => runQuickTry(button.dataset.try));
  });

  UI.buildPage("contract");
  drawToggles();
  drawApproverKeys();
  draw();
})();
