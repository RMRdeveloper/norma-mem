import { NormaError } from "#core/result.ts";
import {
  ERROR_CODES,
  ERROR_PARAM_KEYS,
  EXIT_CODES,
  USAGE_REASONS,
  type ErrorParams,
  type UsageReason,
} from "#core/types.ts";

export function usageError(reason: UsageReason, params: ErrorParams = {}): NormaError {
  return new NormaError(ERROR_CODES.usage, { [ERROR_PARAM_KEYS.reason]: reason, ...params });
}

export function invalidOptionValueError(option: string, value: string, allowed: string): NormaError {
  return usageError(USAGE_REASONS.invalidOptionValue, {
    [ERROR_PARAM_KEYS.option]: option,
    [ERROR_PARAM_KEYS.value]: value,
    [ERROR_PARAM_KEYS.allowed]: allowed,
  });
}

export function missingRequiredOptionError(option: string): NormaError {
  return usageError(USAGE_REASONS.missingRequiredOption, {
    [ERROR_PARAM_KEYS.option]: option,
  });
}

export function conflictingOptionsError(option: string, other: string): NormaError {
  return usageError(USAGE_REASONS.conflictingOptions, {
    [ERROR_PARAM_KEYS.option]: option,
    [ERROR_PARAM_KEYS.value]: other,
  });
}

export function missingArgumentError(command: string): NormaError {
  return usageError(USAGE_REASONS.missingArgument, {
    [ERROR_PARAM_KEYS.value]: command,
  });
}

export function exitCodeForError(error: NormaError): number {
  return error.code === ERROR_CODES.usage ? EXIT_CODES.usage : EXIT_CODES.failure;
}
