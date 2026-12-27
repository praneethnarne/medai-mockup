import assert from "node:assert/strict";
import { test } from "node:test";
import { oneAtATime } from "../src/lib/engine/queue.js";

test("jobs never overlap, keep their order, and a failed one doesn't stop the rest", async () => {
  const alone = oneAtATime();
  const log = [];
  const job = (name, ms, fail) => () => new Promise((done, stop) => {
    log.push(`${name} starts`);
    setTimeout(() => { log.push(`${name} ends`); if (fail) stop(new Error(name)); else done(name); }, ms);
  });
  const got = await Promise.allSettled([alone(job("a", 20)), alone(job("b", 1, true)), alone(job("c", 1))]);
  assert.deepEqual(log, ["a starts", "a ends", "b starts", "b ends", "c starts", "c ends"]);
  assert.deepEqual(got.map((r) => r.value ?? r.reason.message), ["a", "b", "c"]);
  assert.equal(got[1].status, "rejected");
});
