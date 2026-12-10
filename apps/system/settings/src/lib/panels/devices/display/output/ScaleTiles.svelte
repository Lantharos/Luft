<script lang="ts">
	import { t } from '@luft/i18n';
	import type { Displays } from '#lib/bindings.js';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { percent } from '#lib/format.js';
	import { mirroredScales, modeOf, setScale, type Draft, type Output } from '../config';

	const MOST = 6;

	interface Props {
		displays: Displays;
		draft: Draft;
		output: Output;
	}

	let { displays, draft, output }: Props = $props();

	let all = $derived(draft.mirrored ? mirroredScales(displays, draft) : modeOf(displays, output).scales);
	let scales = $derived(all.length > MOST ? all.filter((scale) => scale === output.scale || Math.round(scale * 100) % 25 === 0).slice(0, MOST) : all);
	let options = $derived(scales.map((scale) => ({ value: scale, label: percent(scale) })));
	let smallest = $derived(Math.min(...scales));
	let largest = $derived(Math.max(...scales));
</script>

{#if scales.length > 1}
	<OptionTiles title={t('settings-display-scale')} {options} value={output.scale} onchange={(scale) => setScale(displays, draft, output, scale)}>
		{#snippet visual(option)}
			<span class="font-semibold" style:font-size="{13 + ((option.value - smallest) / Math.max(largest - smallest, 0.01)) * 13}px">Aa</span>
		{/snippet}
	</OptionTiles>
{/if}
