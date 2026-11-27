/* page_resolv.js: behaviour of resolv.html */
(function () {
  "use strict";
  const UI = window.SG.UI;
  const Scenarios = window.SG.Scenarios;
  const defenceSettings = {};
  Scenarios.RESOLV_DEFENCES.forEach((defence) => { defenceSettings[defence.id] = true; });

  function drawToggles() {
    document.getElementById("defence-toggles").innerHTML = Scenarios.RESOLV_DEFENCES.map((defence) =>
      '<div class="toggle-row"><input type="checkbox" id="defence-' + defence.id + '"' + (defenceSettings[defence.id] ? " checked" : "") + ">" +
      '<label for="defence-' + defence.id + '" style="margin:0;font-weight:600">' + UI.escapeHtml(defence.name) + ' <span class="badge">Layer ' + defence.layer + "</span></label></div>"
    ).join("");
    Scenarios.RESOLV_DEFENCES.forEach((defence) => {
      document.getElementById("defence-" + defence.id).addEventListener("change", (event) => { defenceSettings[defence.id] = event.target.checked; });
    });
  }

  function outcomeHtml(result) {
    const stopped = result.unbackedTokensMinted === 0;
    return '<div class="status-banner ' + (stopped ? "completed" : "blocked") + '">' + (stopped ? "Attack stopped: no unbacked tokens were created." : "Attack succeeded: unbacked tokens were created.") + "</div>" +
      '<div class="metrics">' +
      '<div class="metric"><div class="value">' + UI.formatNumber(result.unbackedTokensMinted) + '</div><div class="label">Unbacked tokens minted</div></div>' +
      '<div class="metric"><div class="value">USD ' + result.priceAfterAttackInUsd.toFixed(2) + '</div><div class="label">Price after the attack</div></div>' +
      '<div class="metric"><div class="value">USD ' + UI.formatNumber(result.bankLossInUsd) + '</div><div class="label">Bank loss</div></div></div>' +
      '<h3>Timeline</h3><ol class="timeline">' + result.timeline.map((line) => "<li>" + UI.escapeHtml(line) + "</li>").join("") + "</ol>";
  }

  function drawMatrix() {
    const rows = Scenarios.runResolvDefenceMatrix();
    document.getElementById("matrix").innerHTML = "<table><tr><th>Defences</th><th>Unbacked tokens</th><th>Price</th><th>Bank loss (USD)</th><th>Result</th></tr>" +
      rows.map((row) => {
        const stopped = row.result.unbackedTokensMinted === 0;
        const reducedLoss = !stopped && row.result.bankLossInUsd < 1850000;
        const label = stopped ? '<span class="badge pass">Stopped</span>' : reducedLoss || row.result.priceAfterAttackInUsd === 1 ? '<span class="badge warn">Damage limited</span>' : '<span class="badge fail">Attack succeeds</span>';
        return "<tr><td>" + UI.escapeHtml(row.label) + '</td><td class="number">' + UI.formatNumber(row.result.unbackedTokensMinted) + '</td><td class="number">' + row.result.priceAfterAttackInUsd.toFixed(2) + '</td><td class="number">' + UI.formatNumber(row.result.bankLossInUsd) + "</td><td>" + label + "</td></tr>";
      }).join("") + "</table>";
  }

  document.getElementById("run").addEventListener("click", async () => {
    const result = Scenarios.runResolvReplay(defenceSettings);
    document.getElementById("outcome").innerHTML = outcomeHtml(result);
    const switchedOn = Scenarios.RESOLV_DEFENCES.filter((defence) => defenceSettings[defence.id]).map((defence) => defence.name);
    await window.SG.Store.addAuditEntry({
      source: "Resolv replay",
      summary: "Defences on: " + (switchedOn.length ? switchedOn.join(", ") : "none"),
      status: result.unbackedTokensMinted === 0 ? "Stopped" : "Attack succeeded",
      detail: "Unbacked tokens " + result.unbackedTokensMinted + ", price " + result.priceAfterAttackInUsd + ", bank loss USD " + result.bankLossInUsd,
    });
  });
  document.getElementById("all-on").addEventListener("click", () => { Scenarios.RESOLV_DEFENCES.forEach((defence) => { defenceSettings[defence.id] = true; }); drawToggles(); });
  document.getElementById("all-off").addEventListener("click", () => { Scenarios.RESOLV_DEFENCES.forEach((defence) => { defenceSettings[defence.id] = false; }); drawToggles(); });

  UI.buildPage("resolv");
  drawToggles();
  drawMatrix();
})();
