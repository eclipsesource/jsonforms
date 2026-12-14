import type { JsonSchema } from '@jsonforms/core';

function numericBounds(schema: JsonSchema) {
  const bound = (
    inclusive: number | undefined,
    exclusive: number | boolean | undefined,
    lower: boolean
  ) => {
    const limit = Number.isFinite(inclusive) ? inclusive : undefined;
    if (
      typeof exclusive === 'number' &&
      Number.isFinite(exclusive) &&
      (limit === undefined || (lower ? exclusive >= limit : exclusive <= limit))
    ) {
      return { value: exclusive, exclusive: true };
    }
    return limit === undefined
      ? undefined
      : { value: limit, exclusive: exclusive === true };
  };
  return {
    minimum: bound(schema.minimum, schema.exclusiveMinimum, true),
    maximum: bound(schema.maximum, schema.exclusiveMaximum, false),
  };
}

function decimal(value: number) {
  const [mantissa, exponent = '0'] = String(value).split('e');
  const [whole, fraction = ''] = mantissa.split('.');
  const scale = fraction.length - Number(exponent);
  return {
    coefficient:
      BigInt(whole + fraction) * (scale < 0 ? 10n ** BigInt(-scale) : 1n),
    scale: Math.max(0, scale),
  };
}

function floor(n: bigint, d: bigint) {
  return n / d - (n < 0n && n % d !== 0n ? 1n : 0n);
}

function gcd(a: bigint, b: bigint): bigint {
  return b === 0n ? a : gcd(b, a % b);
}

// Match Vuetify's fixed-point rounding, including its treatment of exponent notation.
const widgetDecimals = (value: number) =>
  (String(value).split('.')[1] ?? '').length;

type NumericBound = { value: number; exclusive: boolean };

// A float just inside an open endpoint keeps even a sub-unit interval usable.
function adjacentFloat(value: number, direction: 1 | -1) {
  if (value === 0) return direction * Number.MIN_VALUE;
  const bits = new DataView(new ArrayBuffer(8));
  bits.setFloat64(0, value);
  const increment = value > 0 ? direction : -direction;
  bits.setBigUint64(0, bits.getBigUint64(0) + BigInt(increment));
  return bits.getFloat64(0);
}

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

function continuousState(
  lower: NumericBound,
  upper: NumericBound,
  candidate: number | undefined
) {
  const minimum = lower.exclusive ? adjacentFloat(lower.value, 1) : lower.value;
  const maximum = upper.exclusive
    ? adjacentFloat(upper.value, -1)
    : upper.value;
  const usable = Number.isFinite(maximum - minimum) && minimum <= maximum;
  // Vuetify rounds to the precision of its minimum and step. Free movement
  // keeps an open endpoint or a finer upper bound from rounding out of range.
  const step =
    lower.exclusive ||
    upper.exclusive ||
    (usable &&
      Math.max(decimal(maximum).scale, decimal(minimum).scale) >
        widgetDecimals(minimum))
      ? 0
      : 1;
  const accepts = (value: unknown): value is number =>
    usable && isNumber(value) && value >= minimum && value <= maximum;
  return {
    minimum,
    maximum,
    step,
    usable,
    precisionLimited: !usable && minimum <= maximum,
    position: Math.min(maximum, Math.max(minimum, candidate ?? minimum)),
    accepts,
    normalize: (value: unknown) => (accepts(value) ? value : undefined),
  };
}

