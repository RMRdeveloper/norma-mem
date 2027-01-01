import type { z } from "zod";

import type { McpToolName } from "#core/mcp-contract.ts";
import type { NormaError } from "#core/result.ts";
import { ERROR_PARAM_KEYS, VALIDATION_REASONS } from "#core/types.ts";
import { describeScalar, isRecord, relationError, validationError } from "#core/validation.ts";
import { confirmationRequiredError, revisionRequiredError } from "#mcp/errors.ts";
import { DEFAULT_PROPOSAL_ID, exampleForTool } from "#mcp/tool-examples.ts";

function isDecisionTool(tool: McpToolName): boolean {
  return tool === "norma_approve_proposal" || tool === "norma_reject_proposal";
}

function readRelationValue(rawArgs: unknown, index: unknown, key: string): string | undefined {
  if (!isRecord(rawArgs) || !Array.isArray(rawArgs["relations"]) || typeof index !== "number") {
    return undefined;
  }
  const relation: unknown = rawArgs["relations"][index];
  if (!isRecord(relation)) {
    return undefined;
  }
  const value = relation[key];
  if (value === undefined) {
    return undefined;
  }
  return typeof value === "string" ? value : describeScalar(value);
}

function readProposalId(rawArgs: unknown): string {
  if (!isRecord(rawArgs)) {
    return DEFAULT_PROPOSAL_ID;
  }
  const value = rawArgs["proposal_id"];
  return typeof value === "string" && value !== "" ? value : DEFAULT_PROPOSAL_ID;
}

function guidanceParams(tool: McpToolName, proposalId?: string): Readonly<Record<string, string>> {
  return {
    [ERROR_PARAM_KEYS.tool]: tool,
    [ERROR_PARAM_KEYS.example]: exampleForTool(tool, proposalId),
  };
}

function relationSchemaError(tool: McpToolName, issue: z.ZodError["issues"][number], rawArgs: unknown): NormaError {
  const [, index, key] = issue.path;
  const params = guidanceParams(tool);
  if (issue.path.length === 1) {
    return relationError(VALIDATION_REASONS.relationsNotList, params);
  }
  if (key === "type") {
    const value = readRelationValue(rawArgs, index, "type") ?? "";
    return relationError(VALIDATION_REASONS.unsupportedRelationType, {
      [ERROR_PARAM_KEYS.value]: value,
      ...params,
    });
  }
  if (key === "target") {
    const target = readRelationValue(rawArgs, index, "target") ?? "";
    return relationError(VALIDATION_REASONS.invalidRelationTarget, {
      [ERROR_PARAM_KEYS.target]: target,
      ...params,
    });
  }
  return relationError(VALIDATION_REASONS.invalidRelationItem, params);
}

function issueFieldName(issue: z.ZodError["issues"][number]): string {
  const [head] = issue.path;
  if (typeof head === "string" && head !== "") {
    return head;
  }
  if (issue.code === "unrecognized_keys" && issue.keys.length > 0) {
    return issue.keys[0] ?? "";
  }
  return "";
}

export function mapSchemaError(error: z.ZodError, rawArgs: unknown, tool: McpToolName): NormaError {
  const issues = error.issues;
  if (issues.length === 0) {
    return validationError(VALIDATION_REASONS.invalidField, guidanceParams(tool));
  }
  if (isDecisionTool(tool)) {
    if (issues.some((issue) => issue.path[0] === "review_token")) {
      return revisionRequiredError(tool, readProposalId(rawArgs));
    }
    if (issues.some((issue) => issue.path[0] === "confirm")) {
      return confirmationRequiredError(tool, readProposalId(rawArgs));
    }
  }
  const issue = issues[0];
  if (issue === undefined) {
    return validationError(VALIDATION_REASONS.invalidField, guidanceParams(tool));
  }
  if (issue.path[0] === "relations") {
    return relationSchemaError(tool, issue, rawArgs);
  }
  const field = issueFieldName(issue);
  const params = { ...guidanceParams(tool), ...(field === "" ? {} : { [ERROR_PARAM_KEYS.field]: field }) };
  return validationError(VALIDATION_REASONS.invalidField, params);
}
