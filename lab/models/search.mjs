const MAX_VALUES = 64;

function assertFiniteNumber(value, name) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number`);
  }
}

function validateInput(input) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("trace expects an object with values and target");
  }

  const { values, target } = input;

  if (!Array.isArray(values)) {
    throw new TypeError("values must be an array");
  }
  if (values.length > MAX_VALUES) {
    throw new RangeError(`values must contain at most ${MAX_VALUES} entries`);
  }

  for (let index = 0; index < values.length; index += 1) {
    assertFiniteNumber(values[index], `values[${index}]`);
    if (index > 0 && values[index] < values[index - 1]) {
      throw new RangeError("values must be sorted in nondecreasing order");
    }
  }

  assertFiniteNumber(target, "target");
  return { values, target };
}

export function trace(input) {
  const { values, target } = validateInput(input);
  const steps = [];
  let lo = 0;
  let hi = values.length - 1;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);

    if (values[mid] === target) {
      steps.push({ lo, hi, mid, status: "found" });
      return steps;
    }

    if (target < values[mid]) {
      steps.push({ lo, hi, mid, status: "left" });
      hi = mid - 1;
    } else {
      steps.push({ lo, hi, mid, status: "right" });
      lo = mid + 1;
    }
  }

  steps.push({ lo, hi, mid: null, status: "missing" });
  return steps;
}
