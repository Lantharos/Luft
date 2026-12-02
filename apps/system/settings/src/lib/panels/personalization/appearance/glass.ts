export const GLASS_SCHEMA = 'com.lantharos.kestrel.glass';

export type GlassStyle = 'luca' | 'maris' | 'niko' | 'rina';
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
	const styles = new Set([glass.taskbar ?? 'niko', glass.surfaces ?? 'niko', glass.windows ?? 'niko', glass.widgets ?? 'niko']);
	return styles.size === 1 ? [...styles][0] : 'mixed';
}
