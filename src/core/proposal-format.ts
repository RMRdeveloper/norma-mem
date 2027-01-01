import { z } from "zod";

import { serializeFrontmatter } from "#core/frontmatter.ts";
import { serializeRelations } from "#core/relations.ts";
import { PROPOSAL_KINDS, PROPOSAL_STATUSES, type Proposal } from "#core/types.ts";
import { optionalField, withExtraFields } from "#core/validation.ts";

export const PROPOSAL_FIELDS = {
  id: "id",
  kind: "kind",
  status: "status",
  ruleId: "rule_id",
  title: "title",
  author: "author",
  createdAt: "created_at",
  owner: "owner",
  tags: "tags",
  scope: "scope",
  relations: "relations",
  source: "source",
  rationale: "rationale",
  baseVersion: "base_version",
  baseSha256: "base_sha256",
  decidedBy: "decided_by",
  decidedAt: "decided_at",
  decisionNote: "decision_note",
} as const;

export const KNOWN_PROPOSAL_FIELDS: ReadonlySet<string> = new Set(Object.values(PROPOSAL_FIELDS));

export const proposalFrontmatterSchema = z.looseObject({
  [PROPOSAL_FIELDS.id]: z.string(),
  [PROPOSAL_FIELDS.kind]: z.enum(PROPOSAL_KINDS),
  [PROPOSAL_FIELDS.status]: z.enum(PROPOSAL_STATUSES),
  [PROPOSAL_FIELDS.ruleId]: z.string(),
  [PROPOSAL_FIELDS.title]: z.string(),
  [PROPOSAL_FIELDS.author]: z.string(),
  [PROPOSAL_FIELDS.createdAt]: z.string(),
  [PROPOSAL_FIELDS.owner]: z.string().optional(),
  [PROPOSAL_FIELDS.tags]: z.array(z.string()).optional(),
  [PROPOSAL_FIELDS.scope]: z.array(z.string()).optional(),
  [PROPOSAL_FIELDS.source]: z.string().optional(),
  [PROPOSAL_FIELDS.rationale]: z.string().optional(),
  [PROPOSAL_FIELDS.baseVersion]: z.number().int().min(1).optional(),
  [PROPOSAL_FIELDS.baseSha256]: z
    .string()
    .regex(/^[0-9a-f]{64}$/u)
    .optional(),
  [PROPOSAL_FIELDS.decidedBy]: z.string().optional(),
  [PROPOSAL_FIELDS.decidedAt]: z.string().optional(),
  [PROPOSAL_FIELDS.decisionNote]: z.string().optional(),
});

export type ProposalFields = z.infer<typeof proposalFrontmatterSchema>;

export function proposalToMarkdown(proposal: Proposal): string {
  const frontmatter: Record<string, unknown> = {
    [PROPOSAL_FIELDS.id]: proposal.id,
    [PROPOSAL_FIELDS.kind]: proposal.kind,
    [PROPOSAL_FIELDS.status]: proposal.status,
    [PROPOSAL_FIELDS.ruleId]: proposal.rule_id,
    [PROPOSAL_FIELDS.title]: proposal.title,
    [PROPOSAL_FIELDS.author]: proposal.author,
    [PROPOSAL_FIELDS.createdAt]: proposal.created_at,
    ...optionalField(PROPOSAL_FIELDS.owner, proposal.owner),
    ...optionalField(PROPOSAL_FIELDS.tags, proposal.tags === undefined ? undefined : [...proposal.tags]),
    ...optionalField(PROPOSAL_FIELDS.scope, proposal.scope === undefined ? undefined : [...proposal.scope]),
    ...optionalField(
      PROPOSAL_FIELDS.relations,
      proposal.relations === undefined ? undefined : serializeRelations(proposal.relations),
    ),
    ...optionalField(PROPOSAL_FIELDS.source, proposal.source),
    ...optionalField(PROPOSAL_FIELDS.rationale, proposal.rationale),
    ...optionalField(PROPOSAL_FIELDS.baseVersion, proposal.base_version),
    ...optionalField(PROPOSAL_FIELDS.baseSha256, proposal.base_sha256),
    ...optionalField(PROPOSAL_FIELDS.decidedBy, proposal.decided_by),
    ...optionalField(PROPOSAL_FIELDS.decidedAt, proposal.decided_at),
    ...optionalField(PROPOSAL_FIELDS.decisionNote, proposal.decision_note),
  };
  return serializeFrontmatter(withExtraFields(frontmatter, proposal.extra, KNOWN_PROPOSAL_FIELDS), proposal.body);
}
