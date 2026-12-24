import assert from "node:assert/strict";
import test from "node:test";

import { trace } from "../models/search.mjs";

function assertWellFormed(values, target, result) {
  assert.ok(Array.isArray(result));

  if (values.length === 0) {
    assert.deepEqual(result, [
      { lo: 0, hi: -1, mid: null, status: "missing" },
    ]);
    return;
  }

  assert.ok(result.length > 0);
  assert.equal(result[0].lo, 0);
  assert.equal(result[0].hi, values.length - 1);

  for (let index = 0; index < result.length; index += 1) {
    const step = result[index];
    const last = index === result.length - 1;

    assert.deepEqual(Object.keys(step).sort(), ["hi", "lo", "mid", "status"]);
    assert.ok(Number.isInteger(step.lo));
    assert.ok(Number.isInteger(step.hi));

    if (step.status === "missing") {
      assert.equal(last, true);
      assert.equal(step.mid, null);
      assert.ok(step.lo > step.hi);
      continue;
    }

    assert.ok(step.status === "left" || step.status === "right" || step.status === "found");
    assert.ok(Number.isInteger(step.mid));
    assert.ok(step.mid >= step.lo && step.mid <= step.hi);
    assert.equal(step.mid, Math.floor((step.lo + step.hi) / 2));

    if (step.status === "found") {
      assert.equal(last, true);
      assert.equal(values[step.mid], target);
      continue;
    }

    assert.equal(last, false);
    const next = result[index + 1];
    const midpointValue = values[step.mid];

    if (step.status === "left") {
      assert.ok(target < midpointValue);
      assert.equal(next.lo, step.lo);
      assert.equal(next.hi, step.mid - 1);
    } else {
      assert.ok(target > midpointValue);
      assert.equal(next.lo, step.mid + 1);
      assert.equal(next.hi, step.hi);
    }

    assert.ok(next.hi - next.lo + 1 < step.hi - step.lo + 1);
  }
}

test("empty input returns a terminal missing trace", () => {
  assert.deepEqual(trace({ values: [], target: 4 }), [
    { lo: 0, hi: -1, mid: null, status: "missing" },
  ]);
});

test("singleton finds its value and reports misses on either side", () => {
  assert.deepEqual(trace({ values: [7], target: 7 }), [
    { lo: 0, hi: 0, mid: 0, status: "found" },
  ]);
  assert.deepEqual(trace({ values: [7], target: 6 }), [
    { lo: 0, hi: 0, mid: 0, status: "left" },
    { lo: 0, hi: -1, mid: null, status: "missing" },
  ]);
  assert.deepEqual(trace({ values: [7], target: 8 }), [
    { lo: 0, hi: 0, mid: 0, status: "right" },
    { lo: 1, hi: 0, mid: null, status: "missing" },
  ]);
});

test("missing targets exhaust the interval on both sides and between values", () => {
  const values = [1, 4, 9, 16];

  assert.deepEqual(trace({ values, target: 0 }), [
    { lo: 0, hi: 3, mid: 1, status: "left" },
    { lo: 0, hi: 0, mid: 0, status: "left" },
    { lo: 0, hi: -1, mid: null, status: "missing" },
  ]);

  for (const target of [5, 20]) {
    const result = trace({ values, target });
    const terminal = result[result.length - 1];

    assert.equal(terminal.status, "missing");
    assertWellFormed(values, target, result);
  }
});

test("duplicates may match any equal element", () => {
  const values = [1, 3, 3, 3, 3, 8];

  assert.deepEqual(trace({ values, target: 3 }), [
    { lo: 0, hi: 5, mid: 2, status: "found" },
  ]);

  for (const target of [1, 8]) {
    const result = trace({ values, target });
    const terminal = result[result.length - 1];

    assert.equal(terminal.status, "found");
    assert.equal(values[terminal.mid], target);
    assertWellFormed(values, target, result);
  }
});

test("rejects unsorted values without sorting them", () => {
  const values = [1, 3, 2];

  assert.throws(
    () => trace({ values, target: 2 }),
    { name: "RangeError", message: /nondecreasing/ },
  );
  assert.deepEqual(values, [1, 3, 2]);
});

test("rejects non-finite and non-number values and targets", () => {
  const invalidNumbers = [NaN, Infinity, -Infinity];

  for (const invalid of [...invalidNumbers, "1", null, undefined, 1n]) {
    assert.throws(
      () => trace({ values: [1, invalid], target: 1 }),
      { name: "TypeError", message: /values\[1\] must be a finite number/ },
    );
  }

  for (const invalid of [...invalidNumbers, "1", null, undefined, 1n]) {
    assert.throws(
      () => trace({ values: [1], target: invalid }),
      { name: "TypeError", message: /target must be a finite number/ },
    );
  }
});

test("rejects malformed arguments, holes, and inputs above 64 values", () => {
  for (const input of [undefined, null, [], "input", 42]) {
    assert.throws(() => trace(input), { name: "TypeError" });
  }

  assert.throws(
    () => trace({ values: "1,2", target: 1 }),
    { name: "TypeError", message: /values must be an array/ },
  );

  const sparse = new Array(2);
  sparse[0] = 1;
  assert.throws(
    () => trace({ values: sparse, target: 1 }),
    { name: "TypeError", message: /values\[1\] must be a finite number/ },
  );

  const tooMany = Array.from({ length: 65 }, (_, index) => index);
  assert.throws(
    () => trace({ values: tooMany, target: 64 }),
    { name: "RangeError", message: /at most 64/ },
  );

  const maximum = Array.from({ length: 64 }, (_, index) => index);
  const result = trace({ values: maximum, target: 63 });

  assert.equal(result[result.length - 1].status, "found");
  assertWellFormed(maximum, 63, result);
});

test("does not mutate inputs or share result arrays", () => {
  const values = Object.freeze([-4, 0, 0, 9]);
  const input = Object.freeze({ values, target: 9 });
  const first = trace(input);
  const second = trace(input);

  assert.deepEqual(values, [-4, 0, 0, 9]);
  assert.deepEqual(first, second);
  assert.notEqual(first, second);

  first.pop();
  assert.deepEqual(trace(input), second);
  assertWellFormed(values, 9, second);
});

test("every comparison strictly shrinks the inclusive interval", () => {
  const cases = [
    { values: [1, 3, 5, 7, 9, 11, 13, 15], target: 10 },
    { values: [-8, -3, 0, 0, 2, 2, 5, 9, 12], target: 2 },
    { values: Array.from({ length: 64 }, (_, index) => index * 2), target: 63 },
    { values: [0, 1], target: -1 },
  ];

  for (const { values, target } of cases) {
    const result = trace({ values, target });
    assertWellFormed(values, target, result);

    for (let index = 0; index + 1 < result.length; index += 1) {
      const current = result[index];
      const next = result[index + 1];
      assert.ok(next.hi - next.lo + 1 < current.hi - current.lo + 1);
    }
  }
});
