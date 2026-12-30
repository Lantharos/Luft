import type { Focus, Value } from '#lib/bindings.js';
import {
	BUILT_IN_ELEMENTS,
	completeArrangement,
	DEFAULT_ARRANGEMENT,
	parseArrangement,
	type Bars,
	type StoredArrangement
} from '@luft/taskbar';
import { KESTREL_SCHEMA } from '#lib/state/gsettings.svelte.js';
import { GLASS_SCHEMA, type GlassStyle } from '../glass/glass.js';
import { BAR_KEYS, barsFrom, barSchema } from '../taskbar/bars.svelte.js';

import type { SceneTaskbar } from '../../../../../../adler/taskbar/miniature';
export { layTaskbar, SCREEN_WIDTH, type LaidBar } from '../../../../../../adler/taskbar/miniature';

export type Accent = 'wallpaper' | 'white' | 'custom';

export interface Scene {
	wallpaper: string | null;
	focus: Focus;
	dark: boolean;
	pureBlack: boolean;
	rounded: boolean;
	accent: Accent;
	accentColor: string;
	glass: GlassStyle;
	frost: number;
	taskbar: SceneTaskbar;
}

export type Read = (schema: string, key: string) => Value | undefined;

const readBars = (read: Read): Bars =>
	barsFrom((edge) => Object.fromEntries(BAR_KEYS.map((key) => [key, read(barSchema(edge), key)])));

export function sceneOf(read: Read, wallpaper: string | null): Scene {
	const kestrel = (key: string) => read(KESTREL_SCHEMA, key);
	const dark = read('org.gnome.desktop.interface', 'color-scheme') === 'prefer-dark';
	const stored = (kestrel('taskbar-arrangement') as StoredArrangement | undefined) ?? null;
	return {
		wallpaper,
		focus: ((dark ? kestrel('wallpaper-focus-dark') : kestrel('wallpaper-focus')) as Focus | undefined) ?? [0.5, 0.5],
		dark,
		pureBlack: kestrel('pure-black') === true,
		rounded: kestrel('rounded-window-corners') !== false,
		accent: (kestrel('accent') as Accent | undefined) ?? 'wallpaper',
		accentColor: (kestrel('accent-color') as string | undefined) ?? '',
		glass: (read(GLASS_SCHEMA, 'material') as GlassStyle | undefined) ?? 'luca',
		frost: (read(GLASS_SCHEMA, 'rina-frost') as number | undefined) ?? 0,
		taskbar: {
			arrangement: completeArrangement(stored ? parseArrangement(stored) : DEFAULT_ARRANGEMENT, BUILT_IN_ELEMENTS),
			bars: readBars(read),
			shown: kestrel('taskbar-shown') !== false,
			gust: kestrel('taskbar-gust-button') !== false
		}
	};
}

export function accentOf(scene: Scene, wallpaperAccent: string | null): string {
	if (scene.accent === 'white') return '#ffffff';
	if (scene.accent === 'custom' && scene.accentColor) return scene.accentColor;
	return wallpaperAccent ?? 'var(--accent)';
}
