/* page_checklist.js: behaviour of checklist.html */
(function () {
  "use strict";
  const UI = window.SG.UI;
  let answers = window.SG.Store.loadChecklistAnswers();

  function drawQuestions() {
    document.getElementById("questions").innerHTML = window.SG.CHECKLIST_LAYERS.map((layer) =>
      "<h3>Layer " + layer.number + ": " + layer.name + "</h3>" +
      window.SG.CHECKLIST_QUESTIONS.filter((question) => question.layer === layer.number).map((question) =>
        '<div class="question"><div>' + UI.escapeHtml(question.question) + "</div><small>Evidence: " + UI.escapeHtml(question.evidence) + "</small>" +
        '<div class="radio-row">' + ["yes", "partly", "no"].map((choice) =>
          '<label><input type="radio" name="' + question.id + '" value="' + choice + '"' + (answers[question.id] === choice ? " checked" : "") + "> " + choice.charAt(0).toUpperCase() + choice.slice(1) + "</label>"
        ).join("") + "</div></div>"
      ).join("")
    ).join("");
    document.querySelectorAll('#questions input[type="radio"]').forEach((radio) => {
      radio.addEventListener("change", () => {
        answers[radio.name] = radio.value;
        window.SG.Store.saveChecklistAnswers(answers);
        drawScore();
      });
    });
  }

  function drawScore() {
    const score = window.SG.scoreChecklist(answers);
    document.getElementById("overall").innerHTML =
      '<div class="metric"><div class="value">' + score.overallPercent + '%</div><div class="label">Overall readiness: ' + UI.escapeHtml(score.rating) + "</div></div>";
    document.getElementById("layer-scores").innerHTML = score.layerResults.map((layer) =>
      "<p style='margin:.6rem 0 .2rem'><b>Layer " + layer.layerNumber + ": " + layer.layerName + "</b> (" + layer.answeredCount + " of " + layer.questionCount + " answered): " + layer.percent + "%</p>" +
      '<div class="bar"><div style="width:' + layer.percent + '%"></div></div>'
    ).join("");
  }

  document.getElementById("save-score").addEventListener("click", async () => {
    const score = window.SG.scoreChecklist(answers);
    await window.SG.Store.addAuditEntry({
      source: "Checklist",
      summary: "Overall readiness " + score.overallPercent + "%",
      status: score.rating,
      detail: score.layerResults.map((layer) => "Layer " + layer.layerNumber + " " + layer.percent + "%").join(", "),
    });
    document.getElementById("save-message").textContent = "Saved to the audit log. Open the Results page to see it.";
  });
  document.getElementById("print").addEventListener("click", () => window.print());
  document.getElementById("clear").addEventListener("click", () => {
    if (!confirm("Clear all checklist answers?")) return;
    answers = {};
    window.SG.Store.saveChecklistAnswers(answers);
    drawQuestions();
    drawScore();
  });

  UI.buildPage("checklist");
  drawQuestions();
  drawScore();
})();
