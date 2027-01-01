import { invalidOptionValueError } from "#cli/usage.ts";
import { err, ok, type Result } from "#core/result.ts";

const INTEGER_PATTERN = /^\d+$/u;
const MIN_LIMIT = 1;

interface IntegerOptionInput {
  readonly raw: string;
  readonly option: string;
  readonly min: number;
  readonly max: number;
}

interface LimitOptionInput {
  readonly raw: string | undefined;
  readonly option: string;
  readonly defaultValue: number;
  readonly max: number;
}

function parseIntegerOption({ raw, option, min, max }: IntegerOptionInput): Result<number> {
  const parsed = INTEGER_PATTERN.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    return err(invalidOptionValueError(option, raw, `${min}-${max}`));
  }
  return ok(parsed);
}

export function parseLimitOption({ raw, option, defaultValue, max }: LimitOptionInput): Result<number> {
  if (raw === undefined) {
    return ok(defaultValue);
  }
  return parseIntegerOption({ raw, option, min: MIN_LIMIT, max });
}

interface EnumOptionInput<T extends string> {
  readonly raw: string | undefined;
  readonly allowed: readonly T[];
  readonly option: string;
  readonly defaultValue: T;
}

export function parseEnumOption<T extends string>({
  raw,
  allowed,
  option,
  defaultValue,
}: EnumOptionInput<T>): Result<T> {
  if (raw === undefined) {
    return ok(defaultValue);
  }
  const match = allowed.find((value) => value === raw);
  if (match === undefined) {
    return err(invalidOptionValueError(option, raw, allowed.join(", ")));
  }
  return ok(match);
}
