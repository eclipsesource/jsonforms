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

/** Exact decimal arithmetic for bounded slider positions. */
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

function parseCoefficient(coefficient: bigint, scale: number) {
  return Number(`${coefficient}e-${scale}`);
}

function represents(value: number, coefficient: bigint, scale: number) {
  if (
    !Number.isFinite(value) ||
    (Number.isInteger(value) && !Number.isSafeInteger(value))
  ) {
    return false;
  }
  const decoded = decimal(value);
  return (
    decoded.coefficient * 10n ** BigInt(scale) ===
    coefficient * 10n ** BigInt(decoded.scale)
  );
}

function rangeIsRepresentable(
  first: bigint,
  last: bigint,
  step: bigint,
  scale: number
) {
  if (scale === 0) return last - first <= BigInt(Number.MAX_SAFE_INTEGER);
  // Normal binary64 values round-trip 15 significant decimal digits. Prove the
  // entire grid with that bound, or verify a small grid point by point.
  const limit = 999_999_999_999_999n;
  if (scale <= 307 && first >= -limit && last <= limit) return true;
  if ((last - first) / step >= 64n) return false;
  for (let coefficient = first; coefficient <= last; coefficient += step) {
    if (!represents(parseCoefficient(coefficient, scale), coefficient, scale))
      return false;
  }
  return true;
}

export function sliderState(schema: JsonSchema, data: unknown) {
  const bounds = numericBounds(schema);
  const lower = bounds.minimum ?? { value: 0, exclusive: false };
  const upper = bounds.maximum ?? { value: 100, exclusive: false };
  const integer = schema.type === 'integer';
  const relative = !integer && schema.multipleOf === undefined;
  const authoredStep = schema.multipleOf ?? 1;
  const invalidStep = !Number.isFinite(authoredStep) || authoredStep <= 0;
  let increment = decimal(invalidStep ? 1 : authoredStep);
  if (integer) {
    increment = {
      coefficient:
        increment.coefficient /
        gcd(increment.coefficient, 10n ** BigInt(increment.scale)),
      scale: 0,
    };
  }

  const origin = decimal(relative ? lower.value : 0);
  const scale = Math.max(origin.scale, increment.scale);
  const units = 10n ** BigInt(scale);
  const offset = origin.coefficient * 10n ** BigInt(scale - origin.scale);
  const stride = increment.coefficient * 10n ** BigInt(scale - increment.scale);
  const quotient = (value: number) => {
    const input = decimal(value);
    const denominator = 10n ** BigInt(input.scale);
    return {
      numerator: input.coefficient * units - offset * denominator,
      denominator: stride * denominator,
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
  const firstCoefficient = offset + first * stride;
  const lastCoefficient = offset + last * stride;
  const minimum = parseCoefficient(firstCoefficient, scale);
  const maximum = parseCoefficient(lastCoefficient, scale);
  const step = parseCoefficient(stride, scale);
  const usable =
    !invalidStep &&
    first <= last &&
    represents(minimum, firstCoefficient, scale) &&
    represents(maximum, lastCoefficient, scale) &&
    represents(step, stride, scale) &&
    rangeIsRepresentable(firstCoefficient, lastCoefficient, stride, scale);
  const useNumericInput =
    !invalidStep &&
    !usable &&
    (first <= last || (relative && lower.value < upper.value));
  const accepts = (value: unknown): value is number => {
    if (!usable || typeof value !== 'number' || !Number.isFinite(value))
      return false;
    const ratio = quotient(value);
    return (
      ratio.numerator % ratio.denominator === 0n &&
      value >= minimum &&
      value <= maximum
    );
  };
  const inBounds = (value: unknown) =>
    typeof value === 'number' &&
    Number.isFinite(value) &&
    (lower.exclusive ? value > lower.value : value >= lower.value) &&
    (upper.exclusive ? value < upper.value : value <= upper.value);
  const fallback =
    typeof schema.default === 'number' && Number.isFinite(schema.default)
      ? schema.default
      : minimum;
  const candidate =
    typeof data === 'number' && Number.isFinite(data) ? data : fallback;
  const ratio = quotient(Number.isFinite(candidate) ? candidate : 0);
  const rounded = floor(
    ratio.numerator * 2n + ratio.denominator,
    ratio.denominator * 2n
  );
  const index = rounded < first ? first : rounded > last ? last : rounded;
  return {
    minimum: usable ? minimum : 0,
    maximum: usable ? maximum : 1,
    step: usable ? step : 1,
    position: usable ? parseCoefficient(offset + index * stride, scale) : 0,
    usable,
    useNumericInput,
    singleValue: usable && first === last,
    missing: data === undefined,
    invalid: data !== undefined && !(relative ? inBounds(data) : accepts(data)),
    accepts,
  };
}
