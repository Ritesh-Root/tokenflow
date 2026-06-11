/**
 * Phase 1 sync proof: two independent clients (reception + display).
 * Reception emits intents; we assert the display client receives full snapshots
 * reflecting every change — with no polling or client-side queue math.
 */
import { io } from "socket.io-client";

const URL = process.env.URL || "http://localhost:3100";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const newId = () => "test_" + Math.random().toString(36).slice(2);

const reception = io(URL, { transports: ["websocket"] });
const display = io(URL, { transports: ["websocket"] });

let lastDisplay = null;
display.on("queue:state", (s) => {
  lastDisplay = s;
});
let tokenCalledHeard = null;
display.on("queue:token_called", (e) => {
  tokenCalledHeard = e.tokenNumber;
});

function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("PASS:", msg);
}

await new Promise((res) => {
  let n = 0;
  const done = () => ++n === 2 && res();
  reception.on("connect", done);
  display.on("connect", done);
});

await wait(200);
assert(lastDisplay !== null, "display received an initial snapshot on connect");

// Add three patients via reception intents.
reception.emit("reception:add_patient", { actionId: newId(), name: "Alice" });
reception.emit("reception:add_patient", { actionId: newId(), name: "Bob" });
reception.emit("reception:add_patient", { actionId: newId(), name: "Carol" });
await wait(300);
assert(lastDisplay.queue.length === 3, "display sees 3 waiting after adds (live sync)");

// Idempotency: replay the SAME actionId twice; must not double-add.
const dupId = newId();
reception.emit("reception:add_patient", { actionId: dupId, name: "Dup" });
reception.emit("reception:add_patient", { actionId: dupId, name: "Dup" });
await wait(300);
assert(lastDisplay.queue.length === 4, "duplicate actionId added exactly one patient");

// Call next.
reception.emit("reception:call_next", { actionId: newId() });
await wait(300);
assert(lastDisplay.nowServing?.name === "Alice", "nowServing is Alice after call_next");
assert(lastDisplay.queue.length === 3, "queue shrank to 3 after call");
assert(tokenCalledHeard === 1, "display heard queue:token_called for token 1");

// Complete current.
reception.emit("reception:complete_current", { actionId: newId() });
await wait(300);
assert(lastDisplay.nowServing === null, "nowServing cleared after complete");

// Call next then skip (no-show).
reception.emit("reception:call_next", { actionId: newId() });
await wait(200);
assert(lastDisplay.nowServing?.name === "Bob", "Bob is now serving");
reception.emit("reception:skip_current", { actionId: newId() });
await wait(300);
assert(lastDisplay.nowServing === null, "nowServing cleared after skip");

// Undo the skip (within 10s).
reception.emit("reception:undo_last", { actionId: newId() });
await wait(300);
assert(lastDisplay.nowServing?.name === "Bob", "undo restored Bob to serving");

// Set avg time and confirm ETA reflects it.
reception.emit("reception:set_avg_time", { actionId: newId(), minutes: 5 });
await wait(300);
assert(lastDisplay.avgConsultMinutes === 5, "avgConsultMinutes updated to 5");
assert(
  lastDisplay.perPatientEta[0]?.etaMinutes === 5,
  "first waiting ETA = 1 * 5 = 5 min"
);

console.log("\nALL PHASE 1 SYNC CHECKS PASSED ✅");
reception.close();
display.close();
process.exit(0);
