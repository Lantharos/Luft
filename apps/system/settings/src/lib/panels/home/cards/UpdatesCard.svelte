<script lang="ts">
	import Check from '@luft/symbols/icons/check';
	import Download from '@luft/symbols/icons/download';
	import RefreshCw from '@luft/symbols/icons/refresh-cw';
	import { t } from '@luft/i18n';
	import { describe, fractionOf } from '#lib/panels/system/updates/activity.js';
	import { versionLabel } from '#lib/panels/system/version.js';
	import { updates } from '#lib/state/updates.svelte.js';
	import HomeCard from '../HomeCard.svelte';

	const RADIUS = 24;
	const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

	let overview = $derived(updates.overview);
	let running = $derived(describe(updates.activity));
	let fraction = $derived(fractionOf(updates.activity));
	let waiting = $derived(Boolean(overview?.system.available || overview?.system.staged));
	let version = $derived(overview?.system.current?.version);
	let title = $derived.by(() => {
		if (running) return running;
		if (waiting) return t('settings-home-update-ready');
		return overview?.checked ? t('settings-home-up-to-date') : t('settings-home-never-checked');
	});
</script>

<HomeCard icon={RefreshCw} tint="system" link="system" {title} detail={version ? versionLabel(version) : null}>
	{#snippet corner()}
		<svg width="54" height="54" viewBox="0 0 54 54" fill="none" class="text-[var(--accent)]" aria-hidden="true">
			<circle cx="27" cy="27" r={RADIUS} stroke="currentColor" stroke-width="4" opacity=".22" />
			{#if running}
				<circle
					cx="27"
					cy="27"
					r={RADIUS}
					stroke="currentColor"
					stroke-width="4"
					stroke-linecap="round"
					stroke-dasharray={CIRCUMFERENCE}
					stroke-dashoffset={CIRCUMFERENCE * (1 - (fraction ?? 0))}
					transform="rotate(-90 27 27)"
				/>
			{/if}
		</svg>
		{#if !running && (waiting || overview?.checked)}
			{@const Glyph = waiting ? Download : Check}
			<Glyph size={24} class="absolute inset-0 m-auto text-[var(--accent)]" />
		{/if}
	{/snippet}
</HomeCard>
