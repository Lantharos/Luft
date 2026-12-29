import { motion, type Style } from "@lantharos/adler";

export function enter(x = 0, y = 0, scale = 1, duration = 240): Style {
  const mode = motion();
  if (mode === "off") return {};
  return {
    starting: mode === "full" ? { x, y, scale, opacity: 0 } : { opacity: 0 },
    settle: "smooth",
    settleDuration: mode === "full" ? duration : 120,
  };
}
