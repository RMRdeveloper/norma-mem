export const EXIT_CODES = {
  success: 0,
  failure: 1,
  usage: 2,
  environment: 3,
} as const;

export class BenchmarkError extends Error {
  readonly exitCode: number;
  readonly code: string;
  readonly details: unknown;

  constructor(exitCode: number, code: string, message: string, details: unknown = null, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "BenchmarkError";
    this.exitCode = exitCode;
    this.code = code;
    this.details = details;
  }
}

export function usageError(message: string, details: unknown = null): BenchmarkError {
  return new BenchmarkError(EXIT_CODES.usage, "usage", message, details);
}

export function dataError(message: string, details: unknown = null): BenchmarkError {
  return new BenchmarkError(EXIT_CODES.failure, "invalid_data", message, details);
}

export function gateError(message: string, details: unknown = null): BenchmarkError {
  return new BenchmarkError(EXIT_CODES.failure, "gate_failed", message, details);
}

export function environmentError(
  code: string,
  message: string,
  details: unknown = null,
  cause?: unknown,
): BenchmarkError {
  return new BenchmarkError(EXIT_CODES.environment, code, message, details, cause);
}

export function isBenchmarkError(error: unknown): error is BenchmarkError {
  return error instanceof BenchmarkError;
}
