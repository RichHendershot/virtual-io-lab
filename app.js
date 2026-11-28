/* UI adapter: reads controls, advances the model, and renders its state. */
"use strict";
const { Cell, INPUTS, OUTPUTS, STEPS, FAULTS,normalizeScenario } = window.IOLab;
const $ = id => document.getElementById(id);
const cell = new Cell();
const {TraceRecorder,SIGNALS,validateLibrary,mergeScenarios}=window.IOLabTools;
const timing=new TraceRecorder();let timingCursor=null,activeScenario=null,customScenarios=[],deletedScenario=null;
let timingSelection=new Set(['output:clamp','input:clamped','output:grip','input:gripped','output:conveyor','input:exit']);
let running = false;
let accumulator = 0;
let lastFrame = performance.now();
let traceVersion = "";
let toastTimer;
let activeExercise = null;
let manualUnconfirmedSeen = false;
const storageKey = "virtual-io-lab-v1";
let completed = new Set();

function readPreference(key, fallback) {
  try { return JSON.parse(localStorage.getItem(storageKey + key)) ?? fallback; }
  catch { return fallback; }
}
function savePreference(key, value) {
  try { localStorage.setItem(storageKey + key, JSON.stringify(value)); return true; }
  catch { return false; }
}
function escapeHTML(value) {
  const element = document.createElement("span");
  element.textContent = String(value);
  return element.innerHTML.replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
function notify(text) {
  clearTimeout(toastTimer);
  $("toast").textContent = text;
  $("toast").hidden = false;
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, 4500);
}
function timeLabel(ms) {
  const minutes = Math.floor(ms / 60000).toString().padStart(2, "0");
  const seconds = (ms / 1000 % 60).toFixed(1).padStart(4, "0");
  return `${minutes}:${seconds}`;
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme === "light" ? "light" : "dark";
  AppAppearance.syncButton($("theme"), theme !== "light");
  $("theme").setAttribute("aria-label", theme === "light" ? "Switch to dark theme" : "Switch to light theme");
}
applyTheme(readPreference(":theme", "dark"));
$("theme").addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(theme);
  savePreference(":theme", theme);
});

function switchView(view) {
  for (const name of ["cell", "learn", "map", "timing"]) {
    $(name + "-view").hidden = view !== name;
    $("tab-" + name).classList.toggle("selected", view === name);
    if (view === name) $("tab-" + name).setAttribute("aria-current", "page");
    else $("tab-" + name).removeAttribute("aria-current");
  }
  if (view !== "cell" && view !== "timing" && running) { running = false; notify("Simulation paused while you explore another view."); render(); }if(view==='timing')renderTiming();
}
for (const view of ["cell", "learn", "map", "timing"]) $("tab-" + view).addEventListener("click", () => switchView(view));

