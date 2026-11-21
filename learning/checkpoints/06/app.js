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

let cycleActive = false;
const cycleStatus = document.getElementById("cycle-status");

document.getElementById("start").addEventListener("click", () => {
  cycleActive = true;
  outputOn = true;
  cycleStatus.textContent = "Cycle: Requested. Click Step logic.";
  render();
});

let waitSteps = 0;

// Reset the watchdog when the existing Start button is used.
document.getElementById("start").addEventListener("click", () => {
  waitSteps = 0;
});

document.getElementById("step").addEventListener("click", () => {
  if (!cycleActive) {
    cycleStatus.textContent = "Cycle: Idle. Request a cycle first.";
    return;
  }
  if (closedSensor.checked) {
    cycleActive = false;
    outputOn = false;
    cycleStatus.textContent = "Cycle: Complete. Closed feedback was confirmed.";
  } else {
    waitSteps += 1;
    cycleStatus.textContent = `Cycle: Waiting for feedback (${waitSteps}/3 steps).`;
    if (waitSteps >= 3) {
      cycleActive = false;
      outputOn = false;
      cycleStatus.textContent = "Cycle: FAULT. No confirmation after 3 steps. Command cleared.";
    }
  }
  render();
});
