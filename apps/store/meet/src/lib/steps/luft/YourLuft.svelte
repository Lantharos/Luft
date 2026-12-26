<script lang="ts">
	import ArrowLeftRight from '@luft/symbols/icons/arrow-left-right';
	import Eraser from '@luft/symbols/icons/eraser';
	import Hourglass from '@luft/symbols/icons/hourglass';
	import PanelLeftOpen from '@luft/symbols/icons/panel-left-open';
	import Usb from '@luft/symbols/icons/usb';
	import { t } from '@luft/i18n';
	import { bytes, Choice, Dialog, Spinner } from '@luft/ui';
	import type { Blocked, Change } from '#lib/bindings.js';
	import Frame from '#lib/components/Frame.svelte';
	import Problem from '#lib/components/Problem.svelte';
	import SpaceBar from '#lib/components/SpaceBar.svelte';
	import { luft } from '#lib/state/luft.svelte.js';
	import { session } from '#lib/state/meet.svelte.js';
	import { maker } from '#lib/state/stick.svelte.js';

	const GIB = 1024 ** 3;
	const HELD: Record<Exclude<Blocked, 'busy'>, string> = {
		accounts: 'luft-resize-accounts',
		passphrase: 'luft-resize-passphrase',
		apart: 'luft-resize-apart',
		unreadable: 'luft-resize-start-first'
	};
	const PENDING: Record<Change['change'], [string, string]> = {
		grow: ['luft-pending-grow', 'luft-pending-grow-description'],
		shrink: ['luft-pending-shrink', 'luft-pending-shrink-description'],
		trim: ['luft-pending-trim', 'luft-pending-trim-description']
	};

	let restarting = $state(false);
	let removing = $state(false);
	let installed = $derived(luft.installed);
	let pending = $derived(installed?.pending ?? null);
	let held = $derived(installed?.blocked && installed.blocked !== 'busy' ? HELD[installed.blocked] : null);
	let free = $derived(installed ? installed.freeBefore + installed.freeAfter : 0);
	let resizing = $derived.by(() => {
		if (!installed) return '';
		if (installed.besideWindows) return free >= GIB ? t('luft-resize-free-description', { size: bytes(free) }) : t('luft-resize-description');
		return free >= GIB
			? t('luft-resize-drive-free-description', { size: bytes(free), drive: installed.drive })
			: t('luft-resize-drive-trim-description', { drive: installed.drive });
	});

	let description = $derived(
		!installed ? t('luft-looking') : installed.besideWindows ? t('luft-description-beside') : t('luft-description-drive', { drive: installed.drive })
	);

	function restart() {
		restarting = false;
		void luft.start();
	}

	function remove() {
		removing = false;
		void luft.remove();
	}
</script>

<Frame title={t('luft-title')} {description}>
	{#if !installed}
		<div class="flex items-center gap-3 py-2 text-[14px] text-[var(--text-soft)]">
			{#if session.failure}
				<Problem failure={session.failure} />
			{:else}
				<Spinner size={18} />{t('luft-checking')}
			{/if}
		</div>
	{:else}
		{#if installed.besideWindows}
			<SpaceBar windows={installed.windowsSize} windowsUsed={installed.windowsUsed} luft={installed.size} luftUsed={installed.allocated} />
		{/if}
		<div class="-mx-2 mt-6 flex flex-col gap-1">
			{#if pending}
				<Choice
					icon={Hourglass}
					title={t(PENDING[pending.change][0])}
					description={t(PENDING[pending.change][1])}
					onclick={() => (restarting = true)}
				/>
			{:else}
				<Choice
					icon={ArrowLeftRight}
					title={t('luft-resize-title')}
					description={held ? t(held) : resizing}
					disabled={!!held}
					onclick={() => luft.measure()}
				/>
			{/if}
			{#if installed.windowsFree >= GIB}
				<Choice
					icon={PanelLeftOpen}
					title={t('luft-windows-free-title')}
					description={t('luft-windows-free-description', { size: bytes(installed.windowsFree) })}
					onclick={() => luft.giveWindows()}
				/>
			{/if}
			{#if installed.leftovers}
				<Choice
					icon={Eraser}
					title={t('luft-leftovers-title')}
					description={t('luft-leftovers-description')}
					onclick={() => luft.cleanUp()}
				/>
			{/if}
			<Choice icon={Usb} title={t('stick-title')} description={t('ready-stick-description')} onclick={() => maker.open()} />
		</div>
		{#if session.failure}
			<div class="mt-4"><Problem failure={session.failure} /></div>
		{/if}
	{/if}
	{#snippet actions()}
		{#if installed}
			<button type="button" class="plain-button large mr-auto -ml-3" disabled={session.busy} onclick={() => (removing = true)}>{t('luft-remove')}</button>
			{#if pending}
				<button type="button" class="plain-button large" disabled={session.busy} onclick={() => luft.cancel()}>{t('luft-cancel')}</button>
			{/if}
			<button type="button" class="button large px-6" disabled={session.busy} onclick={() => (restarting = true)}>{t('luft-start')}</button>
		{/if}
	{/snippet}
</Frame>

{#if restarting}
	<Dialog title={t('meet-restart-title')} description={pending ? t('luft-restart-pending') : t('luft-restart')} onclose={() => (restarting = false)}>
		{#snippet actions()}
			<button type="button" class="button" onclick={() => (restarting = false)}>{t('meet-not-yet')}</button>
			<button type="button" class="button primary" onclick={restart}>{t('meet-restart')}</button>
		{/snippet}
	</Dialog>
{/if}

{#if removing && installed}
	<Dialog
		title={t('luft-remove-title')}
		description={installed.besideWindows
			? t('luft-remove-description', { size: bytes(installed.size) })
			: t('luft-remove-drive-description', { size: bytes(installed.size), drive: installed.drive })}
		onclose={() => (removing = false)}
	>
		{#snippet actions()}
			<button type="button" class="button" onclick={() => (removing = false)}>{t('meet-keep-it')}</button>
			<button type="button" class="button danger" onclick={remove}>{t('luft-remove-confirm')}</button>
		{/snippet}
	</Dialog>
{/if}
