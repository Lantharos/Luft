import { Glob, spawn } from "bun";

const projects = ["tsconfig.json", "tsconfig.bridged.json", ...new Glob("../system/*/tsconfig.json").scanSync()];
const checks = projects.map((project) => spawn(["bunx", "tsc", "--noEmit", "--project", project], { stdio: ["ignore", "inherit", "inherit"] }).exited);
if ((await Promise.all(checks)).some((code) => code !== 0)) process.exit(1);
