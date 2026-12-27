<script lang="ts">
	import { t } from '@luft/i18n';
	import { edgeOf, edgesIn, idOf, layBars, PRESETS, SMALLEST, type Edge, type Preset, type PresetName } from '@luft/ui/taskbar';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { PRESETS as NAMES } from './options';

	interface Props {
		current: PresetName | null;
		onselect: (preset: PresetName) => void;
	}

	let { current, onselect }: Props = $props();

	let options = $derived(NAMES.map(({ value, label }) => ({ value, label: t(label) })));

	const WIDTH = 72;
	const HEIGHT = 45;
	const THIN = 3.5;
	const THICK = 6;
	const MARGIN = 3;
	const INSET = 1.5;
	const LENGTHS: Record<string, number> = { gust: 5, dock: 22, tray: 3, status: 7, clock: 6 };

	function sketch({ arrangement, bars }: Preset) {
		const frames = edgesIn(arrangement).map((edge) => {
			const { shape, size } = bars[edge]!;
			return { edge, shape, thickness: size < SMALLEST ? THIN : THICK, margin: shape === 'bar' ? 0 : MARGIN, hides: false, inset: INSET };
		});
		const lengths = arrangement.map((island) => ({ id: idOf(island), spot: island.spot, length: island.elements.reduce((sum, element) => sum + LENGTHS[element], 0) }));
		const { bands, islands } = layBars(lengths, frames, { width: WIDTH, height: HEIGHT });
		const joined = (edge: Edge) => bands.some((band) => band.edge === edge);
		return { bands, islands: islands.map((island) => (joined(edgeOf(island.spot)) ? within(island) : island)) };
	}

	const within = <T extends { x: number; y: number; width: number; height: number }>(box: T) => ({
		...box,
		x: box.x + 1,
		y: box.y + 1,
		width: box.width - 2,
		height: box.height - 2
	});
</script>

<OptionTiles title={t('settings-taskbar-presets')} {options} value={current} onchange={onselect}>
	{#snippet visual(preset)}
		{const { bands, islands } = $derived(sketch(PRESETS[preset.value]))}
		<svg class="overflow-hidden rounded-[6px]" viewBox="0 0 {WIDTH} {HEIGHT}" width={WIDTH} height={HEIGHT} aria-hidden="true">
			<rect fill="var(--control-hover)" width={WIDTH} height={HEIGHT} />
			{#each bands as { edge, x, y, width, height } (edge)}
				<rect fill="currentColor" opacity="0.45" {x} {y} {width} {height} />
			{/each}
			{#each islands as { id, x, y, width, height } (id)}
				<rect fill="currentColor" {x} {y} {width} {height} rx={Math.min(width, height) / 2.5} />
			{/each}
		</svg>
	{/snippet}
</OptionTiles>
