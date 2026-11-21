const command = document.getElementById("command");
const explanation = document.getElementById("explanation");
let outputOn = false;

command.addEventListener("click", () => {
  outputOn = !outputOn;
  command.textContent = outputOn ? "DO 01: ON" : "DO 01: OFF";
  command.setAttribute("aria-pressed", String(outputOn));
  explanation.textContent = outputOn
    ? "Command ON. The feedback is still OFF: a request is not confirmation."
    : "Command OFF. No closure is requested.";
});
