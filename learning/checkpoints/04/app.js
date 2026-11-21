const command = document.getElementById("command");
const explanation = document.getElementById("explanation");
let outputOn = false;

const closedSensor = document.getElementById("closed-sensor");
const feedback = document.getElementById("feedback");

function render() {
  const confirmed = closedSensor.checked;
  command.textContent = outputOn ? "DO 01: ON" : "DO 01: OFF";
  command.setAttribute("aria-pressed", String(outputOn));
  feedback.textContent = confirmed ? "DI 03 closed feedback: ON" : "DI 03 closed feedback: OFF";
  explanation.textContent = outputOn && confirmed
    ? "Command and closed feedback are both ON."
    : outputOn
      ? "Command ON, feedback OFF. Waiting for confirmation."
      : confirmed
        ? "Command OFF, but closed feedback is ON. Investigate the mismatch."
        : "Command and feedback are both OFF.";
}

command.addEventListener("click", () => {
  outputOn = !outputOn;
  render();
});

closedSensor.addEventListener("change", render);
render();
