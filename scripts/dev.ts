import { spawn } from "node:child_process";

const run = (args: string[]) => spawn(process.execPath, args, { stdio: "inherit" });
const children = [
  run(["--env-file-if-exists=.env", "--watch-path=server", "--watch-path=core", "server/index.ts"]),
  run(["node_modules/vite/bin/vite.js", "web"]),
];
for (const child of children) child.on("exit", () => children.forEach((c) => c.kill()));
