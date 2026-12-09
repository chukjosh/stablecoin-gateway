/*
 * ui.js
 * Shared page furniture: the header with navigation, the footer and a few helpers.
 * Every page includes this file and calls SG.UI.buildPage("pageId").
 */
(function () {
  "use strict";
  window.SG = window.SG || {};

  const NAVIGATION_PAGES = [
    { id: "home", label: "Home", file: "index.html" },
    { id: "gateway", label: "Gateway", file: "gateway.html" },
    { id: "contract", label: "Contract", file: "contract.html" },
    { id: "cbn", label: "CBN rules", file: "cbn_rules.html" },
    { id: "resolv", label: "Resolv replay", file: "resolv.html" },
    { id: "checklist", label: "Checklist", file: "checklist.html" },
    { id: "results", label: "Results", file: "results.html" },
    { id: "guide", label: "Guide", file: "guide.html" },
  ];

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));
  }

  function formatNumber(value) { return Number(value).toLocaleString("en-US"); }

  function buildPage(activePageId) {
    const headerHtml =
      '<header class="site-header"><div class="site-header-inner">' +
      '<a class="brand" href="index.html"><img src="img/lasu-logo.png" alt="LASU logo"><span>Stablecoin Integration Gateway</span></a>' +
      '<nav class="nav" aria-label="Main navigation">' +
      NAVIGATION_PAGES.map((page) =>
        '<a href="' + page.file + '"' + (page.id === activePageId ? ' class="active" aria-current="page"' : "") + ">" + page.label + "</a>"
      ).join("") +
      "</nav></div></header>";
    document.body.insertAdjacentHTML("afterbegin", headerHtml);
    document.body.insertAdjacentHTML(
      "beforeend",
      '<footer class="site-footer">Group 8 (Group A), Department of Computer Science, Lagos State University, Ojo. ' +
      "Educational simulation: no real money, tokens or blockchain are used.</footer>"
    );
  }

  /* Shows whether server.py is running, in any element with id="server-status". */
  async function showServerStatus() {
    const element = document.getElementById("server-status");
    if (!element) return;
    const available = await window.SG.Store.isServerAvailable();
    element.innerHTML = '<span class="status-dot ' + (available ? "on" : "") + '"></span>' +
      (available ? "server.py is running: records are saved on the server." : "Browser-only mode: records are saved in this browser.");
  }

  const STEP_SYMBOLS = { passed: "\u2713", failed: "\u2717", switchedOff: "!", notReached: "\u2013" };
  const STEP_LABELS = { passed: "Passed", failed: "Failed", switchedOff: "Switched off", notReached: "Not reached" };

  function renderSteps(steps) {
    const layerNames = window.SG.Controls.LAYER_NAMES;
    return '<ol class="steps">' + steps.map((step) =>
      "<li>" +
      '<span class="step-icon ' + step.outcome + '" aria-label="' + STEP_LABELS[step.outcome] + '">' + STEP_SYMBOLS[step.outcome] + "</span>" +
      "<div>" +
      '<div class="step-title">' + escapeHtml(step.name) + ' <span class="badge">Layer ' + step.layer + ": " + layerNames[step.layer] + "</span>" +
      ' <span class="badge ' + (step.outcome === "passed" ? "pass" : step.outcome === "failed" ? "fail" : step.outcome === "switchedOff" ? "warn" : "off") + '">' + STEP_LABELS[step.outcome] + "</span></div>" +
      '<div class="step-detail">' + escapeHtml(step.detail) + "</div></div></li>"
    ).join("") + "</ol>";
  }

  function downloadTextFile(fileName, text, mimeType) {
    const blob = new Blob([text], { type: mimeType });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  /* Counts a number up (or down) on screen. A duration of 0 shows the final value at once. */
  function animateNumber(element, fromValue, toValue, durationMilliseconds, prefix) {
    const text = (value) => prefix + Number(Math.round(value)).toLocaleString("en-US");
    if (durationMilliseconds <= 0) { element.textContent = text(toValue); return Promise.resolve(); }
    return new Promise((resolve) => {
      const startTime = performance.now();
      function frame(now) {
        const progress = Math.min(1, (now - startTime) / durationMilliseconds);
        element.textContent = text(fromValue + (toValue - fromValue) * progress);
        if (progress < 1) requestAnimationFrame(frame); else resolve();
      }
      requestAnimationFrame(frame);
    });
  }

  window.SG.UI = { animateNumber, buildPage, showServerStatus, renderSteps, escapeHtml, formatNumber, downloadTextFile };
})();
