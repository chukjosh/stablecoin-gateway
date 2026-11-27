/*
 * checklistData.js
 * The bank readiness checklist from Appendix B of the research report.
 * Each question belongs to one of the five framework layers.
 */
(function () {
  "use strict";
  window.SG = window.SG || {};

  window.SG.CHECKLIST_LAYERS = [
    { number: 1, name: "Asset" },
    { number: 2, name: "Ledger" },
    { number: 3, name: "Bank integration" },
    { number: 4, name: "Security and compliance" },
    { number: 5, name: "Governance" },
  ];

  window.SG.CHECKLIST_QUESTIONS = [
    { id: "q01", layer: 1, question: "Is the issuer licensed in each country where it operates?", evidence: "Licence reference and regulator register" },
    { id: "q02", layer: 1, question: "Are reserves held one for one and attested regularly?", evidence: "Latest reserve attestation" },
    { id: "q03", layer: 1, question: "Are redemption rights and timing clear and tested?", evidence: "Redemption terms and test results" },
    { id: "q04", layer: 1, question: "Is the token on the approved list of the regulator and the bank?", evidence: "Approval record" },
    { id: "q05", layer: 2, question: "Is the chain on the bank's approved list?", evidence: "Board or committee approval" },
    { id: "q06", layer: 2, question: "Is finality defined, and does it meet the bank's threshold?", evidence: "Technical documentation" },
    { id: "q07", layer: 2, question: "Is exposure to one chain or validator group limited?", evidence: "Exposure report" },
    { id: "q08", layer: 2, question: "Is there a fallback if the chain is unavailable?", evidence: "Contingency plan" },
    { id: "q09", layer: 3, question: "Are on-ramp and off-ramp processes documented and tested?", evidence: "Process maps and test log" },
    { id: "q10", layer: 3, question: "Are keys generated and stored with multi-party approval?", evidence: "Custody procedure" },
    { id: "q11", layer: 3, question: "Do token movements post to the general ledger every day of the week?", evidence: "Reconciliation report" },
    { id: "q12", layer: 3, question: "Is there a weekend and holiday liquidity plan?", evidence: "Treasury policy" },
    { id: "q13", layer: 4, question: "Are mint, transfer and approval limits set and monitored?", evidence: "Limit register" },
    { id: "q14", layer: 4, question: "Have contract code and cloud services been audited independently?", evidence: "Audit reports" },
    { id: "q15", layer: 4, question: "Are wallets screened against sanctions and risk lists?", evidence: "Screening records" },
    { id: "q16", layer: 4, question: "Can the bank act on freeze requests and pause redemption?", evidence: "Procedure and drill record" },
    { id: "q17", layer: 4, question: "Is there an incident response plan that includes issuers and partners?", evidence: "Response plan" },
    { id: "q18", layer: 5, question: "Is there a board-approved policy for stablecoin activity?", evidence: "Approved policy" },
    { id: "q19", layer: 5, question: "Are partners and vendors assessed before and after onboarding?", evidence: "Due diligence files" },
    { id: "q20", layer: 5, question: "Are regulatory changes tracked in each country?", evidence: "Change log" },
    { id: "q21", layer: 5, question: "Is there an exit plan if an issuer or partner fails?", evidence: "Exit plan" },
  ];

  /* Scores a set of answers: yes = 1, partly = 0.5, no = 0. Unanswered questions count as 0. */
  window.SG.scoreChecklist = function (answersByQuestionId) {
    const pointsByAnswer = { yes: 1, partly: 0.5, no: 0 };
    const layerResults = window.SG.CHECKLIST_LAYERS.map((layer) => {
      const questions = window.SG.CHECKLIST_QUESTIONS.filter((question) => question.layer === layer.number);
      const points = questions.reduce((sum, question) => sum + (pointsByAnswer[answersByQuestionId[question.id]] || 0), 0);
      const answeredCount = questions.filter((question) => answersByQuestionId[question.id]).length;
      return { layerNumber: layer.number, layerName: layer.name, percent: Math.round((points / questions.length) * 100), answeredCount, questionCount: questions.length };
    });
    const totalPoints = window.SG.CHECKLIST_QUESTIONS.reduce((sum, question) => sum + (pointsByAnswer[answersByQuestionId[question.id]] || 0), 0);
    const overallPercent = Math.round((totalPoints / window.SG.CHECKLIST_QUESTIONS.length) * 100);
    let rating = "Not ready: close the gaps before any pilot";
    if (overallPercent >= 80) rating = "Ready to pilot one corridor";
    else if (overallPercent >= 50) rating = "Partly ready: fix the weakest layers first";
    return { layerResults, overallPercent, rating };
  };
})();
