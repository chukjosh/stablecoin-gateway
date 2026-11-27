/*
 * run_tests.js
 * Runs every scenario in public/js/scenarios.js from the command line (no browser needed).
 * Usage:  node tests/run_tests.js
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const sandbox = { window: {}, console };
sandbox.window.localStorage = { getItem() { return null; }, setItem() {} };
sandbox.window.location = { protocol: "file:" };
vm.createContext(sandbox);
for (const fileName of ["registry.js", "ledger.js", "controls.js", "contract.js", "scenarios.js"]) {
  const code = fs.readFileSync(path.join(__dirname, "..", "public", "js", fileName), "utf8");
  vm.runInContext(code, sandbox, { filename: fileName });
}
const summary = sandbox.window.SG.Scenarios.runAllScenarios();
for (const result of summary.results) {
  console.log((result.passed ? "PASS " : "FAIL ") + result.id + "  " + result.name + "\n       " + result.observed);
}
console.log("\n" + summary.passedCount + " of " + summary.totalCount + " scenarios passed.");
process.exit(summary.passedCount === summary.totalCount ? 0 : 1);
