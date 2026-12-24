import test from "node:test";
import assert from "node:assert/strict";

import { derive, unwrap } from "../models/circle.mjs";

const toRad = (degrees) => (degrees * Math.PI) / 180;

function closeTo(actual, expected, tolerance = 1e-12) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} to be within ${tolerance} of ${expected}`,
  );
}

test("derive converts 150 degrees and keeps the requested unit", () => {
  const thetaRad = toRad(150);
  const degrees = derive({ thetaRad, displayUnit: "deg" });

  closeTo(degrees.x, -Math.sqrt(3) / 2);
  closeTo(degrees.y, 0.5);
  closeTo(degrees.angle, 150);

  const radians = derive({ thetaRad, displayUnit: "rad" });
  closeTo(radians.x, -Math.sqrt(3) / 2);
  closeTo(radians.y, 0.5);
  closeTo(radians.angle, thetaRad);
});

test("derive preserves continuous angles across the turn boundary", () => {
  const before = derive({ thetaRad: toRad(359), displayUnit: "deg" });
  const after = derive({ thetaRad: toRad(1), displayUnit: "deg" });

  closeTo(before.angle, 359);
  closeTo(after.angle, 1);
});

test("derive supports negative and multi-turn angles", () => {
  const negative = derive({ thetaRad: toRad(-270), displayUnit: "deg" });
  closeTo(negative.x, 0);
  closeTo(negative.y, 1);
  closeTo(negative.angle, -270);

  const multiTurn = derive({ thetaRad: toRad(450), displayUnit: "deg" });
  closeTo(multiTurn.x, 0);
  closeTo(multiTurn.y, 1);
  closeTo(multiTurn.angle, 450);

  const lowerLimit = derive({ thetaRad: -4 * Math.PI, displayUnit: "deg" });
  closeTo(lowerLimit.x, 1);
  closeTo(lowerLimit.y, 0);
  closeTo(lowerLimit.angle, -720);
});

test("derive returns unit vectors over its domain", () => {
  const samples = [
    -4 * Math.PI,
    toRad(-450),
    toRad(-150),
    -1,
    0,
    toRad(30),
    toRad(150),
    toRad(359),
    Math.PI,
    toRad(450),
    4 * Math.PI,
  ];

  for (const thetaRad of samples) {
    for (const displayUnit of ["deg", "rad"]) {
      const { x, y } = derive({ thetaRad, displayUnit });
      closeTo(x * x + y * y, 1);
    }
  }
});

test("derive does not mutate its input", () => {
  const input = Object.freeze({ thetaRad: toRad(150), displayUnit: "deg" });
  const result = derive(input);

  assert.notStrictEqual(result, input);
  assert.deepEqual(input, { thetaRad: toRad(150), displayUnit: "deg" });
});

test("derive rejects malformed input", () => {
  const invalid = [
    undefined,
    null,
    [],
    {},
    { thetaRad: NaN, displayUnit: "rad" },
    { thetaRad: Infinity, displayUnit: "rad" },
    { thetaRad: -Infinity, displayUnit: "rad" },
    { thetaRad: "0", displayUnit: "rad" },
    { thetaRad: 0 },
    { thetaRad: 0, displayUnit: "degrees" },
    { thetaRad: 0, displayUnit: "grad" },
  ];

  for (const input of invalid) {
    assert.throws(() => derive(input), TypeError);
  }
  assert.throws(
    () => derive({ thetaRad: 4 * Math.PI + 1e-6, displayUnit: "rad" }),
    RangeError,
  );
  assert.throws(
    () => derive({ thetaRad: -4 * Math.PI - 1e-6, displayUnit: "deg" }),
    RangeError,
  );
});

test("unwrap carries 359 degrees to 1 degree across zero", () => {
  const result = unwrap(toRad(359), toRad(1));
  closeTo(result, toRad(361));

  const reverse = unwrap(toRad(1), toRad(359));
  closeTo(reverse, toRad(-1));
});

test("unwrap handles negative and multi-turn angles", () => {
  closeTo(unwrap(toRad(-359), toRad(1)), toRad(-359));
  closeTo(unwrap(toRad(1), toRad(-359)), toRad(1));
  closeTo(unwrap(toRad(725), toRad(5)), toRad(725));
  closeTo(unwrap(toRad(-725), toRad(5)), toRad(-715));
  closeTo(unwrap(toRad(-5), toRad(-725)), toRad(-5));

  const manyTurns = 3600 * 50 + 7;
  closeTo(unwrap(toRad(manyTurns), toRad(7)), toRad(manyTurns), 1e-9);
});

test("unwrap accepts either side of a half-turn tie", () => {
  const result = unwrap(0, Math.PI);
  closeTo(Math.abs(result), Math.PI);
});

test("unwrap rejects non-finite and non-number arguments", () => {
  assert.throws(() => unwrap(NaN, 0), TypeError);
  assert.throws(() => unwrap(0, Infinity), TypeError);
  assert.throws(() => unwrap(-Infinity, 0), TypeError);
  assert.throws(() => unwrap("0", 0), TypeError);
  assert.throws(() => unwrap(0, undefined), TypeError);
  assert.throws(() => unwrap(), TypeError);
});
