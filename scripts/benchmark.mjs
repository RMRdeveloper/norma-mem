import { main } from "./benchmark/cli.ts";

process.exitCode = await main(process.argv.slice(2));
