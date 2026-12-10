<script lang="ts">
	import { t } from '@luft/i18n';
	import type { Displays } from '#lib/bindings.js';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { orientations, reshape, type Draft, type Output } from '../config';

	const ANGLES: Record<number, number> = { 0: 0, 1: 90, 2: 180, 3: -90 };

	interface Props {
		displays: Displays;
		draft: Draft;
		output: Output;
	}

	let { displays, draft, output }: Props = $props();

	function setOrientation(transform: number) {
		for (const target of draft.mirrored ? draft.outputs : [output]) {
			reshape(displays, draft, target, (changed) => (changed.transform = transform));
		}
	}
</script>

<OptionTiles title={t('settings-display-orientation')} options={orientations()} value={output.transform} onchange={setOrientation}>
	{#snippet visual(option)}
		<span class="screen" style:rotate="{ANGLES[option.value]}deg"><i></i></span>
	{/snippet}
</OptionTiles>

<style>
	.screen {
		position: relative;
		display: block;
		width: 40px;
		height: 26px;
		border-radius: 5px;
		box-shadow: inset 0 0 0 2px currentColor;
	}

	i {
		position: absolute;
		top: 5px;
		right: 8px;
		left: 8px;
		height: 3px;
		border-radius: 2px;
		background: currentColor;
	}
</style>
