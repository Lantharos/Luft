export const faces = {
	monument: { family: 'Open Runde', weight: 600, height: 30, tracking: -0.035 },
	centered: { family: 'Open Runde', weight: 600, height: 20, tracking: -0.04 },
	stacked: { family: 'Open Runde', weight: 700, height: 26, tracking: -0.03 },
	serif: { family: 'Noto Serif', weight: 300, height: 21, tracking: -0.025 },
	heavy: { family: 'Noto Sans', weight: 900, height: 20, tracking: -0.05 },
	thin: { family: 'Noto Sans', weight: 100, height: 22, tracking: -0.03 }
};
export const places = ['top-start', 'top-center', 'top-end', 'middle-start', 'middle-center', 'bottom-start', 'bottom-center'] as const;
export const parts = ['clock', 'widgets', 'sign-in'] as const;
export const materials = ['frosted', 'fluted', 'luca', 'maris', 'rina', 'clear'] as const;
export const widgets = ['digital-clock', 'analog-clock', 'world-clocks', 'battery', 'moon-phase', 'sun-arc', 'weather'] as const;

export type Face = keyof typeof faces;
export type Place = (typeof places)[number];
export type Part = (typeof parts)[number];
export type Material = (typeof materials)[number];
export type Widget = (typeof widgets)[number];
