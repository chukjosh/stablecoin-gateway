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
for (const fileName of ["registry.js", "ledger.js", "controls.js", "contract.js", "scenarios.js", "cbn_rules.js"]) {
  const code = fs.readFileSync(path.join(__dirname, "..", "public", "js", fileName), "utf8");
  vm.runInContext(code, sandbox, { filename: fileName });
}
const summary = sandbox.window.SG.Scenarios.runAllScenarios();
for (const result of summary.results) {
  console.log((result.passed ? "PASS " : "FAIL ") + result.id + "  " + result.name + "\n       " + result.observed);
}
console.log("\n" + summary.passedCount + " of " + summary.totalCount + " scenarios passed.");
const ruleSummary = sandbox.window.SG.CbnRules.runRuleTests();
for (const test of ruleSummary.results.filter((item) => !item.passed)) console.log("FAIL " + test.id + "  " + test.name + " (observed: " + test.observed + ")");
console.log(ruleSummary.passedCount + " of " + ruleSummary.totalCount + " CBN rule tests passed.");
process.exit(summary.passedCount === summary.totalCount && ruleSummary.passedCount === ruleSummary.totalCount ? 0 : 1);
