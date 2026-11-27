/*
 * store.js
 * Saves the audit log, test results and checklist answers.
 * It always saves in the browser (localStorage). If server.py is running, it also
 * saves to the data folder on the server, so the records survive a cleared browser.
 */
(function () {
  "use strict";
  window.SG = window.SG || {};

  const AUDIT_LOG_KEY = "stablecoinGateway.auditLog";
  const TEST_RESULTS_KEY = "stablecoinGateway.testResults";
  const CHECKLIST_KEY = "stablecoinGateway.checklistAnswers";
  let serverAvailableCache = null;

  function readLocal(storageKey, fallbackValue) {
    try {
      const rawText = window.localStorage.getItem(storageKey);
      return rawText ? JSON.parse(rawText) : fallbackValue;
    } catch (error) {
      return fallbackValue;
    }
  }

  function writeLocal(storageKey, value) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(value));
    } catch (error) {
      /* Storage can be blocked (for example in private mode). The app still works without it. */
    }
  }

  async function isServerAvailable() {
    if (serverAvailableCache !== null) return serverAvailableCache;
    if (window.location.protocol === "file:") {
      serverAvailableCache = false;
      return false;
    }
    try {
      const response = await fetch("/api/health", { cache: "no-store" });
      serverAvailableCache = response.ok;
    } catch (error) {
      serverAvailableCache = false;
    }
    return serverAvailableCache;
  }

  async function sendToServer(path, method, bodyObject) {
    if (!(await isServerAvailable())) return null;
    try {
      const response = await fetch(path, {
        method: method,
        headers: { "Content-Type": "application/json" },
        body: bodyObject === undefined ? undefined : JSON.stringify(bodyObject),
      });
      return response.ok ? await response.json() : null;
    } catch (error) {
      return null;
    }
  }

  async function addAuditEntry(entry) {
    const completeEntry = Object.assign(
      { id: Date.now() + "-" + Math.floor(Math.random() * 100000), recordedAt: new Date().toISOString() },
      entry
    );
    const localEntries = readLocal(AUDIT_LOG_KEY, []);
    localEntries.push(completeEntry);
    writeLocal(AUDIT_LOG_KEY, localEntries.slice(-500));
    await sendToServer("/api/audit", "POST", completeEntry);
    return completeEntry;
  }

  async function getAuditEntries() {
    if (await isServerAvailable()) {
      const serverResponse = await sendToServer("/api/audit", "GET");
      if (serverResponse && Array.isArray(serverResponse.entries)) return serverResponse.entries;
    }
    return readLocal(AUDIT_LOG_KEY, []);
  }

  async function clearAuditEntries() {
    writeLocal(AUDIT_LOG_KEY, []);
    await sendToServer("/api/audit/clear", "POST", {});
  }

  async function saveTestResults(resultsObject) {
    const withTime = Object.assign({ savedAt: new Date().toISOString() }, resultsObject);
    writeLocal(TEST_RESULTS_KEY, withTime);
    await sendToServer("/api/results", "POST", withTime);
    return withTime;
  }

  async function getTestResults() {
    if (await isServerAvailable()) {
      const serverResponse = await sendToServer("/api/results", "GET");
      if (serverResponse && serverResponse.results) return serverResponse.results;
    }
    return readLocal(TEST_RESULTS_KEY, null);
  }

  function saveChecklistAnswers(answersByQuestionId) { writeLocal(CHECKLIST_KEY, answersByQuestionId); }
  function loadChecklistAnswers() { return readLocal(CHECKLIST_KEY, {}); }

  window.SG.Store = {
    isServerAvailable, addAuditEntry, getAuditEntries, clearAuditEntries,
    saveTestResults, getTestResults, saveChecklistAnswers, loadChecklistAnswers,
  };
})();
