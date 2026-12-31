import type { TextSpan } from "@lantharos/adler";
import { ink, type Ink } from "./palette.ts";

export interface Line {
  spans: TextSpan[];
  mark?: "failed" | "done";
  took?: string;
}

const s = (text: string, color: Ink = "text", weight = 400): TextSpan => ({ text, color: ink[color], weight });
const line = (...spans: TextSpan[]): Line => ({ spans });
const prompt = (folder: string, command = "", mark: Line["mark"] = "done", took?: string): Line => ({
  spans: [s(folder, "blue", 700), s(" › ", "muted"), ...paint(command)],
  mark,
  took,
});

function paint(command: string): TextSpan[] {
  const [program, ...rest] = command.split(" ");
  if (!program) return [];
  return [s(program, "green", 600), ...rest.map((word) => s(" " + word, word.startsWith("-") ? "cyan" : "text"))];
}

const blank = line(s(" "));

export const build: Line[] = [
  prompt("~/dev/heron", "git status -sb", "done"),
  line(s("## ", "muted"), s("main", "green"), s("...", "muted"), s("origin/main", "red")),
  line(s(" M ", "red"), s("crates/tide/src/chart.rs")),
  line(s(" M ", "red"), s("crates/tide/src/lib.rs")),
  line(s("?? ", "muted"), s("crates/tide/src/harbour.rs")),
  blank,
  prompt("~/dev/heron", "cargo test -p tide", "failed", "6.2s"),
  line(s("   Compiling ", "green", 700), s("tide v0.4.0 (/home/ana/dev/heron/crates/tide)")),
  line(s("    Finished ", "green", 700), s("`test` profile [unoptimized] target(s) in 5.81s")),
  line(s("     Running ", "green", 700), s("unittests src/lib.rs")),
  blank,
  line(s("running 4 tests")),
  line(s("test chart::reads_heights ... "), s("ok", "green")),
  line(s("test chart::skips_blank_days ... "), s("ok", "green")),
  line(s("test harbour::finds_nearest ... "), s("FAILED", "red")),
  line(s("test harbour::sorts_by_name ... "), s("ok", "green")),
  blank,
  line(s("---- harbour::finds_nearest ----", "muted")),
  line(s("assertion failed: "), s("left == right", "yellow")),
  line(s("  left: ", "muted"), s('"Durrës"', "red")),
  line(s(" right: ", "muted"), s('"Vlorë"', "green")),
  line(s("  --> ", "blue"), s("crates/tide/src/harbour.rs:48:9", "cyan")),
  blank,
  prompt("~/dev/heron", "", "done"),
];

export const server: Line[] = [
  prompt("~/dev/heron/web", "bun dev"),
  blank,
  line(s("  VITE ", "magenta", 700), s("v8.1.4", "magenta"), s("  ready in ", "muted"), s("214 ms", "text", 700)),
  blank,
  line(s("  ➜  ", "green"), s("Local:   ", "text", 700), s("http://localhost:5173/", "cyan")),
  line(s("  ➜  ", "green"), s("Network: ", "text", 700), s("http://10.0.0.12:5173/", "cyan")),
  blank,
  line(s("18:04:11 ", "muted"), s("[vite] ", "cyan"), s("hmr update ", "green"), s("/src/tide/chart.ts")),
  line(s("18:04:37 ", "muted"), s("[vite] ", "cyan"), s("hmr update ", "green"), s("/src/tide/chart.ts")),
  line(s("18:05:02 ", "muted"), s("[vite] ", "cyan"), s("page reload ", "yellow"), s("index.html")),
];

export const log: Line[] = [
  prompt("~/dev/heron", "git log --oneline -9"),
  ...(
    [
      ["8f21c0e", "Read tide heights in feet as well", "main"],
      ["b70d4a1", "Keep the chart still while it loads"],
      ["41ce9d8", "Sort harbours by name"],
      ["e05b3f7", "Draw the moon above the chart"],
      ["97aa612", "Fetch a week of heights at once"],
      ["2c6de50", "Round times to the minute"],
      ["d3184bb", "Name the harbour in the title"],
      ["6f90a27", "Add Vlorë and Sarandë"],
      ["0b5e1fd", "Start the project"],
    ] as const
  ).map(([hash, title, branch]) =>
    line(s(hash + " ", "yellow"), ...(branch ? [s(`(${branch}) `, "green", 700)] : []), s(title)),
  ),
  blank,
  prompt("~/dev/heron"),
];

const crates = [
  "serde",
  "tokio",
  "rustls",
  "wgpu",
  "image",
  "regex",
  "hyper",
  "zbus",
  "cosmic-text",
  "ring",
  "h2",
  "url",
];

export const long: Line[] = [
  ...crates
    .concat(crates, crates)
    .map((name, i) =>
      line(s("   Compiling ", "green", 700), s(`${name} v${1 + (i % 4)}.${(i * 7) % 30}.${(i * 3) % 10}`)),
    ),
  line(s("    Building ", "cyan", 700), s("[=================>        ] 318/470: tide, heron")),
];
