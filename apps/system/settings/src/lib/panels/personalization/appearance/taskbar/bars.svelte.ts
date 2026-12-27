import { DEFAULT_BAR, EDGES, type AutoHide, type Bars, type BarSettings, type Edge, type Look, type Shape } from '@luft/ui/taskbar';
import { KESTREL_SCHEMA, useSettings, type SettingsGroup } from '#lib/state/gsettings.svelte.js';

type Stored = { shape: Shape; look: Look; size: number; 'auto-hide': AutoHide };

export const BAR_KEYS: (keyof Stored)[] = ['shape', 'look', 'size', 'auto-hide'];

export const barSchema = (edge: Edge) => `${KESTREL_SCHEMA}.taskbar.${edge}`;

export function barsFrom(stored: (edge: Edge) => Partial<Stored>): Bars {
	return Object.fromEntries(
		EDGES.map((edge) => {
			const { shape, look, size, 'auto-hide': autoHide } = stored(edge);
			const { shape: defaultShape, look: defaultLook, size: defaultSize, autoHide: defaultHide } = DEFAULT_BAR;
			return [edge, { shape: shape ?? defaultShape, look: look ?? defaultLook, size: size ?? defaultSize, autoHide: autoHide ?? defaultHide }];
		})
	) as Bars;
}

export function useBars() {
	const groups = Object.fromEntries(EDGES.map((edge) => [edge, useSettings<Stored>(barSchema(edge), BAR_KEYS)])) as Record<Edge, SettingsGroup<Stored>>;
	const values = $derived(barsFrom((edge) => groups[edge].values));

	function set(edge: Edge, changes: Partial<BarSettings>) {
		const { autoHide, ...others } = changes;
		const stored: Partial<Stored> = autoHide === undefined ? others : { ...others, 'auto-hide': autoHide };
		for (const key of BAR_KEYS) {
			const value = stored[key];
			if (value !== undefined && value !== groups[edge].values[key]) void groups[edge].set(key, value);
		}
	}

	return {
		get values() {
			return values;
		},
		set,
		setAll(bars: Bars) {
			const before = values;
			for (const edge of EDGES) if (bars[edge] !== before[edge]) set(edge, bars[edge]);
		}
	};
}
