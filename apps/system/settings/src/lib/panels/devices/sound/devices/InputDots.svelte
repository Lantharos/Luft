<script lang="ts">
	import { t } from '@luft/i18n';

	const DOTS = 24;

	let { level }: { level: number } = $props();

	let lit = $derived(Math.round(level * DOTS));
</script>

<div class="dots" role="meter" aria-label={t('settings-sound-input-level')} aria-valuemin={0} aria-valuemax={1} aria-valuenow={level}>
	{#each { length: DOTS }, dot (dot)}
		<i class={{ lit: dot < lit }}></i>
	{/each}
</div>

<style>
	.dots {
		display: flex;
		height: 26px;
		align-items: center;
		gap: 4px;
	}

	i {
		height: 8px;
		flex: 1;
		border-radius: 4px;
		background: var(--control-hover);
		transition: background-color 90ms linear;
	}

	i.lit {
		background: var(--accent);
	}
</style>
