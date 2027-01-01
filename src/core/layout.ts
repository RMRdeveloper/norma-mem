export const WORKSPACE_LAYOUT = {
  normaDir: "norma",
  configFile: "config.json",
  readmeFile: "README.md",
  rulesDir: "rules",
  proposalsDir: "proposals",
  ledgerFile: "ledger.jsonl",
  agentsFile: "AGENTS.md",
} as const;

export const RULES_RELATIVE_DIR = `${WORKSPACE_LAYOUT.normaDir}/${WORKSPACE_LAYOUT.rulesDir}`;
export const PROPOSALS_RELATIVE_DIR = `${WORKSPACE_LAYOUT.normaDir}/${WORKSPACE_LAYOUT.proposalsDir}`;
export const CONFIG_RELATIVE_PATH = `${WORKSPACE_LAYOUT.normaDir}/${WORKSPACE_LAYOUT.configFile}`;
export const LEDGER_RELATIVE_PATH = `${WORKSPACE_LAYOUT.normaDir}/${WORKSPACE_LAYOUT.ledgerFile}`;
