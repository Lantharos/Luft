<script lang="ts">
	import { t } from '@luft/i18n';
	import { bytes, Dialog, errorText, ProgressBar, Spinner } from '@luft/ui';
	import { commands, events } from '#lib/bindings.js';
	import type { Drive, LuftGift } from '#lib/bindings.js';
	import { CANCELLED, WAIT } from '#lib/bridge/index.js';
	import { KeyRequest } from '#lib/encryption.svelte.js';
	import { luftSize } from '#lib/luft.js';
	import { dialogs } from '../dialogs.svelte';
	import KeyPrompt from '../encryption/KeyPrompt.svelte';

	interface Props {
		drive: Drive;
		offset: number;
		size: number;
		onclose: () => void;
	}

	let { drive, offset, size, onclose }: Props = $props();

	type Phase = 'loading' | 'confirm' | 'working' | 'key' | 'grown' | 'failed';

	const request = new KeyRequest(true);

	let phase = $state<Phase>('loading');
	let gift = $state.raw<LuftGift | null>(null);
	let moved = $state<{ copied: number; total: number } | null>(null);
	let grown = $state(0);
	let error = $state('');

	let title = $derived.by(() => {
		if (phase === 'grown') return t('disks-give-grown', { size: bytes(grown) });
		if (phase === 'failed') return t('disks-give-failed');
		if (gift?.kind === 'refused') return t('disks-give-refused');
		return t('disks-give-title', { size: bytes(size) });
	});

	let moving = $derived.by(() => {
		if (gift?.kind !== 'move-first') return '';
		return `${t('disks-give-move-first', { name: gift.name, size: bytes(gift.size) })} ${t('disks-give-move-first-keep-on', { name: gift.name })}`;
	});

	$effect(() => {
		void commands
			.disksLuftGift({ offset }, WAIT)
			.then((preview) => {
				gift = preview;
				phase = 'confirm';
			})
			.catch((caught) => {
				error = errorText(caught);
				phase = 'failed';
			});
	});

	async function give() {
		phase = 'working';
		error = '';
		const stop = events.disksPlan((progress) => (moved = progress));
		try {
			const given = await commands.disksGiveLuft({ offset }, WAIT);
			if (given.kind === 'grown') {
				grown = given.bytes;
				phase = 'grown';
			} else {
				request.asking = true;
				phase = 'key';
			}
		} catch (caught) {
			const message = errorText(caught);
			if (message === CANCELLED && !moved) {
				phase = 'confirm';
			} else {
				error = message === CANCELLED ? t('disks-admin-needed') : message;
				phase = 'failed';
			}
		} finally {
			stop();
			moved = null;
		}
	}

	async function unlockAndGrow() {
		phase = 'working';
		try {
			let gained = 0;
			const done = await request.run(async (unlock) => {
				const outcome = await commands.disksGrowSystem({ unlock }, WAIT);
				if (outcome.done !== undefined) gained = outcome.done;
				return outcome;
			});
			grown = gained;
			phase = done ? 'grown' : 'key';
		} catch (caught) {
			const message = errorText(caught);
			if (message !== CANCELLED) request.error = message;
			phase = 'key';
		}
	}

	function makePartition() {
		dialogs.open({ kind: 'create', drive, offset, size });
	}

	function close() {
		if (phase !== 'working') onclose();
	}
</script>

<Dialog {title} wide onclose={close}>
	{#if phase === 'loading'}
		<div class="flex items-center gap-3 text-[13.5px] text-[var(--text-muted)]"><Spinner />{t('disks-give-loading')}</div>
	{:else if phase === 'confirm' && gift?.kind === 'refused'}
		<p class="text-[13.5px] leading-relaxed">{gift.reason}</p>
	{:else if phase === 'confirm'}
		{#if moving}
			<p class="text-[13.5px] leading-relaxed">{moving}</p>
		{/if}
		<p class="text-[13.5px] leading-relaxed">{t('disks-give-now')}</p>
	{:else if phase === 'working' && moved}
		<div class="flex flex-col gap-2">
			<ProgressBar fraction={moved.total ? moved.copied / moved.total : null} label={t('disks-give-moving')} />
			<p class="text-[13px] text-[var(--text-muted)]">{t('disks-give-copied', { copied: bytes(moved.copied), total: bytes(moved.total) })}</p>
		</div>
	{:else if phase === 'working'}
		<p class="text-[13px] text-[var(--text-muted)]">{t('disks-keep-on')}</p>
	{:else if phase === 'key'}
		<p class="text-[13.5px] leading-relaxed">{t('disks-give-key')}</p>
		<KeyPrompt {request} onsubmit={unlockAndGrow} />
	{:else if phase === 'grown'}
		<p class="text-[13.5px] leading-relaxed">{t('disks-give-has', { size: bytes(luftSize(drive)) })}</p>
	{:else if phase === 'failed'}
		<p class="text-[13px] leading-relaxed text-[var(--danger)]">{error}</p>
	{/if}

	{#snippet actions()}
		{#if phase === 'confirm' && gift?.kind === 'refused'}
			<button type="button" class="button" onclick={makePartition}>{t('disks-make-partition')}</button>
			<button type="button" class="button primary" onclick={onclose}>{t('disks-close')}</button>
		{:else if phase === 'confirm' || phase === 'loading'}
			<button type="button" class="button" onclick={onclose}>{t('disks-cancel')}</button>
			<button type="button" class="button primary" disabled={phase === 'loading'} onclick={give}>{t('disks-give-action')}</button>
		{:else if phase === 'working'}
			<button type="button" class="button" disabled>{#if !moved}<Spinner />{/if}{moved ? t('disks-give-working-moving') : t('disks-give-working')}</button>
		{:else if phase === 'key'}
			<button type="button" class="button" onclick={onclose}>{t('disks-later')}</button>
			<button type="button" class="button primary" disabled={!request.key} onclick={unlockAndGrow}>{t('disks-give-action')}</button>
		{:else}
			<button type="button" class="button primary" onclick={onclose}>{t('disks-done')}</button>
		{/if}
	{/snippet}
</Dialog>
