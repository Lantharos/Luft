<script lang="ts">
	import Volume2 from '@luft/symbols/icons/volume-2';
	import VolumeX from '@luft/symbols/icons/volume-x';
	import { t } from '@luft/i18n';
	import type { DeviceView } from '#lib/bindings.js';
	import { percent } from '#lib/format.js';
	import HomeCard from '../HomeCard.svelte';

	const STEPS = 7;

	let { output }: { output: DeviceView } = $props();

	let lit = $derived(output.muted ? 0 : Math.ceil(Math.min(output.volume, 1) * STEPS));
</script>

<HomeCard
	icon={output.muted ? VolumeX : Volume2}
	tint="devices"
	link="sound"
	title={output.description}
	detail={output.muted ? t('settings-home-muted') : t('settings-home-volume', { volume: percent(output.volume) })}
>
	{#snippet corner()}
		<span class="flex h-[46px] items-end gap-[3px]" aria-hidden="true">
			{#each { length: STEPS }, step (step)}
				<i class="w-[6px] rounded-[3px]" style:height="{12 + step * 5.6}px" style:background={step < lit ? 'var(--accent)' : 'var(--control-hover)'}></i>
			{/each}
		</span>
	{/snippet}
</HomeCard>