function gridState(
  authoredStep: number,
  integer: boolean,
  lower: NumericBound,
  upper: NumericBound,
  candidate: number | undefined
) {
  const validStep = isNumber(authoredStep) && authoredStep > 0;
  const increment = decimal(validStep ? authoredStep : 1);
  const scale = integer ? 0 : increment.scale;
  const stride = integer
    ? increment.coefficient /
      gcd(increment.coefficient, 10n ** BigInt(increment.scale))
    : increment.coefficient;
  const units = 10n ** BigInt(scale);
  const quotient = (value: number) => {
    const input = decimal(value);
    return {
      numerator: input.coefficient * units,
      denominator: stride * 10n ** BigInt(input.scale),
    };
  };
  const minRatio = quotient(lower.value);
  const maxRatio = quotient(upper.value);
  const first =
    -floor(-minRatio.numerator, minRatio.denominator) +
    (lower.exclusive && minRatio.numerator % minRatio.denominator === 0n
      ? 1n
      : 0n);
  const last =
    floor(maxRatio.numerator, maxRatio.denominator) -
    (upper.exclusive && maxRatio.numerator % maxRatio.denominator === 0n
      ? 1n
      : 0n);
  const at = (index: bigint) => Number(`${index * stride}e-${scale}`);
  const minimum = at(first);
  const maximum = at(last);
  const abs = (value: bigint) => (value < 0n ? -value : value);
  const largest =
    abs(first) > abs(last) ? abs(first) * stride : abs(last) * stride;
  const step = at(1n);
  const safeInteger = BigInt(Number.MAX_SAFE_INTEGER);
  // A common bound proves every point, including the interior. Vuetify uses
  // toFixed (maximum scale 100) when it rounds stepped slider values.
  const representable =
    scale === 0
      ? largest <= safeInteger && (last - first) * stride <= safeInteger
      : scale <= Math.max(widgetDecimals(minimum), widgetDecimals(step)) &&
        largest < 10n ** 15n;
  // A singleton uses a zero-width track with stepping disabled, so it only
  // needs to round-trip that value and never uses Vuetify's toFixed.
  const singleRatio =
    first === last && isNumber(minimum) ? quotient(minimum) : undefined;
  const exactSingle =
    singleRatio !== undefined &&
    (!Number.isInteger(minimum) || Number.isSafeInteger(minimum)) &&
    singleRatio.numerator === first * singleRatio.denominator;
  const usable =
    validStep &&
    first <= last &&
    (first === last ? exactSingle : representable);
  const accepts = (value: unknown): value is number => {
    if (!usable || !isNumber(value) || value < minimum || value > maximum)
      return false;
    const ratio = quotient(value);
    return ratio.numerator % ratio.denominator === 0n;
  };

  const nearest = (value: number) => {
    const ratio = quotient(value);
    const index = floor(
      2n * ratio.numerator + ratio.denominator,
      2n * ratio.denominator
    );
    return at(index < first ? first : index > last ? last : index);
  };
  const normalize = (value: unknown) => {
    if (!usable || !isNumber(value) || value < minimum || value > maximum)
      return undefined;
    if (scale === 0) return accepts(value) ? value : undefined;
    const snapped = nearest(value);
    // Allow floating-point noise from the widget, while rejecting off-grid input.
    const tolerance =
      2 * Number.EPSILON * Math.max(Math.abs(value), Math.abs(snapped), step);
    return Math.abs(value - snapped) <= tolerance ? snapped : undefined;
  };

  return {
    minimum,
    maximum,
    step: first === last ? 0 : step,
    position: usable && candidate !== undefined ? nearest(candidate) : minimum,
    usable,
    precisionLimited: validStep && first <= last && !usable,
    accepts,
    normalize,
  };
}

export function sliderState(schema: JsonSchema, data: unknown) {
  const bounds = numericBounds(schema);
  const lower = bounds.minimum ?? { value: 0, exclusive: false };
  const upper = bounds.maximum ?? { value: 100, exclusive: false };
  const candidate = isNumber(data)
    ? data
    : isNumber(schema.default)
    ? schema.default
    : undefined;
  const integer = schema.type === 'integer';
  const state =
    !integer && schema.multipleOf === undefined
      ? continuousState(lower, upper, candidate)
      : gridState(schema.multipleOf ?? 1, integer, lower, upper, candidate);
  return {
    minimum: state.usable ? state.minimum : 0,
    maximum: state.usable ? state.maximum : 1,
    step: state.usable ? state.step : 1,
    position: state.usable ? state.position : 0,
    usable: state.usable,
    precisionLimited: state.precisionLimited,
    singleValue: state.usable && state.minimum === state.maximum,
    missing: data === undefined,
    invalid: data !== undefined && !state.accepts(data),
    accepts: state.accepts,
    normalize: state.normalize,
  };
}
