<script lang="ts">
	import { t } from '@luft/i18n';
	import { bytes, Dialog, Spinner, TextField } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { Account, Drive, Service } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import Meter from '#lib/components/cards/Meter.svelte';
	import { remove } from './api';
	import AppPasswordDialog from './AppPasswordDialog.svelte';
	import { provider } from './providers';
	import ServicesChoice from './ServicesChoice.svelte';

	interface Props {
		account: Account;
		drive: Drive | undefined;
		onsigninagain: () => void;
	}

	let { account, drive, onsigninagain }: Props = $props();

	let open = $state(false);
	let name = $derived(account.name);
	let confirming = $state(false);
	let removing = $state(false);
	let unsynced = $state(false);
	let problem = $state('');
	let askingPassword = $state<Service[] | null>(null);

	let info = $derived(provider(account.provider));
	let signInAgain = $derived(account.standing.kind === 'signInAgain');
	let files = $derived(account.services.includes('files'));
	let folder = $derived(drive?.path.replace(/^\/(home|var\/home)\/[^/]+/, '~') ?? `~/Cloud/${account.name}`);

	function status() {
		if (account.standing.kind === 'signInAgain') return t('settings-accounts-sign-in-again-needed');
		if (!drive) return '';
		if (drive.paused === 'metered') return t('settings-accounts-paused-metered');
		if (drive.paused === 'battery') return t('settings-accounts-paused-battery');
		switch (drive.state) {
			case 'connecting':
				return t('settings-accounts-connecting');
			case 'offline':
				return drive.kept.length ? t('settings-accounts-offline-kept') : t('settings-accounts-offline');
			case 'problem':
				return drive.problem ?? t('settings-accounts-not-connected');
			default:
				return drive.syncing ? t('settings-accounts-syncing', { count: drive.syncing }) : '';
		}
	}

	async function saveName() {
		const wanted = name.trim();
		if (!wanted || wanted === account.name) return;
		problem = '';
		await commands.accountsRename({ account: account.id, name: wanted }).catch((reason) => (problem = String(reason)));
	}

	function close() {
		void saveName();
		open = false;
		confirming = false;
		unsynced = false;
	}

	async function use(services: Service[]) {
		if (account.provider === 'icloud' && services.includes('calendars') && !account.services.includes('calendars')) {
			askingPassword = services;
			return;
		}
		problem = '';
		await commands.accountsSetServices({ account: account.id, services, password: '' }).catch((reason) => (problem = String(reason)));
	}

	async function forget() {
		removing = true;
		problem = '';
		try {
			unsynced = (await remove(account.id, unsynced)) === 'mayLoseFiles';
		} catch (reason) {
			problem = String(reason);
		}
		removing = false;
	}
</script>

<Card title={account.name} icon={info.icon} span={2} alert={signInAgain} onclick={() => (open = true)}>
	{#snippet action()}
		{#if drive?.state === 'connecting' && !removing}<Spinner />{/if}
	{/snippet}
	<div class="flex min-w-0 flex-col">
		<span class="truncate text-[14px] select-text">{account.user}</span>
		<span class="truncate text-[12.5px] text-[var(--text-muted)]">{status() || info.name}</span>
	</div>
	{#if drive?.usage}
		<Meter level={drive.usage.used / drive.usage.total} />
	{/if}
</Card>

{#if open}
	<Dialog title={account.name} wide onclose={close}>
		{#if account.standing.kind === 'signInAgain'}
			<p class="text-[13px] leading-relaxed text-[var(--danger)]">{account.standing.reason}</p>
		{/if}
		<TextField bind:value={name} label={t('settings-accounts-name')} showLabel onkeydown={(event) => event.key === 'Enter' && void saveName()} />
		{#if info.services.length > 1}
			<ServicesChoice offered={info.services} chosen={account.services} onchange={use} />
		{/if}
		<dl class="details">
			{#if files}
				<dt>{t('settings-accounts-folder')}</dt>
				<dd class="select-text">{folder}</dd>
			{/if}
			{#if account.server}
				<dt>{t('settings-accounts-server')}</dt>
				<dd class="select-text">{account.server}</dd>
			{/if}
			{#if drive?.usage}
				<dt>{t('settings-accounts-storage')}</dt>
				<dd>{t('settings-accounts-storage-used', { used: bytes(drive.usage.used), total: bytes(drive.usage.total) })}</dd>
			{/if}
			{#if files}
				<dt>{t('settings-accounts-on-device')}</dt>
				<dd>{drive?.kept.length ? t('settings-accounts-kept', { count: drive.kept.length }) : t('settings-accounts-on-demand')}</dd>
			{/if}
		</dl>
		{#if problem}
			<p class="text-[12.5px] text-[var(--danger)]">{problem}</p>
		{/if}
		{#if confirming}
			<p class="text-[12.5px] text-[var(--text-muted)]">{t(files ? 'settings-accounts-remove-note' : 'settings-accounts-remove-calendars-note', { provider: info.name })}</p>
		{/if}
		{#snippet actions()}
			{#if signInAgain}
				<button type="button" class="button primary mr-auto" onclick={onsigninagain}>{t('settings-accounts-sign-in-again')}</button>
			{/if}
			{#if confirming}
				<button type="button" class="button" onclick={() => (confirming = false)}>{t('settings-accounts-keep')}</button>
				<button type="button" class="button danger" disabled={removing} onclick={forget}>
					{#if removing}<Spinner />{/if}{removing ? t('settings-accounts-removing') : t('settings-accounts-remove-confirm')}
				</button>
			{:else}
				<button type="button" class="button danger" onclick={() => (confirming = true)}>{t('settings-accounts-remove')}</button>
				<button type="button" class="button primary" onclick={close}>{t('settings-more-done')}</button>
			{/if}
		{/snippet}
	</Dialog>
{/if}

{#if askingPassword}
	<AppPasswordDialog {account} services={askingPassword} onclose={() => (askingPassword = null)} />
{/if}

{#if unsynced}
	<Dialog title={t('settings-accounts-unsynced-title')} description={t('settings-accounts-unsynced-description', { name: account.name })} onclose={() => !removing && (unsynced = false)}>
		{#snippet actions()}
			<button type="button" class="button" disabled={removing} onclick={() => (unsynced = false)}>{t('settings-accounts-keep')}</button>
			<button type="button" class="button danger" disabled={removing} onclick={forget}>{#if removing}<Spinner />{/if}{t('settings-accounts-unsynced-remove')}</button>
		{/snippet}
	</Dialog>
{/if}

<style>
	.details {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 6px 16px;
		font-size: 13px;
	}

	.details dt {
		color: var(--text-muted);
	}

	.details dd {
		min-width: 0;
		overflow-wrap: anywhere;
		color: var(--text-soft);
	}
</style>
