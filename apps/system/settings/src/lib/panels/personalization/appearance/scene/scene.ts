import type { Focus, Value } from '#lib/bindings.js';
import {
	BUILT_IN_ELEMENTS,
	completeArrangement,
	DEFAULT_ARRANGEMENT,
	edgeOf,
	edgesIn,
	idOf,
	isVerticalEdge,
	layBars,
	marginOf,
	parseArrangement,
	presentIn,
	sizeOf,
	type Bars,
	type Box,
	type Edge,
	type Layout,
	type Look,
	type Shape,
	type StoredArrangement
} from '@luft/ui/taskbar';
import { KESTREL_SCHEMA } from '#lib/state/gsettings.svelte.js';
import { GLASS_SCHEMA, type GlassStyle } from '../glass/glass.js';
import { BAR_KEYS, barsFrom, barSchema } from '../taskbar/bars.svelte.js';

export const SCREEN_WIDTH = 1440;
const BUTTON_SHARE = 0.84;
const DOCK_APPS = 5;
const ALONG: Record<string, number> = { gust: 1, dock: DOCK_APPS, tray: 0.9, status: 2.4, clock: 2.6 };
const ALONG_VERTICAL: Record<string, number> = { gust: 1, dock: 3, tray: 0.9, status: 2.4, clock: 1.4 };

export type Accent = 'wallpaper' | 'white' | 'custom';

export interface SceneTaskbar extends Layout {
	shown: boolean;
	gust: boolean;
}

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

export interface LaidIsland {
	elements: string[];
	box: Box;
}

export interface LaidBar {
	edge: Edge;
	vertical: boolean;
	shape: Shape;
	look: Look;
	button: number;
	pad: number;
	clearance: number;
	band: Box | undefined;
	islands: LaidIsland[];
}

const span = (elements: string[], vertical: boolean, button: number) =>
	elements.reduce((sum, element) => sum + button * ((vertical ? ALONG_VERTICAL : ALONG)[element] ?? 1), 0);

export function layTaskbar({ arrangement, bars, gust }: SceneTaskbar, height: number): LaidBar[] {
	const shown = presentIn(arrangement, (element) => gust || element !== 'gust');
	const frames = edgesIn(shown).map((edge) => {
		const { shape, look, autoHide } = bars[edge];
		const thickness = sizeOf(bars, shown, edge);
		const button = thickness * BUTTON_SHARE;
		const pad = (thickness - button) / 2;
		return { edge, vertical: isVerticalEdge(edge), shape, look, thickness, margin: marginOf(shape), hides: autoHide !== 'never', button, pad, inset: pad };
	});
	const sized = shown.map((island) => {
		const { spot, elements } = island;
		const { vertical, button, pad } = frames.find(({ edge }) => edge === edgeOf(spot))!;
		return { id: idOf(island), spot, length: span(elements, vertical, button) + pad * 2 };
	});
	const { bands, islands } = layBars(sized, frames, { width: SCREEN_WIDTH, height });
	return frames.map(({ edge, vertical, shape, look, button, pad, thickness, margin }) => ({
		edge,
		vertical,
		shape,
		look,
		button,
		pad,
		clearance: thickness + margin,
		band: bands.find((band) => band.edge === edge),
		islands: shown.filter(({ spot }) => edgeOf(spot) === edge).map((island) => ({ elements: island.elements, box: islands.find(({ id }) => id === idOf(island))! }))
	}));
}

export function accentOf(scene: Scene, wallpaperAccent: string | null): string {
	if (scene.accent === 'white') return '#ffffff';
	if (scene.accent === 'custom' && scene.accentColor) return scene.accentColor;
	return wallpaperAccent ?? 'var(--accent)';
}