function buildSignals() {
  $("command-monitor").innerHTML = OUTPUTS.map(signal => `
    <li id="monitor-${signal.key}" class="command-chip" title="${escapeHTML(signal.detail)}">
      <span>${signal.address}</span><b>0</b><small>${signal.name}</small>
    </li>
  `).join("");
  for (const [id, signals] of [["inputs", INPUTS], ["outputs", OUTPUTS]]) {
    $(id).innerHTML = signals.map(signal => `
      <div class="signal-row" title="${escapeHTML(signal.detail)}">
        <span class="signal-address">${signal.address}</span>
        <span class="signal-name">${signal.name}<small>${id === "inputs" ? signal.kind === "sensor" ? "Sensor feedback" : signal.kind === "command" ? "Rising-edge request" : "Field condition" : "Command output"}</small></span>
        <button type="button" id="${id}-${signal.key}" class="bit ${id === "outputs" ? "output" : ""}" ${id === "inputs" ? 'role="switch" aria-checked="false"' : 'aria-pressed="false"'}>0</button>
      </div>
    `).join("");
  }
  for (const signal of INPUTS) {
    $("inputs-" + signal.key).addEventListener("click", () => {
      if (signal.key === "start") cell.pulseUntil = 0;
      cell.setInput(signal.key, !cell.inputs[signal.key]);
      render();
      if (!running) notify("Input changed. Step +100 ms or Run to let the logic evaluate it.");
    });
  }
  for (const signal of OUTPUTS) {
    $("outputs-" + signal.key).addEventListener("click", () => {
      if (!cell.setManual(signal.key, !cell.outputs[signal.key])) notify("Restore the permissives and acknowledge any fault before commanding an output.");
      render();
    });
  }
}
function renderSignals() {
  for (const signal of INPUTS) {
    const button = $("inputs-" + signal.key);
    const on = cell.inputs[signal.key];
    const locked = signal.kind === "sensor" && cell.auto;
    button.textContent = on ? "1" : "0";
    button.classList.toggle("on", on);
    button.setAttribute("aria-checked", String(on));
    button.setAttribute("aria-label", `${signal.address} ${signal.name}: ${on ? "ON" : "OFF"}${locked ? ", automatic feedback" : ""}`);
    button.disabled = locked;
    button.title = locked ? "Turn off Automatic sensor feedback to change this sensor yourself." : signal.detail;
  }
  for (const signal of OUTPUTS) {
    const button = $("outputs-" + signal.key);
    const on = cell.outputs[signal.key];
    const editable = cell.mode === "manual" && ["clamp", "grip", "pick", "place", "conveyor"].includes(signal.key);
    button.textContent = on ? "1" : "0";
    button.classList.toggle("on", on);
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-label", `${signal.address} ${signal.name}: ${on ? "ON" : "OFF"}`);
    button.disabled = !editable;
    button.title = editable ? "Click to command this virtual output." : signal.detail;
    const monitor = $("monitor-" + signal.key);
    monitor.classList.toggle("active", on);
    monitor.querySelector("b").textContent = on ? "1" : "0";
    monitor.setAttribute("aria-label", `${signal.address} ${signal.name}: ${on ? "ON" : "OFF"}`);
  }
}
function renderScene() {
  const s = cell.state;
  const visualState = s === "FAULT" ? cell.failedState : s;
  const picking = ["PICK", "GRIP", "UNCLAMP"].includes(visualState) || cell.outputs.pick;
  const placing = ["PLACE", "WAIT_DOWNSTREAM", "RELEASE", "EJECT", "COMPLETE"].includes(visualState) || cell.outputs.place;
  const pose = picking ? [[354, 200], [290, 105], [220, 118], [158, 149]]
    : placing ? [[354, 200], [410, 105], [510, 112], [560, 146]]
    : [[354, 200], [301, 120], [401, 74], [448, 114]];
  const armPath = pose.map(([x, y], index) => `${index ? "L" : "M"}${x} ${y}`).join("");
  for (const path of $("robot-arm").querySelectorAll(".arm-shadow, .arm-stroke")) path.setAttribute("d", armPath);
  $("robot-arm").querySelectorAll(".joint").forEach((joint, index) => {
    joint.setAttribute("cx", pose[index][0]);
    joint.setAttribute("cy", pose[index][1]);
  });
  $("robot-arm").querySelector(".gripper").style.transform = `translate(${pose[3][0] - 448}px, ${pose[3][1] - 114}px)`;
  $("held-part").style.transform = `translate(${pose[3][0] - 448}px, ${pose[3][1] - 114}px)`;
  $("clamp-jaws").classList.toggle("active", cell.inputs.clamped);
  $("clamp-jaws").style.transform = cell.inputs.clamped ? "translate(0, 5px)" : "translate(0, 0)";
  $("nest-part").style.display = cell.inputs.part ? "" : "none";
  $("held-part").style.display = cell.inputs.gripped ? "" : "none";
  $("belt-part").style.display = ["RELEASE", "EJECT", "COMPLETE"].includes(s) || cell.inputs.exit ? "" : "none";
  const travel = s === "EJECT" ? Math.min(cell.age / 900, 1) : cell.inputs.exit ? 1 : 0;
  $("belt-part").setAttribute("x", String(533 + travel * 141));
  $("nest-sensor").classList.toggle("active", cell.inputs.part);
  $("exit-sensor").classList.toggle("active", cell.inputs.exit);
  $("scene").classList.toggle("conveying", cell.outputs.conveyor && running);
  $("cycles").textContent = cell.completed;
  $("scene-caption").textContent = s === "FAULT" ? `Stopped at ${cell.failedState.toLowerCase().replaceAll("_", " ")}. Read the fault and expected condition below.` : cell.mode === "manual" ? "Manual bench: command an output and compare its feedback." : STEPS.find(step => step.id === s).why;
}
function renderTrace() {
  const filter = $("event-filter").value;
  const signature = `${cell.events[0]?.time}:${cell.events.length}:${cell.events[0]?.signal}:${cell.events[0]?.detail}:${filter}`;
  if (signature === traceVersion) return;
  traceVersion = signature;
  const events = cell.events.filter(event => !filter || event.type === filter);
  const scroll = $("events").scrollTop;
  $("events").innerHTML = events.length ? events.map(event => `
    <div class="trace-row" data-type="${event.type}">
      <time>${timeLabel(event.time)}</time>
      <span class="event-type">${event.type}</span>
      <span>${escapeHTML(event.signal)}<small>${escapeHTML(event.detail)}</small></span>
    </div>
  `).join("") : '<p class="panel-note">No events of this type yet.</p>';
  $("events").scrollTop = scroll;
}
function render() {
  $("clock").textContent = timeLabel(cell.time);
  $("run").textContent = running ? "Ⅱ Pause simulation" : "▶ Run simulation";
  $("step").disabled = running;
  $("run-label").textContent = running ? "Running · watch the sequence and I/O" : "Paused · signals can still be changed";
  $("start-cycle").disabled = cell.mode !== "sequence" || cell.state !== "IDLE";
  $("load-part").disabled = cell.mode !== "sequence" || cell.state !== "IDLE";
  $("state-badge").textContent = cell.mode === "manual" && cell.state !== "FAULT" ? "MANUAL I/O" : cell.state.replaceAll("_", " ");
  $("state-badge").classList.toggle("fault", cell.state === "FAULT");
  $("ack").hidden = cell.state !== "FAULT";
  $("fault-banner").hidden = cell.state !== "FAULT";
  $("fault-banner").textContent = `${cell.faultCode} · ${cell.fault} Acknowledge to return to Idle; the selected scenario stays active.`;
  const step = STEPS.find(s => s.id === (cell.state === "FAULT" ? cell.failedState : cell.state)) || STEPS[0];
  $("reason").textContent = cell.mode === "manual" && cell.state !== "FAULT" ? "You control command outputs on the bench. Feedback is separate: leave Automatic sensor feedback off to prove that an output can be ON without confirmation." : cell.state === "FAULT" ? cell.fault : step.why;
  $("condition").textContent = cell.mode === "manual" && cell.state !== "FAULT" ? "Output command ≠ sensor confirmation. DI 07 AND DI 08 permit commands." : step.wait;
  const displayedAge = cell.state === "FAULT" ? cell.failedAge : cell.age;
  $("step-time").textContent = `${displayedAge} ms${step.timeout ? " / " + step.timeout + " ms" : ""}`;
  $("timer-fill").style.width = step.timeout ? `${Math.min(100, displayedAge / step.timeout * 100)}%` : "0%";
  $("sequence").innerHTML = cell.mode === "manual" ? "" : STEPS.map(s => `<li class="${s.id === cell.state ? "active" : cell.history.includes(s.id) ? "done" : ""}" ${s.id === cell.state ? 'aria-current="step"' : ""}>${s.title}</li>`).join("");
  $("profile-note").textContent = cell.scenario?cell.scenario.name+' · '+cell.scenario.description:FAULTS[cell.profile].description;
  $("output-note").textContent = cell.mode === "manual" ? "Click command outputs DO 01–05 to operate the bench. Status outputs remain read-only." : "The sequence drives these commands. Compare each command with its separate feedback input.";
  renderSignals(); renderScene(); renderTrace();timing.capture(cell);renderTiming();
}
function advance() {
  cell.tick(100);
  if (cell.mode === "manual" && cell.outputs.clamp && !cell.inputs.clamped && !cell.auto) manualUnconfirmedSeen = true;
  if (cell.state === "FAULT") { running = false; accumulator = 0; }
  render();
}
$("run").addEventListener("click", () => {
  if (cell.state === "FAULT") { notify("Read the fault, restore the condition, then acknowledge it first."); return; }
  running = !running; accumulator = 0; lastFrame = performance.now(); render();
});
$("step").addEventListener("click", advance);
$("start-cycle").addEventListener("click", () => {
  cell.pulseStart(); render();
  if (!running) notify("Start pulse queued. Run or Step +100 ms to evaluate the rising edge.");
});
$("load-part").addEventListener("click", () => { if (cell.loadPart()) notify("New part loaded. Pulse cycle start for another cycle."); render(); });
$("ack").addEventListener("click", () => {
  notify(cell.acknowledge() ? "Acknowledged. The same scenario remains selected; repair it or choose Healthy cell." : "Reset blocked: restore permissives and resolve contradictory sensors."); render();
});
function resetCell() {
  running = false; accumulator = 0; manualUnconfirmedSeen = false;
  cell.reset(activeScenario?{scenario:{...activeScenario,auto:$("auto-sensors").checked,mode:$("mode").value}}:{ fault: $("fault-profile").value, auto: $("auto-sensors").checked, mode: $("mode").value });timing.reset();timingCursor=null;
  traceVersion = ""; render();
}
$("reset").addEventListener("click", () => { resetCell(); notify("Virtual cell reset. Exercise completion marks are preserved."); });
$("fault-profile").addEventListener("change", () => { activeScenario=null;resetCell(); notify("Scenario loaded. Run and pulse cycle start to investigate."); });
$("mode").addEventListener("change", () => { activeScenario=null;resetCell(); notify(cell.mode === "manual" ? "Manual bench ready. Click DO 01–05, then Run or Step to observe feedback." : "Automatic sequence ready."); });
$("auto-sensors").addEventListener("change", () => { cell.setAuto($("auto-sensors").checked); render(); });
$("event-filter").addEventListener("change", renderTrace);
function frame(now) {
  if (running) {
    accumulator += Math.min(now - lastFrame, 250) * Number($("speed").value);
    while (accumulator >= 100 && running) { accumulator -= 100; advance(); }
  }
  lastFrame = now;
  requestAnimationFrame(frame);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden && running) { running = false; accumulator = 0; render(); notify("Paused because this tab was hidden. Run to resume."); }
});

