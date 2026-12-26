<script lang="ts">
	import { t } from '@luft/i18n';
	import { edgeOf, isVerticalEdge, layIslands, PRESETS, type Arrangement, type PresetName } from '@luft/ui/taskbar';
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
	const THICKNESS = 5;
	const MARGIN = 3;
	const LENGTHS: Record<string, number> = { gust: 5, dock: 22, tray: 3, status: 7, clock: 6 };

	function sketch(arrangement: Arrangement, joined: boolean) {
		const length = (elements: string[]) => elements.reduce((sum, element) => sum + LENGTHS[element], 0);
		const margin = joined ? 0 : MARGIN;
		const islands = layIslands(
			arrangement.map(({ spot, elements }) => ({ spot, length: length(elements) })),
			{ width: WIDTH, height: HEIGHT, thickness: THICKNESS, margin, rightToLeft: false }
		);
		const bar = joined ? islands.find((island) => island.spot === arrangement[0].spot) : null;
		return { islands, bar: bar && (isVerticalEdge(edgeOf(bar.spot)) ? { x: bar.x, y: 0, width: THICKNESS, height: HEIGHT } : { x: 0, y: bar.y, width: WIDTH, height: THICKNESS }) };
	}
</script>

<OptionTiles title={t('settings-taskbar-presets')} {options} value={current} onchange={onselect}>
	{#snippet visual(preset)}
		{const { arrangement, style } = $derived(PRESETS[preset.value])}
		{const { islands, bar } = $derived(sketch(arrangement, style === 'bar'))}
		<svg viewBox="0 0 {WIDTH} {HEIGHT}" width={WIDTH} height={HEIGHT} aria-hidden="true">
			<rect fill="var(--control-hover)" width={WIDTH} height={HEIGHT} rx="6" />
			{#if bar}
				<rect fill="currentColor" x={bar.x} y={bar.y} width={bar.width} height={bar.height} />
			{:else}
				{#each islands as island (island.spot)}
					<rect fill="currentColor" x={island.x} y={island.y} width={island.width} height={island.height} rx="2.5" />
				{/each}
			{/if}
		</svg>
	{/snippet}
</OptionTiles>
