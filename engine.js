/* Deterministic training model. No browser, network or hardware dependencies. */
(function (root) {
  "use strict";
  const INPUTS = [
    { key: "start", address: "DI 01", name: "Cycle start", detail: "A rising edge requests one cycle. The button pulses this signal for 300 simulated milliseconds.", kind: "command" },
    { key: "part", address: "DI 02", name: "Part at nest", detail: "A part must be present before the clamp can close.", kind: "external" },
    { key: "clamped", address: "DI 03", name: "Clamp closed", detail: "Feedback confirming the clamp reached its closed position.", kind: "sensor" },
    { key: "gripped", address: "DI 04", name: "Gripper closed", detail: "Feedback confirming the gripper reached its closed position.", kind: "sensor" },
    { key: "exit", address: "DI 05", name: "Part at exit", detail: "Confirms that the conveyor delivered the part to its exit sensor.", kind: "sensor" },
    { key: "downstream", address: "DI 06", name: "Downstream ready", detail: "The receiving station must be ready before the part is released.", kind: "external" },
    { key: "enabled", address: "DI 07", name: "Cell enabled", detail: "An ordinary simulated cycle permissive. This is not a safety-rated signal.", kind: "external" },
    { key: "air", address: "DI 08", name: "Air pressure OK", detail: "Loss of this simulated permissive stops the sequence and clears command outputs.", kind: "external" },
    { key: "clampOpen", address: "DI 09", name: "Clamp open", detail: "Closed and open feedback must not be true together.", kind: "sensor" },
    { key: "gripperOpen", address: "DI 10", name: "Gripper open", detail: "Open feedback is required after releasing the part.", kind: "sensor" }
  ];
  const OUTPUTS = [
    { key: "clamp", address: "DO 01", name: "Close clamp", detail: "Energizes the virtual clamp. De-energizing requests it to open." },
    { key: "grip", address: "DO 02", name: "Close gripper", detail: "Requests gripper closure; feedback is a separate input." },
    { key: "pick", address: "DO 03", name: "Move to pick", detail: "Virtual 800 ms motion request. This is not a robot motion instruction." },
    { key: "place", address: "DO 04", name: "Move to place", detail: "Virtual 800 ms motion request to the conveyor." },
    { key: "conveyor", address: "DO 05", name: "Run conveyor", detail: "Runs during Eject, until the exit sensor confirms delivery." },
    { key: "complete", address: "DO 06", name: "Cycle complete", detail: "Pulses for 600 simulated milliseconds after exit confirmation." },
    { key: "fault", address: "DO 07", name: "Fault active", detail: "Indicates a latched fault. Restore the condition, then acknowledge it." },
    { key: "ready", address: "DO 08", name: "Ready for start", detail: "High only in Idle with both cycle permissives present." }
  ];
  const STEPS = [
    { id: "IDLE", title: "Ready", why: "Waiting for a new rising edge on Cycle start.", wait: "DI 01 must change from 0 to 1." },
    { id: "WAIT_PART", title: "Find part", why: "The cycle request is latched. A part must be at the nest before clamping.", wait: "DI 02 · Part at nest = 1", timeout: 4000 },
    { id: "CLAMP", title: "Clamp", why: "DO 01 requests closure. An output command alone does not prove movement.", wait: "DI 03 = 1 AND DI 09 = 0", timeout: 3000 },
    { id: "PICK", title: "Approach", why: "The clamp is confirmed. The robot makes an 800 ms virtual approach.", wait: "Virtual motion timer ≥ 800 ms" },
    { id: "GRIP", title: "Grip", why: "DO 02 requests closure. Confirm the gripper before opening the clamp.", wait: "DI 04 = 1 AND DI 10 = 0", timeout: 3000 },
    { id: "UNCLAMP", title: "Unclamp", why: "The gripper holds the part. DO 01 turns off to release the nest.", wait: "DI 09 = 1 AND DI 03 = 0", timeout: 3000 },
    { id: "PLACE", title: "Transfer", why: "The robot transfers the held part to the conveyor in 800 virtual milliseconds.", wait: "Virtual motion timer ≥ 800 ms" },
    { id: "WAIT_DOWNSTREAM", title: "Handshake", why: "Keep the part gripped until the receiving station gives permission.", wait: "DI 06 · Downstream ready = 1", timeout: 4000 },
    { id: "RELEASE", title: "Release", why: "DO 02 turns off. Confirm the gripper is open before running the conveyor.", wait: "DI 10 = 1 AND DI 04 = 0", timeout: 3000 },
    { id: "EJECT", title: "Convey", why: "DO 05 runs the conveyor. The exit sensor must see the delivered part.", wait: "DI 05 · Part at exit = 1", timeout: 4000 },
    { id: "COMPLETE", title: "Complete", why: "DO 06 acknowledges successful delivery for 600 simulated milliseconds.", wait: "600 ms pulse, then return to Idle" }
  ];
  const FAULTS = {
    none: { name: "Healthy cell", description: "All virtual actuators return feedback normally." },
    clamp: { name: "Clamp never closes", description: "DO 01 turns on, but DI 03 stays off. Check the command/feedback distinction." },
    grip: { name: "Gripper never closes", description: "DO 02 turns on, but the closed feedback never arrives." },
    downstream: { name: "Downstream not ready", description: "DI 06 stays off. The sequence waits while holding the part." },
    exit: { name: "Exit sensor missing", description: "The conveyor runs, but DI 05 never confirms the part." }
  };
  const DEFAULT_DELAYS={clamp:400,grip:350,exit:900};
  function normalizeScenario(value){
    if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Invalid scenario.');
    const name=String(value.name||'').trim();if(!name||name.length>100)throw new Error('Scenario name must contain 1–100 characters.');
    const description=String(value.description||'');if(description.length>600)throw new Error('Scenario description exceeds 600 characters.');
    if(!FAULTS[value.profile||'none'])throw new Error('Unknown base fault scenario.');if(value.mode!==undefined&&!['sequence','manual'].includes(value.mode))throw new Error('Invalid scenario mode.');if(value.auto!==undefined&&typeof value.auto!=='boolean')throw new Error('Automatic feedback must be true or false.');
    const delays={...DEFAULT_DELAYS};for(const key of Object.keys(delays)){const n=value.delays?.[key]??delays[key];if(!Number.isInteger(n)||n<100||n>10000||n%50)throw new Error('Feedback delays must be 100–10,000 ms in 50 ms increments.');delays[key]=n;}
    const blocked={clamp:false,grip:false,exit:false};for(const key of Object.keys(blocked)){if(value.blocked?.[key]!==undefined){if(typeof value.blocked[key]!=='boolean')throw new Error('Blocked feedback values must be booleans.');blocked[key]=value.blocked[key];}}
    const inputs={};for(const signal of INPUTS.filter(s=>s.key!=='start'))if(value.inputs?.[signal.key]!==undefined){if(typeof value.inputs[signal.key]!=='boolean')throw new Error('Initial inputs must be booleans.');inputs[signal.key]=value.inputs[signal.key];}
    return {id:String(value.id||'').slice(0,80),name,description,profile:value.profile||'none',mode:value.mode||'sequence',auto:value.auto??true,delays,blocked,inputs};
  }
  class Cell {
    constructor(options = {}) { this.reset(options); }
    reset({ fault = "none", auto = true, mode = "sequence",scenario=null } = {}) {
      const custom=scenario?normalizeScenario(scenario):null;if(custom){fault=custom.profile;auto=custom.auto;mode=custom.mode;}this.scenario=custom;this.delays=custom?.delays||{...DEFAULT_DELAYS};this.blockedFeedback=custom?.blocked||{clamp:false,grip:false,exit:false};
      this.time = 0; this.age = 0; this.state = "IDLE"; this.completed = 0;
      this.fault = ""; this.faultCode = ""; this.failedState = ""; this.failedAge = 0;
      this.profile = FAULTS[fault] ? fault : "none"; this.auto = auto; this.mode = mode;
      this.inputs = { start: false, part: true, clamped: false, gripped: false, exit: false, downstream: fault !== "downstream", enabled: true, air: true, clampOpen: true, gripperOpen: true };
      if(custom)Object.assign(this.inputs,custom.inputs);
      this.outputs = Object.fromEntries(OUTPUTS.map(s => [s.key, false]));
      this.lastStart = false; this.pulseUntil = 0; this.holds = {}; this.manual = {};
      this.events = []; this.history = []; this.edgeCount = 0; this.activeCycle = false;
      this.log("SESSION", "Cell reset", `${this.scenario?.name||FAULTS[this.profile].name} · ${this.auto ? "automatic feedback" : "manual feedback"}`);
      this.syncOutputs(); return this;
    }
    log(type, signal, detail) {
      this.events.unshift({ time: this.time, type, signal, detail });
      this.events.length = Math.min(this.events.length, 250);
    }
    setInput(key, value) {
      if (!(key in this.inputs)) throw new Error("Unknown input");
      value = Boolean(value);
      if (this.inputs[key] === value) return;
      this.inputs[key] = value;
      const signal = INPUTS.find(s => s.key === key);
      this.log("INPUT", `${signal.address} · ${signal.name}`, value ? "0 → 1" : "1 → 0");
    }
    pulseStart() { this.setInput("start", true); this.pulseUntil = this.time + 300; }
    setAuto(value) { this.auto = Boolean(value); this.log("MODE", "Sensor feedback", this.auto ? "Automatic" : "Manual"); }
    loadPart() {
      if (this.state !== "IDLE" || this.mode !== "sequence") return false;
      this.setInput("part", true); this.setInput("exit", false);
      this.log("PART", "Fresh part loaded", "Part at nest = 1; exit sensor cleared."); return true;
    }
    transition(state) {
      this.history.push(this.state); this.history = this.history.slice(-30);
      this.state = state; this.age = 0;
      this.log("STEP", state, STEPS.find(s => s.id === state)?.why || "Sequence stopped.");
      if (state === "WAIT_PART") this.activeCycle = true;
      if (state === "COMPLETE") { this.completed++; this.activeCycle = false; }
    }
    trip(code, detail) {
      if (this.state === "FAULT") return;
      this.failedState = this.state; this.failedAge = this.age; this.faultCode = code; this.fault = detail;
      this.state = "FAULT"; this.age = 0; this.activeCycle = false; this.manual = {};
      this.log("FAULT", code, detail); this.syncOutputs();
    }
    acknowledge() {
      if (this.state !== "FAULT") return false;
      if (!this.inputs.enabled || !this.inputs.air || this.conflict()) {
        this.log("RESET", "Acknowledgment blocked", "Restore both permissives and resolve contradictory sensors first."); return false;
      }
      this.fault = ""; this.faultCode = ""; this.failedState = ""; this.failedAge = 0;
      this.lastStart = this.inputs.start; this.transition("IDLE"); this.syncOutputs();
      this.log("RESET", "Fault acknowledged", "Returned to Idle. Load a part, then send a fresh start edge."); return true;
    }
    conflict() { return (this.inputs.clamped && this.inputs.clampOpen) || (this.inputs.gripped && this.inputs.gripperOpen); }
    setManual(key, value) {
      if (this.mode !== "manual" || !["clamp", "grip", "pick", "place", "conveyor"].includes(key)) return false;
      if (this.state === "FAULT" || !this.inputs.enabled || !this.inputs.air) return false;
      this.manual[key] = Boolean(value);
      if (key === "pick" && value) this.manual.place = false;
      if (key === "place" && value) this.manual.pick = false;
      this.log("MANUAL", key, value ? "Command ON" : "Command OFF"); this.syncOutputs(); return true;
    }
    syncOutputs() {
      const s = this.state;
      const next = Object.fromEntries(OUTPUTS.map(o => [o.key, false]));
      if (s === "FAULT") next.fault = true;
      else if (this.inputs.enabled && this.inputs.air) {
        if (this.mode === "manual") Object.assign(next, this.manual);
        else {
          next.clamp = ["CLAMP", "PICK", "GRIP"].includes(s);
          next.grip = ["GRIP", "UNCLAMP", "PLACE", "WAIT_DOWNSTREAM"].includes(s);
          next.pick = s === "PICK"; next.place = s === "PLACE";
          next.conveyor = s === "EJECT"; next.complete = s === "COMPLETE";
          next.ready = s === "IDLE";
        }
      }
      for (const signal of OUTPUTS) {
        if (this.outputs[signal.key] !== next[signal.key]) {
          this.log("OUTPUT", `${signal.address} · ${signal.name}`, next[signal.key] ? "0 → 1" : "1 → 0");
          this.holds[signal.key] = 0;
        }
      }
      this.outputs = next;
    }
    feedback(dt) {
      for (const key of ["clamp", "grip", "conveyor"]) this.holds[key] = (this.holds[key] || 0) + dt;
      if (!this.auto || this.state === "FAULT") return;
      if (this.holds.clamp >= this.delays.clamp) {
        const closed = this.outputs.clamp && this.profile !== "clamp" && !this.blockedFeedback.clamp;
        this.setInput("clamped", closed); this.setInput("clampOpen", !closed);
      }
      if (this.holds.grip >= this.delays.grip) {
        const closed = this.outputs.grip && this.profile !== "grip" && !this.blockedFeedback.grip;
        this.setInput("gripped", closed); this.setInput("gripperOpen", !closed);
        if (closed && this.activeCycle) this.setInput("part", false);
      }
      if (this.outputs.conveyor && this.holds.conveyor >= this.delays.exit && this.profile !== "exit" && !this.blockedFeedback.exit) this.setInput("exit", true);
    }
    tick(dt = 100) {
      if (!Number.isFinite(dt) || dt <= 0 || dt > 100) throw new Error("Tick must be > 0 and ≤ 100 ms");
      this.time += dt; this.age += dt;
      if (this.pulseUntil && this.time >= this.pulseUntil) { this.setInput("start", false); this.pulseUntil = 0; }
      const rising = this.inputs.start && !this.lastStart; this.lastStart = this.inputs.start;
      if (rising) this.edgeCount++;
      this.feedback(dt);
      if (this.conflict()) this.trip("SENSOR_CONFLICT", "An actuator reports open and closed together. Correct its input pair before acknowledging.");
      if (this.state !== "FAULT" && this.state !== "IDLE" && (!this.inputs.enabled || !this.inputs.air)) this.trip("PERMISSIVE_LOST", "Cell enabled or Air pressure OK went low during the cycle. Command outputs cleared.");
      if (this.mode === "manual" && (!this.inputs.enabled || !this.inputs.air) && Object.values(this.manual).some(Boolean)) this.trip("PERMISSIVE_LOST", "A manual command lost its permissive. All command outputs cleared.");
      if (this.mode === "sequence" && this.state !== "FAULT") {
        const i = this.inputs;
        switch (this.state) {
          case "IDLE": if (rising) { if (i.enabled && i.air) this.transition("WAIT_PART"); else this.log("BLOCKED", "Start ignored", "Cell enabled AND Air pressure OK are required."); } break;
          case "WAIT_PART": if (i.part) this.transition("CLAMP"); break;
          case "CLAMP": if (i.clamped && !i.clampOpen) this.transition("PICK"); break;
          case "PICK": if (this.age >= 800) this.transition("GRIP"); break;
          case "GRIP": if (i.gripped && !i.gripperOpen) this.transition("UNCLAMP"); break;
          case "UNCLAMP": if (i.clampOpen && !i.clamped) this.transition("PLACE"); break;
          case "PLACE": if (this.age >= 800) this.transition("WAIT_DOWNSTREAM"); break;
          case "WAIT_DOWNSTREAM": if (i.downstream) this.transition("RELEASE"); break;
          case "RELEASE": if (i.gripperOpen && !i.gripped) this.transition("EJECT"); break;
          case "EJECT": if (i.exit) this.transition("COMPLETE"); break;
          case "COMPLETE": if (this.age >= 600) this.transition("IDLE"); break;
        }
        const step = STEPS.find(s => s.id === this.state);
        if (step?.timeout && this.age >= step.timeout) this.trip("TIMEOUT_" + this.state, `${step.title} timed out after ${step.timeout / 1000}s. Expected: ${step.wait}.`);
      }
      this.syncOutputs(); return this;
    }
  }
  const api = { Cell, INPUTS, OUTPUTS, STEPS, FAULTS,normalizeScenario,DEFAULT_DELAYS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.IOLab = api;
})(typeof window !== "undefined" ? window : globalThis);