const exercises = [
  { id: "healthy", title: "Follow one complete cycle", topic: "INPUTS → LOGIC → OUTPUTS", profile: "none", auto: true, mode: "sequence",
    description: "Watch a healthy cell turn a start request into a confirmed part delivery.",
    steps: ["Load this exercise, click Run simulation, then Pulse cycle start.", "Watch the orange output bits and green input bits. Pause at any point to read the expected condition.", "When the cell returns to Ready, open Guided exercises and check your result."],
    check: () => cell.completed > 0,
    pass: "Correct: the cycle completed only after clamp, gripper, downstream and exit conditions were satisfied. A request initiates the process; feedback proves each stage.",
    fail: "No completed cycle yet. Resume the simulator and send a start pulse. A start pulse while paused does not advance the model until you Run or Step.",
    explanation: "DO 06 is a 600 ms completion pulse. It is not the same as Ready for start, which becomes high again in Idle." },
  { id: "clamp", title: "Find the missing confirmation", topic: "COMMAND ≠ FEEDBACK", profile: "clamp", auto: true, mode: "sequence",
    description: "The clamp command turns on, but the closed sensor never follows.",
    steps: ["Load the exercise. Run the simulation and pulse Cycle start.", "Compare DO 01 Close clamp with DI 03 Clamp closed.", "Let the 3-second clamp watchdog expire, then check your result."],
    check: () => cell.faultCode === "TIMEOUT_CLAMP",
    pass: "Correct: DO 01 requested closure, but DI 03 never confirmed it. The clamp stage timed out after 3 simulated seconds and command outputs cleared. The command being ON was not evidence of closure.",
    fail: "The clamp timeout has not occurred. Use the loaded Clamp never closes scenario, run a cycle, and wait until the clamp watchdog reaches 3000 ms.",
    explanation: "A real investigation would distinguish the command path, actuator motion, sensor state and signal mapping. This fictional scenario models missing feedback only." },
  { id: "permissive", title: "Interrupt a running cycle", topic: "PERMISSIVES & LATCHED FAULTS", profile: "none", auto: true, mode: "sequence",
    description: "Observe what happens when a required condition disappears during the cycle.",
    steps: ["Run a healthy cycle. While it is active, pause the simulation.", "Turn DI 08 Air pressure OK OFF. Step once; command outputs should clear and Fault active should turn on.", "Check your result before acknowledging. Then restore DI 08 and acknowledge the fault."],
    check: () => cell.faultCode === "PERMISSIVE_LOST" && !["clamp", "grip", "pick", "place", "conveyor"].some(k => cell.outputs[k]),
    pass: "Correct: the model latched a permissive-loss fault and cleared its command outputs. Restoring the input alone does not restart the sequence; acknowledgment returns it to Idle.",
    fail: "The required fault is not present. Drop DI 08 during an active cycle, not while Idle, and let one simulation step run. Check before acknowledging the fault.",
    explanation: "These are ordinary virtual permissives. This exercise does not model safety-rated control, pneumatic behavior on loss of energy, or a real robot stop." },
  { id: "handshake", title: "Recover a waiting handshake", topic: "STATION-TO-STATION LOGIC", profile: "downstream", auto: true, mode: "sequence",
    description: "The robot has the part, but the receiving station has not granted permission.",
    steps: ["Run the loaded Downstream not ready scenario and pulse Cycle start.", "When Handshake becomes active, pause before its 4-second timeout. Confirm DO 02 stays ON and DI 06 is OFF.", "Turn DI 06 Downstream ready ON, then resume. Let the cycle complete and check your result."],
    check: () => cell.completed > 0 && cell.history.includes("WAIT_DOWNSTREAM"),
    pass: "Correct: the part remained gripped until the downstream-ready input was true. Restoring the handshake before timeout let the sequence release, convey and complete.",
    fail: "No recovered cycle recorded yet. Restore DI 06 during the Handshake wait, before 4000 ms expires. If it already faulted, load this exercise again and pause earlier.",
    explanation: "The same output can remain active across several states. DO 02 stays on through Grip, Unclamp, Transfer and Handshake." },
  { id: "manual", title: "Prove a command is not motion", topic: "MANUAL I/O BENCH", profile: "none", auto: false, mode: "manual",
    description: "Drive the command and confirmation independently instead of letting automatic sensors respond.",
    steps: ["Load the manual bench. Automatic sensor feedback is OFF. Turn DO 01 Close clamp ON, then Step once.", "Notice DI 03 is still OFF. An output command does not generate feedback in manual mode.", "Turn DI 09 Clamp open OFF first; then turn DI 03 Clamp closed ON. Step once, and check your result."],
    check: () => manualUnconfirmedSeen && cell.mode === "manual" && !cell.auto && cell.outputs.clamp && cell.inputs.clamped && !cell.inputs.clampOpen && cell.state !== "FAULT",
    pass: "Correct: you observed the unconfirmed command, then provided a consistent sensor pair yourself. Command and feedback are separate pieces of information.",
    fail: "First turn DO 01 ON and Step while DI 03 is OFF. Then set DI 09 OFF before setting DI 03 ON, and Step again. Both open and closed being ON creates a sensor-conflict fault.",
    explanation: "When manual feedback is enabled, you own the sensor states. Use a consistent pair: open OR closed, not both. Neither being true can represent an actuator between limits." }
];
const storedCompleted = readPreference(":exercises", []);
if (Array.isArray(storedCompleted)) completed = new Set(storedCompleted.filter(id => exercises.some(ex => ex.id === id)));
function renderExercises() {
  $("lab-count").textContent = `${completed.size}/5`;
  $("exercises").innerHTML = exercises.map((ex, index) => `
    <article class="panel exercise ${completed.has(ex.id) ? "complete" : ""}">
      <span class="exercise-status">${completed.has(ex.id) ? "✓ COMPLETED" : "EXPERIMENT " + String(index + 1).padStart(2, "0")} · ${ex.topic}</span>
      <h3>${ex.title}</h3><p>${ex.description}</p>
      <ol>${ex.steps.map(step => `<li>${step}</li>`).join("")}</ol>
      <div class="exercise-controls"><button class="primary" type="button" data-load="${ex.id}">Load exercise</button><button type="button" data-check="${ex.id}">Check result</button></div>
      <p id="result-${ex.id}" class="result" role="status" hidden></p>
      <details><summary>What this teaches</summary><p>${ex.explanation}</p></details>
    </article>
  `).join("");
}
$("exercises").addEventListener("click", event => {
  const load = event.target.closest("button[data-load]");
  const check = event.target.closest("button[data-check]");
  if (load) {
    const ex = exercises.find(item => item.id === load.dataset.load);
    activeExercise = ex.id;activeScenario=null;
    $("mode").value = ex.mode;
    $("fault-profile").value = ex.profile;
    $("auto-sensors").checked = ex.auto;
    resetCell(); switchView("cell");
    window.scrollTo({ top: 0, behavior: "instant" });
    notify(`Loaded: ${ex.title}. ${ex.mode === "manual" ? "Use the output switches, then Step." : "Run the simulation and pulse Cycle start."}`);
  }
  if (check) {
    const ex = exercises.find(item => item.id === check.dataset.check);
    const success = activeExercise === ex.id && ex.check();
    if (success) {
      completed.add(ex.id);
      const saved = savePreference(":exercises", [...completed]);
      renderExercises();
      if (!saved) notify("Completed for this visit. Browser storage is unavailable, so this mark may not persist.");
    }
    const result = $("result-" + ex.id);
    result.hidden = false;
    result.textContent = success ? ex.pass : activeExercise !== ex.id ? "Load this exercise first. Its result check uses the cell you set up for this experiment." : ex.fail;
  }
});
let previousCompleted = null;
$("reset-exercises").addEventListener("click", () => {
  previousCompleted = new Set(completed);
  completed = new Set();
  savePreference(":exercises", []);
  $("undo-exercises").hidden = false;
  renderExercises();
  notify("Exercise marks reset. Undo is available until reload or another marks reset.");
});
$("undo-exercises").addEventListener("click", () => {
  if (!previousCompleted) return;
  completed = new Set(previousCompleted);
  previousCompleted = null;
  savePreference(":exercises", [...completed]);
  $("undo-exercises").hidden = true;
  renderExercises();
  notify("Previous exercise marks restored.");
});

