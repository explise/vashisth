import { test } from "node:test";
import assert from "node:assert/strict";

import { derive } from "../models/flight.mjs";

const closeTo = (actual, expected, tolerance = 1e-9) => {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} to be within ${tolerance} of ${expected}`,
  );
};

test("derive rejects malformed input objects", () => {
  const invalidObjects = [undefined, null, 0, "launch", true, [], () => {}];

  for (const input of invalidObjects) {
    assert.throws(() => derive(input), TypeError);
  }
  assert.throws(() => derive({}), TypeError);
});

test("derive rejects missing, non-numeric, and non-finite fields", () => {
  const valid = { speed: 20, angleDeg: 45, g: 9.81, time: 1 };
  const invalidFields = [
    { speed: undefined },
    { speed: "20" },
    { speed: NaN },
    { speed: Infinity },
    { angleDeg: null },
    { angleDeg: "45" },
    { angleDeg: -Infinity },
    { g: undefined },
    { g: Number.NaN },
    { time: "1" },
    { time: Infinity },
  ];

  for (const patch of invalidFields) {
    assert.throws(() => derive({ ...valid, ...patch }), TypeError);
  }
});

test("derive rejects out-of-range values", () => {
  const valid = { speed: 20, angleDeg: 45, g: 9.81, time: 1 };
  const outOfRange = [
    { speed: 0.999 },
    { speed: 60.001 },
    { angleDeg: 0 },
    { angleDeg: 90 },
    { g: 0.5 },
    { g: 25.5 },
    { time: -0.001 },
  ];

  for (const patch of outOfRange) {
    assert.throws(() => derive({ ...valid, ...patch }), RangeError);
  }
});

test("derive accepts inclusive boundary values", () => {
  const inputs = [
    { speed: 1, angleDeg: 1, g: 1, time: 0 },
    { speed: 60, angleDeg: 89, g: 25, time: 0 },
  ];

  for (const input of inputs) {
    const state = derive(input);
    assert.ok(Object.values(state).every(Number.isFinite));
  }
});

test("derive returns the launch state at time zero", () => {
  const input = Object.freeze({ speed: 20, angleDeg: 45, g: 10, time: 0 });
  const state = derive(input);
  const component = 20 / Math.sqrt(2);

  assert.deepEqual(Object.keys(state).sort(), [
    "apexTime",
    "ay",
    "duration",
    "range",
    "vx",
    "vy",
    "x",
    "y",
  ]);
  assert.equal(state.x, 0);
  assert.equal(state.y, 0);
  closeTo(state.vx, component);
  closeTo(state.vy, component);
  assert.equal(state.ay, -10);
  closeTo(state.apexTime, component / 10);
  closeTo(state.duration, (2 * component) / 10);
  closeTo(state.range, 40);
  assert.deepEqual(input, { speed: 20, angleDeg: 45, g: 10, time: 0 });
});

test("derive returns apex values at the apex time", () => {
  const base = { speed: 20, angleDeg: 30, g: 10 };
  const launch = derive({ ...base, time: 0 });
  const apex = derive({ ...base, time: launch.apexTime });
  const verticalSpeed = 20 * Math.sin(Math.PI / 6);

  assert.equal(apex.vy, 0);
  closeTo(apex.vx, launch.vx);
  closeTo(apex.x, launch.vx * launch.apexTime);
  closeTo(apex.y, (verticalSpeed * verticalSpeed) / (2 * base.g));
  closeTo(apex.apexTime, launch.apexTime);
  assert.equal(apex.ay, -10);
});

test("derive clamps time at landing and after landing", () => {
  const base = { speed: 20, angleDeg: 30, g: 10 };
  const launch = derive({ ...base, time: 0 });
  const verticalSpeed = 20 * Math.sin(Math.PI / 6);
  const landed = derive({ ...base, time: launch.duration });
  const after = derive({ ...base, time: launch.duration + 5 });

  assert.deepEqual(after, landed);
  assert.equal(landed.y, 0);
  closeTo(landed.x, launch.range);
  closeTo(landed.vx, launch.vx);
  closeTo(landed.vy, -verticalSpeed);
  assert.equal(landed.ay, -10);
});

test("derive gives complementary angles the same range", () => {
  const common = { speed: 30, g: 9.81, time: 0 };
  const thirty = derive({ ...common, angleDeg: 30 });
  const sixty = derive({ ...common, angleDeg: 60 });

  closeTo(thirty.range, sixty.range, 1e-10);
  assert.ok(sixty.duration > thirty.duration);
  assert.ok(sixty.apexTime > thirty.apexTime);
  assert.ok(sixty.vx < thirty.vx);
});

test("derive matches projectile equations mid-flight", () => {
  const input = { speed: 25, angleDeg: 40, g: 9.81, time: 0.8 };
  const radians = (input.angleDeg * Math.PI) / 180;
  const vx = input.speed * Math.cos(radians);
  const vy0 = input.speed * Math.sin(radians);
  const state = derive(input);

  closeTo(state.x, vx * input.time);
  closeTo(state.y, vy0 * input.time - 0.5 * input.g * input.time ** 2);
  closeTo(state.vx, vx);
  closeTo(state.vy, vy0 - input.g * input.time);
  assert.equal(state.ay, -input.g);
  closeTo(state.duration, (2 * vy0) / input.g);
  closeTo(state.apexTime, vy0 / input.g);
  closeTo(state.range, vx * state.duration);
});
