import { build } from "esbuild";
import { spawnSync } from "node:child_process";
await build({ entryPoints: ["tests/tools.test.ts"], bundle: true, platform: "node", format: "esm", outfile: "dist/tests/tools.test.mjs", logLevel: "error", external: ["electron"] });
const r = spawnSync(process.execPath, ["--test", "dist/tests/tools.test.mjs"], { stdio: "inherit" });
process.exit(r.status ?? 1);
