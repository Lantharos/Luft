<script lang="ts">
	import ShieldAlert from '@luft/symbols/icons/shield-alert';
	import ShieldCheck from '@luft/symbols/icons/shield-check';
	import { t } from '@luft/i18n';
	import Hero from '#lib/components/tiles/Hero.svelte';
	import TintedIcon from '#lib/components/tiles/TintedIcon.svelte';
	import type { Summary } from './security/summary';

	let { summary, onsecureboot }: { summary: Summary; onsecureboot: () => void } = $props();
</script>

<Hero class="flex items-center gap-5">
	<TintedIcon icon={summary.safe ? ShieldCheck : ShieldAlert} tint={summary.safe ? 'home' : 'protection'} size={40} />
	<div class="flex min-w-0 flex-1 flex-col gap-0.5">
		<span class="truncate text-[22px] font-semibold tracking-[-0.015em]">{summary.headline}</span>
		<span class="line-clamp-2 text-[14px] text-[var(--text-muted)]">{summary.sentence}</span>
	</div>
	{#if summary.secureBoot}
		<button type="button" class="button primary flex-none" onclick={onsecureboot}>{t('settings-protection-set-up')}</button>
	{/if}
</Hero>
