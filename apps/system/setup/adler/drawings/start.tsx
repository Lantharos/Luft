import { tone, type Color } from "@lantharos/adler";

const INK: Color = { light: "#5f6a78", dark: "#ffffff" };
const SHADE = "#a3adb8";

const tile = (x: number, y: number, fill: string) =>
  `<rect x="${x}" y="${y}" width="23" height="23" rx="7.5" fill="${fill}"/>`;
const SWOOSH =
  "M40.54 11.74C46.46 9.1 48.35-1.81 50.99 4.12C53.63 10.04 50.96 16.98 45.04 19.62C39.11 22.26 32.17 19.59 29.53 13.67C26.89 7.74 34.61 14.37 40.54 11.74Z";

/** The mark on the taskbar’s Start button. */
export function StartMark({ size }: { size: number }) {
  return (
    <image
      class="shrink-0"
      style={{ width: size, height: size }}
      src={() =>
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 52 52">${tile(0, 0, tone(INK))}${tile(29, 29, tone(INK))}${tile(0, 29, SHADE)}<path d="${SWOOSH}" fill="${SHADE}"/></svg>`
      }
    />
  );
}
