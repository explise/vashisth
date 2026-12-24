const TAU = 2 * Math.PI;
const MAX_THETA = 4 * Math.PI;
const RAD_TO_DEG = 180 / Math.PI;

function assertFiniteNumber(value, name) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number`);
  }
}

export function derive(options) {
  if (options === null || typeof options !== "object" || Array.isArray(options)) {
    throw new TypeError("derive expects an options object");
  }

  const { thetaRad, displayUnit } = options;

  assertFiniteNumber(thetaRad, "thetaRad");
  if (thetaRad < -MAX_THETA || thetaRad > MAX_THETA) {
    throw new RangeError("thetaRad must be within [-4π, 4π]");
  }
  if (displayUnit !== "deg" && displayUnit !== "rad") {
    throw new TypeError('displayUnit must be "deg" or "rad"');
  }

  const x = Math.cos(thetaRad);
  const y = Math.sin(thetaRad);
  const angle = displayUnit === "rad" ? thetaRad : thetaRad * RAD_TO_DEG;

  return { x, y, angle };
}

export function unwrap(previous, wrapped) {
  assertFiniteNumber(previous, "previous");
  assertFiniteNumber(wrapped, "wrapped");

  const delta = wrapped - previous;
  if (!Number.isFinite(delta)) {
    return previous;
  }

  const turns = Math.round(delta / TAU);
  return previous + (delta - turns * TAU);
}
