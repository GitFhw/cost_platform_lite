import { readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

// 显式枚举文件，避免 Windows / Node 18 将通配符当作字面路径。
const roots = [new URL("../src/", import.meta.url), new URL("./", import.meta.url)];
const files = [];
for (const root of roots) {
  for (const name of await readdir(root)) {
    if (name.endsWith(".test.mjs")) files.push(fileURLToPath(new URL(name, root)));
  }
}
const result = spawnSync(process.execPath, ["--test", ...files.sort()], { stdio: "inherit" });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
