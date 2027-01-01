import { runCliProcess } from "#cli/process.ts";
import { runMcpServer } from "#mcp";

function main(): void {
  runCliProcess((request) => runMcpServer(request));
}

void main();
