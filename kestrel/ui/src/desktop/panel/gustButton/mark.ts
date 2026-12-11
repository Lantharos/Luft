export type GustPart = 'topLeft' | 'swoosh' | 'bottomRight' | 'bottomLeft';

export interface GustFills {
  ink: string;
  shade: string;
}

export const GUST_SCALE = 0.5;
export const GUST_PARTS: GustPart[] = ['topLeft', 'swoosh', 'bottomRight', 'bottomLeft'];
export const GUST_CORNERS: Record<GustPart, [number, number]> = { topLeft: [-1, -1], swoosh: [1, -1], bottomRight: [1, 1], bottomLeft: [-1, 1] };
export const SWOOSH_PIVOT: [number, number] = [40.5 / 52, 11.5 / 52];

export const GUST_ON_DARK: GustFills = { ink: '#ffffff', shade: '#a3adb8' };
export const GUST_ON_LIGHT: GustFills = { ink: '#5f6a78', shade: '#a3adb8' };

const tile = (x: number, y: number) => `M${x + 7.5} ${y}h8a7.5 7.5 0 0 1 7.5 7.5v8a7.5 7.5 0 0 1-7.5 7.5h-8a7.5 7.5 0 0 1-7.5-7.5v-8a7.5 7.5 0 0 1 7.5-7.5Z`;

const PATHS: Record<GustPart, string> = {
  topLeft: tile(0, 0),
  bottomRight: tile(29, 29),
  bottomLeft: tile(0, 29),
  swoosh: 'M40.54 11.74C46.46 9.1 48.35-1.81 50.99 4.12C53.63 10.04 50.96 16.98 45.04 19.62C39.11 22.26 32.17 19.59 29.53 13.67C26.89 7.74 34.61 14.37 40.54 11.74Z',
};

const FILL_OF: Record<GustPart, keyof GustFills> = { topLeft: 'ink', bottomRight: 'ink', bottomLeft: 'shade', swoosh: 'shade' };

export const gustPartSvg = (part: GustPart, fills: GustFills): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52" viewBox="0 0 52 52"><path d="${PATHS[part]}" fill="${fills[FILL_OF[part]]}"/></svg>`;
