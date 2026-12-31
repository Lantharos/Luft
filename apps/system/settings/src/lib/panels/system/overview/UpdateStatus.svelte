<script lang="ts">
	import Check from '@luft/symbols/icons/check';
	import Download from '@luft/symbols/icons/download';
	import RefreshCw from '@luft/symbols/icons/refresh-cw';
	import RotateCcw from '@luft/symbols/icons/rotate-ccw';
	import { t } from '@luft/i18n';
	import { ago, bytes, Spinner } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { Release } from '#lib/bindings.js';
	import { app } from '#lib/state/app.svelte.js';
	import { updates } from '#lib/state/updates.svelte.js';
	import { building } from '../updates/activity';
	import { headline, named, subline } from '../updates/headline';
	import NotesDialog from '../updates/image/NotesDialog.svelte';
	import Progress from '../updates/image/Progress.svelte';

	let failure = $state<string | null>(null);
	let notes = $state<Release | null>(null);

	let overview = $derived(updates.overview);
	let activity = $derived(updates.activity);
	let system = $derived(overview?.system ?? null);
	let busy = $derived(activity.running !== null);
	let next = $derived(system && !system.switching ? (system.available ?? system.staged) : null);
	let needsKey = $derived(next !== null && next === system?.available && system.available.needsKey);
	let ready = $derived(next !== null && next === system?.staged);
	let moving = $derived(activity.running === 'download' || activity.running === 'switch' || activity.running === 'rollback' || activity.running === 'channel');
	let Icon = $derived(system?.returning ? RotateCcw : ready || system?.switching ? RefreshCw : next ? Download : Check);

	let detail = $derived.by(() => {
		const status = subline(overview, activity, failure);
		if (status || !next || ready) return status;
		if (needsKey) return t('settings-updates-needs-key');
		const released = next.released ? t('settings-updates-released', { when: ago(next.released) }) : null;
		const size = system?.available?.size ? t('settings-updates-download-size', { size: bytes(system.available.size) }) : null;
		return [size, released].filter(Boolean).join(' · ');
	});

	async function attempt(action: () => Promise<unknown>) {
		failure = null;
		await action().catch((reason) => (failure = String(reason)));
	}
</script>

<div class="status">
	<span class={['ring', { good: Icon === Check }]}>
		<Icon size={20} />
	</span>
	<div class="flex min-w-0 flex-col gap-0.5">
		<span class="line-clamp-2 text-[17px] font-semibold tracking-[-0.01em]">{headline(overview, activity)}</span>
		{#if detail}
			<span class="line-clamp-2 text-[13px] text-[var(--text-muted)]">{detail}</span>
		{/if}
	</div>
	{#if moving}
		<Progress {activity} />
	{/if}
	<div class="mt-auto flex flex-wrap gap-2">
		{#if system?.returning}
			<button type="button" class="button" disabled={busy} onclick={() => attempt(commands.updatesRollback)}>{named(system.current, 'settings-updates-stay', 'settings-updates-stay-unversioned')}</button>
			<button type="button" class="button primary" disabled={busy} onclick={() => attempt(commands.updatesRestart)}>{t('settings-updates-restart')}</button>
		{:else if system?.switching}
			<button type="button" class="button primary" disabled={busy} onclick={() => attempt(commands.updatesRestart)}>{t('settings-updates-restart')}</button>
		{:else if ready}
			<button type="button" class="button primary" disabled={busy} onclick={() => attempt(commands.updatesRestart)}>{t('settings-updates-restart-to-install')}</button>
		{:else if moving}
			{#if !building(activity)}
				<button type="button" class="button" onclick={() => attempt(commands.updatesCancel)}>{t('settings-updates-stop')}</button>
			{/if}
		{:else if needsKey}
			<button type="button" class="button primary" onclick={() => app.open('security/secure-boot')}>{t('settings-updates-add-key')}</button>
		{:else if next}
			<button type="button" class="button primary" disabled={busy} onclick={() => attempt(commands.updatesDownload)}>{t('settings-updates-download')}</button>
		{:else}
			<button type="button" class="button" disabled={busy} onclick={() => attempt(commands.updatesCheck)}>
				{#if activity.running === 'check'}<Spinner />{t('settings-updates-checking-button')}{:else}{t('settings-updates-check')}{/if}
			</button>
		{/if}
		{#if next?.notes}
			{const release = $derived(next)}
			<button type="button" class="plain-button" onclick={() => (notes = release)}>{t('settings-updates-see-new')}</button>
		{/if}
	</div>
</div>

{#if notes}
	<NotesDialog release={notes} onclose={() => (notes = null)} />
{/if}

<style>
	.status {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 12px;
		padding: 24px;
		background: color-mix(in oklab, var(--ink) 3%, transparent);
	}

	.ring {
		display: grid;
		width: 44px;
		height: 44px;
		place-items: center;
		border-radius: var(--radius-pill);
		color: var(--text);
		box-shadow: inset 0 0 0 2.5px var(--control-hover);
	}

	.ring.good {
		color: var(--accent);
		box-shadow: inset 0 0 0 2.5px color-mix(in oklab, var(--accent) 35%, transparent);
	}
</style>
