import { measureText, type Style } from "@lantharos/adler";
import { graphemes } from "@lantharos/kontur";

export interface Line {
  from: number;
  to: number;
}

/** Breaks text into lines that fit, after spaces where there are any. */
export function linesOf(text: string, width: number, font: Style): Line[] {
  const fits = (from: number, to: number) => measureText(text.slice(from, to), font).width <= width;
  const lines: Line[] = [];
  let from = 0;
  for (const paragraph of text.split("\n")) {
    const end = from + paragraph.length;
    let start = from;
    let at = from;
    for (const word of paragraph.match(/\S*\s*/g)!) {
      if (!word) continue;
      if (at > start && !fits(start, at + word.trimEnd().length)) {
        lines.push({ from: start, to: at });
        start = at;
      }
      if (!fits(start, at + word.trimEnd().length))
        for (const { index, segment } of graphemes(word)) {
          const next = at + index + segment.length;
          if (at + index > start && !fits(start, next)) {
            lines.push({ from: start, to: at + index });
            start = at + index;
          }
        }
      at += word.length;
    }
    lines.push({ from: start, to: end });
    from = end + 1;
  }
  return lines;
}
