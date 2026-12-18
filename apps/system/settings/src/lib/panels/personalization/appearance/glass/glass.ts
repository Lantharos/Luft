export const GLASS_SCHEMA = 'com.lantharos.kestrel.glass';

export const glassLabels = {
	luca: 'settings-appearance-glass-luca',
	maris: 'settings-appearance-glass-maris',
	rina: 'settings-appearance-glass-rina',
	mixed: 'settings-appearance-glass-mixed'
} as const;

export type GlassStyle = 'luca' | 'maris' | 'rina';
export type GlassKind = 'taskbar' | 'surfaces' | 'windows' | 'widgets';
export type GlassBlurs = 'everything' | 'wallpaper';

export type Glass = {
	taskbar: GlassStyle;
	surfaces: GlassStyle;
	windows: GlassStyle;
	widgets: GlassStyle;
	'see-through': GlassStyle;
	blurs: GlassBlurs;
	'wallpaper-on-power-saver': boolean;
	'rina-frost': number;
};

export function glassSummary(glass: Partial<Glass>): GlassStyle | 'mixed' {
	const styles = new Set([glass.taskbar ?? 'luca', glass.surfaces ?? 'luca', glass.windows ?? 'luca', glass.widgets ?? 'luca']);
	return styles.size === 1 ? [...styles][0] : 'mixed';
}
