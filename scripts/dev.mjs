// Sobe a API (porta 4000) e o site (porta 3000) juntos. Ctrl+C encerra os dois.
import { spawn } from "node:child_process";

const run = (name, dir) => {
  const child = spawn("npm", ["run", "dev"], { cwd: new URL(`../${dir}/`, import.meta.url), shell: true, stdio: ["ignore", "pipe", "pipe"] });
  const tag = (chunk) => chunk.toString().split("\n").filter(Boolean).map((l) => `[${name}] ${l}`).join("\n") + "\n";
  child.stdout.on("data", (c) => process.stdout.write(tag(c)));
  child.stderr.on("data", (c) => process.stderr.write(tag(c)));
  return child;
};

const procs = [run("api", "backend"), run("site", "frontend")];
const stop = () => procs.forEach((p) => p.kill());
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