function renderReference() {
  const query = $("reference-search").value.toLowerCase().trim();
  const all = [...INPUTS.map(s => ({ ...s, direction: "Input" })), ...OUTPUTS.map(s => ({ ...s, direction: "Output" }))];
  const visible = all.filter(s => `${s.address} ${s.name} ${s.detail} ${s.direction}`.toLowerCase().includes(query));
  $("reference-table").innerHTML = visible.length ? `<table class="reference-table"><thead><tr><th>ADDRESS</th><th>SIGNAL</th><th>WHAT IT MEANS</th></tr></thead><tbody>${visible.map(s => `<tr><td>${s.address}<br><small>${s.direction}</small></td><td>${s.name}</td><td>${s.detail}</td></tr>`).join("")}</tbody></table>` : '<p class="subtle">No matching signals. Try a name such as clamp or an address such as DI 03.</p>';
}
$("reference-search").addEventListener("input", renderReference);
function csvCell(value) {
  let text = String(value);
  if (/^[\s]*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
$("export-events").addEventListener("click", () => {
  const filter = $("event-filter").value;
  const rows = [["simulated_ms", "type", "signal", "detail"], ...cell.events.filter(e => !filter || e.type === filter).map(e => [e.time, e.type, e.signal, e.detail])];
  const blob = new Blob(["\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = "virtual-io-event-trace.csv"; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify(`Exported ${rows.length - 1} visible events. Times are simulated milliseconds.`);
});
$("help").addEventListener("click", () => $("welcome").showModal());
$("welcome").addEventListener("close", () => savePreference(":welcome", true));
initializeLabTools();buildSignals(); renderExercises(); renderReference(); render();
requestAnimationFrame(frame);
if (!readPreference(":welcome", false)) $("welcome").showModal();

function initializeLabTools(){
 $("timing-signals").innerHTML=SIGNALS.map(s=>'<label><input type="checkbox" data-timing="'+s.direction+':'+s.key+'" '+(timingSelection.has(s.direction+':'+s.key)?'checked':'')+'> '+s.address+' '+escapeHTML(s.name)+'</label>').join('');
 $("timing-signals").onchange=event=>{const id=event.target.dataset.timing;if(!id)return;if(event.target.checked)timingSelection.add(id);else timingSelection.delete(id);renderTiming();};
 for(const [id,source]of [['timing-run','run'],['timing-step','step'],['timing-start','start-cycle']])$(id).onclick=()=>$(source).click();
 $("timing-window").onchange=()=>renderTiming();$("timing-cursor").oninput=event=>{timingCursor=Number(event.target.value);renderTiming();};$("timing-follow").onclick=()=>{timingCursor=null;renderTiming();};
 $("scenario-inputs").innerHTML=INPUTS.filter(s=>s.key!=='start').map(s=>'<label class="scenario-check"><input type="checkbox" data-scenario-input="'+s.key+'" '+(cell.inputs[s.key]?'checked':'')+'> '+s.address+' '+escapeHTML(s.name)+'</label>').join('');
 try{customScenarios=validateLibrary({app:'Virtual I/O scenarios',version:1,scenarios:readPreference(':scenarios',[])});}catch{customScenarios=[];$("scenario-status").textContent='Saved scenarios were invalid; import a valid library to recover them.';}renderScenarioList();
 $("scenario-form").onsubmit=event=>{event.preventDefault();try{if(customScenarios.length>=50)throw Error('The library already contains 50 scenarios. Export and remove unused ones first.');const scenario=readScenarioForm();customScenarios=[...customScenarios,scenario];if(!savePreference(':scenarios',customScenarios))throw Error('Stored for this visit only. Export the library to keep this scenario.');renderScenarioList(scenario.id);$("scenario-status").textContent='Scenario saved locally. Select Load selected to apply it.';}catch(e){$("scenario-status").textContent=e.message;renderScenarioList();}};
 $("capture-scenario").onclick=()=>{fillScenarioForm({name:'',description:'',profile:cell.profile,mode:cell.mode,auto:cell.auto,delays:cell.delays,blocked:cell.blockedFeedback,inputs:cell.inputs});$("scenario-status").textContent='Current settings copied into the form. This does not capture outputs, sequence position or elapsed time.';};
 $("saved-scenario").onchange=()=>{const found=customScenarios.find(s=>s.id===$("saved-scenario").value);if(found)fillScenarioForm(found);};
 $("load-scenario").onclick=()=>{const scenario=customScenarios.find(s=>s.id===$("saved-scenario").value);if(!scenario){notify('Choose a saved scenario first.');return;}activeScenario=normalizeScenario(scenario);activeExercise=null;$("fault-profile").value=scenario.profile;$("mode").value=scenario.mode;$("auto-sensors").checked=scenario.auto;resetCell();switchView('cell');notify('Loaded custom scenario: '+scenario.name);};
 $("delete-scenario").onclick=()=>{const found=customScenarios.find(s=>s.id===$("saved-scenario").value);if(!found)return;deletedScenario=found;customScenarios=customScenarios.filter(s=>s.id!==found.id);savePreference(':scenarios',customScenarios);$("undo-scenario").hidden=false;renderScenarioList();$("scenario-status").textContent='Saved scenario removed. Undo is available until reload or another deletion; the current cell is unchanged.';};
 $("undo-scenario").onclick=()=>{if(!deletedScenario)return;if(customScenarios.length>=50){notify('Library is full. Export or remove a scenario before undoing.');return;}customScenarios.push(deletedScenario);savePreference(':scenarios',customScenarios);renderScenarioList(deletedScenario.id);deletedScenario=null;$("undo-scenario").hidden=true;};
 $("export-scenarios").onclick=()=>downloadLab('virtual-io-scenarios.json',JSON.stringify({app:'Virtual I/O scenarios',version:1,exportedAt:new Date().toISOString(),scenarios:customScenarios},null,2),'application/json');
 $("import-scenarios").onchange=async event=>{try{const file=event.target.files[0];if(!file)return;if(file.size>1048576)throw Error('Scenario file exceeds 1 MB.');const result=mergeScenarios(customScenarios,validateLibrary(JSON.parse(await file.text())));customScenarios=result.scenarios;const stored=savePreference(':scenarios',customScenarios);renderScenarioList();$("scenario-status").textContent=result.added+' imported · '+result.skipped+' duplicate IDs kept unchanged.'+(stored?'':' Export to preserve them; browser storage is unavailable.');}catch(e){$("scenario-status").textContent=e.message;}event.target.value='';};
 $("export-timing").onclick=()=>{const rows=[['simulated_ms','sequence_state',...SIGNALS.map(s=>s.address+' '+s.name)],...timing.samples.map(s=>[s.time,s.state,...s.bits])];downloadLab('virtual-io-timing.csv','\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');notify('Timing snapshots exported. All signal lanes are included.');};
}
function renderScenarioList(selected=''){$("saved-scenario").innerHTML='<option value="">Choose a saved scenario ('+customScenarios.length+'/50)</option>'+customScenarios.map(s=>'<option value="'+escapeHTML(s.id)+'">'+escapeHTML(s.name)+'</option>').join('');$("saved-scenario").value=selected;}
function fillScenarioForm(s){$("scenario-name").value=s.name||'';$("scenario-description").value=s.description||'';$("scenario-profile").value=s.profile||'none';$("scenario-mode").value=s.mode||'sequence';$("scenario-auto").checked=s.auto!==false;for(const k of ['clamp','grip','exit']){$('delay-'+k).value=s.delays[k];$('block-'+k).checked=!!s.blocked[k];}document.querySelectorAll('[data-scenario-input]').forEach(input=>input.checked=!!s.inputs[input.dataset.scenarioInput]);}
function readScenarioForm(){const inputs={};document.querySelectorAll('[data-scenario-input]').forEach(input=>inputs[input.dataset.scenarioInput]=input.checked);return normalizeScenario({id:window.crypto?.randomUUID?.()||'scenario-'+Date.now()+'-'+Math.random().toString(36).slice(2),name:$("scenario-name").value,description:$("scenario-description").value,profile:$("scenario-profile").value,mode:$("scenario-mode").value,auto:$("scenario-auto").checked,inputs,delays:Object.fromEntries(['clamp','grip','exit'].map(k=>[k,Number($('delay-'+k).value)])),blocked:Object.fromEntries(['clamp','grip','exit'].map(k=>[k,$('block-'+k).checked]))});}
function downloadLab(name,text,type){const url=URL.createObjectURL(new Blob([text],{type})),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function renderTiming(){if(!$("timing-view")||$("timing-view").hidden)return;$("timing-run").textContent=running?'Pause simulation':'Run simulation';$("timing-step").disabled=running;$("timing-start").disabled=cell.mode!=='sequence'||cell.state!=='IDLE';const seconds=Number($("timing-window").value),range=timing.window(cell.time,seconds),lanes=SIGNALS.map((s,i)=>({...s,index:i})).filter(s=>timingSelection.has(s.direction+':'+s.key)),left=205,width=850,span=Math.max(1000,range.end-range.start),row=52,height=80+lanes.length*row,cursor=timingCursor===null?cell.time:Math.max(range.start,Math.min(range.end,timingCursor)),x=t=>left+(t-range.start)/span*width,inspect=timing.at(cursor);$("timing-cursor").min=String(range.start);$("timing-cursor").max=String(Math.max(range.start+100,range.end));$("timing-cursor").value=String(cursor);$("timing-summary").textContent=(range.start/1000).toFixed(1)+'–'+(range.end/1000).toFixed(1)+' simulated seconds · '+lanes.length+' lanes · '+timing.samples.length+' snapshots · '+(activeScenario?.name||FAULTS[cell.profile].name);
 let svg='<svg viewBox="0 0 1080 '+height+'" role="img" aria-label="Digital signal timing diagram"><title>Commands and feedback by simulated time</title>';
 for(let n=0;n<=5;n++){const t=range.start+span*n/5,xx=x(t);svg+='<line class="timing-grid" x1="'+xx+'" x2="'+xx+'" y1="35" y2="'+(height-20)+'"/><text class="timing-axis" x="'+xx+'" y="22" text-anchor="middle">'+(t/1000).toFixed(1)+' s</text>';}
 lanes.forEach((s,i)=>{const y=50+i*row,high=y+5,low=y+29,samples=range.samples;let path='';if(samples.length){let previous=samples[0].bits[s.index];path='M '+x(samples[0].time)+' '+(previous?high:low);for(const sample of samples.slice(1)){path+=' H '+x(sample.time)+' V '+(sample.bits[s.index]?high:low);previous=sample.bits[s.index];}path+=' H '+x(range.end);}svg+='<text class="timing-label" x="8" y="'+(y+12)+'">'+s.address+' '+escapeHTML(s.name)+'</text><text class="timing-axis" x="185" y="'+(y+28)+'">'+(inspect?.bits[s.index]??0)+'</text><line class="timing-baseline" x1="'+left+'" x2="1055" y1="'+low+'" y2="'+low+'"/><path class="timing-wave '+s.direction+'" d="'+path+'"/>';});svg+='<line class="timing-inspect-line" x1="'+x(cursor)+'" x2="'+x(cursor)+'" y1="30" y2="'+(height-20)+'"/></svg>';$("timing-chart").innerHTML=lanes.length?svg:'<p>Select at least one signal lane.</p>';$("timing-inspection").textContent='At '+(cursor/1000).toFixed(1)+' s · '+(inspect?.state||'IDLE').replaceAll('_',' ')+' · '+(timingCursor===null?'Following latest':'Inspection held');}
