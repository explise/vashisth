const DEG_TO_RAD = Math.PI / 180;

function assertFiniteNumber(name, value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number`);
  }
}

function assertInRange(name, value, min, max) {
  if (value < min || value > max) {
    throw new RangeError(`${name} must be between ${min} and ${max}`);
  }
}

export function derive(input) {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new TypeError("derive expects an object with speed, angleDeg, g, and time");
  }

  const { speed, angleDeg, g, time } = input;

  assertFiniteNumber("speed", speed);
  assertFiniteNumber("angleDeg", angleDeg);
  assertFiniteNumber("g", g);
  assertFiniteNumber("time", time);

  assertInRange("speed", speed, 1, 60);
  assertInRange("angleDeg", angleDeg, 1, 89);
  assertInRange("g", g, 1, 25);
  if (time < 0) {
    throw new RangeError("time must be greater than or equal to 0");
  }

  const radians = angleDeg * DEG_TO_RAD;
  const vx = speed * Math.cos(radians);
  const vy0 = speed * Math.sin(radians);
  const ay = -g;
  const duration = (2 * vy0) / g;
  const apexTime = vy0 / g;
  const range = vx * duration;
  const clampedTime = Math.min(time, duration);
  const atLanding = clampedTime === duration;
  const atApex = clampedTime === apexTime;
  const x = atLanding ? range : vx * clampedTime;
  const y = atLanding
    ? 0
    : vy0 * clampedTime - 0.5 * g * clampedTime * clampedTime;
  const vy = atLanding ? -vy0 : atApex ? 0 : vy0 - g * clampedTime;

  return { x, y, vx, vy, ay, duration, apexTime, range };
}
