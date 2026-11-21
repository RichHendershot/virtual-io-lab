/* Run with Node.js: node tests/test-engine.js. No packages needed. */
const assert = require("node:assert/strict");
const { Cell } = require("../engine.js");
let passed = 0;
function test(name, run) { run(); passed++; console.log("PASS", name); }
function advance(cell, milliseconds) { for (let t = 0; t < milliseconds; t += 100) cell.tick(100); }
function until(cell, state, limit = 150) {
  for (let n = 0; n < limit && cell.state !== state && cell.state !== "FAULT"; n++) cell.tick(100);
  assert.equal(cell.state, state);
}
function commandsOff(cell) { return ["clamp", "grip", "pick", "place", "conveyor", "complete"].every(key => !cell.outputs[key]); }

test("healthy cycle requires confirmations and returns to idle", () => {
  const c = new Cell(); c.pulseStart(); advance(c, 12000);
  assert.equal(c.completed, 1); assert.equal(c.state, "IDLE");
  assert.equal(c.outputs.ready, true); assert.equal(c.outputs.complete, false);
  assert.equal(c.inputs.part, false);
  assert.ok(c.history.includes("WAIT_DOWNSTREAM"));
});
test("held-high start cannot retrigger a cycle", () => {
  const c = new Cell(); c.setInput("start", true); advance(c, 18000);
  assert.equal(c.completed, 1); c.loadPart(); advance(c, 1000); assert.equal(c.completed, 1);
  c.setInput("start", false); c.tick(); c.setInput("start", true); advance(c, 10000);
  assert.equal(c.completed, 2);
});
for (const [profile, code] of [["clamp", "TIMEOUT_CLAMP"], ["grip", "TIMEOUT_GRIP"], ["exit", "TIMEOUT_EJECT"], ["downstream", "TIMEOUT_WAIT_DOWNSTREAM"]]) {
  test(profile + " fault latches the correct timeout and clears commands", () => {
    const c = new Cell({ fault: profile }); c.pulseStart(); advance(c, 14000);
    assert.equal(c.state, "FAULT"); assert.equal(c.faultCode, code);
    assert.equal(c.outputs.fault, true); assert.ok(commandsOff(c)); assert.equal(c.completed, 0);
  });
}
test("downstream handshake can recover before its watchdog expires", () => {
  const c = new Cell({ fault: "downstream" }); c.pulseStart(); until(c, "WAIT_DOWNSTREAM");
  advance(c, 800); assert.equal(c.outputs.grip, true); assert.equal(c.outputs.complete, false);
  c.setInput("downstream", true); advance(c, 5000); assert.equal(c.completed, 1);
});
test("permissive loss latches a fault and requires restoration before acknowledgment", () => {
  const c = new Cell(); c.pulseStart(); until(c, "GRIP"); c.setInput("air", false); c.tick();
  assert.equal(c.faultCode, "PERMISSIVE_LOST"); assert.ok(commandsOff(c));
  assert.equal(c.acknowledge(), false); c.setInput("air", true); assert.equal(c.acknowledge(), true);
  advance(c, 1000); assert.equal(c.state, "IDLE"); assert.equal(c.completed, 0);
});
test("start is ignored with absent permissive and needs a new edge afterward", () => {
  const c = new Cell(); c.setInput("enabled", false); c.setInput("start", true); c.tick();
  assert.equal(c.state, "IDLE"); assert.equal(c.outputs.ready, false);
  c.setInput("enabled", true); c.tick(); assert.equal(c.state, "IDLE");
  c.setInput("start", false); c.tick(); c.pulseStart(); c.tick(); assert.equal(c.state, "WAIT_PART");
});
test("manual commands do not fabricate manual feedback", () => {
  const c = new Cell({ auto: false, mode: "manual" }); c.setManual("clamp", true); advance(c, 800);
  assert.equal(c.outputs.clamp, true); assert.equal(c.inputs.clamped, false);
  c.setInput("clampOpen", false); c.setInput("clamped", true); c.tick(); assert.equal(c.state, "IDLE");
});
test("contradictory feedback faults without deleting the contradictory evidence", () => {
  const c = new Cell({ auto: false }); c.setInput("clamped", true); c.tick();
  assert.equal(c.faultCode, "SENSOR_CONFLICT"); assert.equal(c.acknowledge(), false);
  c.setInput("clampOpen", false); assert.equal(c.acknowledge(), true);
});
test("manual output commands clear after a permissive loss", () => {
  const c = new Cell({ mode: "manual" }); c.setManual("conveyor", true); c.setInput("enabled", false); c.tick();
  assert.equal(c.faultCode, "PERMISSIVE_LOST"); assert.ok(commandsOff(c));
});
test("part-absent wait times out instead of clamping an empty nest", () => {
  const c = new Cell(); c.setInput("part", false); c.pulseStart(); advance(c, 5000);
  assert.equal(c.faultCode, "TIMEOUT_WAIT_PART"); assert.ok(commandsOff(c));
});
test("tick rejects unsupported elapsed intervals", () => {
  const c = new Cell(); for (const dt of [0, -1, 101, Infinity, NaN]) assert.throws(() => c.tick(dt));
});
console.log(`${passed} model tests passed.`);
