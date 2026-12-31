export const GLASS_SCHEMA = 'com.lantharos.luft.glass';

export const glassLabels = {
	luca: 'settings-appearance-glass-luca',
	maris: 'settings-appearance-glass-maris',
	rina: 'settings-appearance-glass-rina'
} as const;

export type GlassStyle = keyof typeof glassLabels;
export type GlassBlurs = 'everything' | 'wallpaper';

export type Glass = {
	material: GlassStyle;
	blurs: GlassBlurs;
	'wallpaper-on-power-saver': boolean;
	'rina-frost': number;
	'rina-window-frost': number;
};
