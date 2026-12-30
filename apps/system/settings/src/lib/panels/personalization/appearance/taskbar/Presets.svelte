<script lang="ts">
	import { t } from '@luft/i18n';
	import { PRESETS, type PresetName } from '@luft/taskbar';
	import { sketch, WIDTH, HEIGHT } from '../../../../../../adler/taskbar/sketch';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { PRESETS as NAMES } from '../../../../../../adler/taskbar/options';

	interface Props {
		current: PresetName | null;
		onselect: (preset: PresetName) => void;
	}

	let { current, onselect }: Props = $props();

	let options = $derived(NAMES.map(({ value, label }) => ({ value, label: t(label) })));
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
