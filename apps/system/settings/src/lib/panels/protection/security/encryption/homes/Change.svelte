<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, PasswordField, RecoveryKey, Spinner, TextField, WriteDownDialog, errorText } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import { generateRecoveryKey, printRecoveryKey, saveRecoveryKey } from '../../api';
	import Phrase from './Phrase.svelte';

	const TITLES = {
		fingerprint: 'settings-homes-fingerprint',
		add: 'settings-homes-add',
		reset: 'settings-homes-reset',
		retire: 'settings-homes-retire',
		request: 'settings-homes-request',
		create: 'settings-homes-create',
		remove: 'settings-homes-remove',
		replace: 'settings-homes-replace',
		reseal: 'settings-homes-reseal',
		enable: 'settings-homes-enable'
	};

	let { operation, user, recoveryRequired = false, onclose, ondone }: {
		operation: keyof typeof TITLES;
		user: string;
		recoveryRequired?: boolean;
		onclose: () => void;
		ondone: () => void;
	} = $props();

	const encoder = new TextEncoder();
	let name = $state('');
	let target = $derived(operation === 'add' ? name : user);
	let password = $state('');
	let confirmation = $state('');
	let entered = $state('');
	let generated = $state('');
	let kept = $state(false);
	let checking = $state(false);
	let handedOver = $state(false);
	let adding = $derived(operation === 'add' && !handedOver);
	let problem = $state('');
	let busy = $state(false);
	let forgetting = $state(false);
	let adminPassword = $state('');
	let ownKey = $derived(operation === 'create' || operation === 'replace' || operation === 'remove');
	let fresh = $derived(operation === 'create' || operation === 'replace' || (operation === 'add' && recoveryRequired));
	let setting = $derived(operation === 'reset' || operation === 'add');
	let needsKey = $derived(operation === 'enable' || operation === 'reseal' || operation === 'reset');
	let title = $derived(t(TITLES[operation]));
	let action = $derived(adding || (fresh && !generated) ? t('settings-homes-continue') :
		operation === 'fingerprint' ? t('settings-homes-allow-fingerprint') : title);
	let validPassword = $derived(
		[...password].length >= 8 &&
		encoder.encode(password).length < 512 &&
		!/[\r\n\0]/.test(password) &&
		password === confirmation
	);
	let ready = $derived(!busy && (generated ? kept :
		(operation !== 'add' || /^[a-z][a-z0-9_-]{0,31}$/.test(name)) &&
		(operation === 'reset' || operation === 'reseal' || Boolean(adminPassword)) &&
		(!needsKey || Boolean(entered)) &&
		(adding || !setting || validPassword)));

	async function submit(forget = false) {
		if (!ready) return;
		busy = true;
		forgetting = forget;
		problem = '';
		try {
			if (adding) {
				handedOver = true;
				return;
			}
			if (fresh && !generated) {
				generated = await generateRecoveryKey();
				return;
			}
			await commands.securityManageHome({
				operation: forget ? 'forget-fingerprint' : operation, user: target,
				password: ownKey ? adminPassword : password,
				authorization: operation === 'reseal' ? entered : ownKey ? '' : adminPassword,
				phrase: operation === 'reset' || operation === 'enable' ? entered : generated
			}, { timeoutMs: 300_000 });
			ondone();
		} catch (reason) {
			problem = errorText(reason);
		} finally {
			busy = false;
		}
	}

	function back() {
		if (!generated) {
			handedOver = false;
			password = '';
			confirmation = '';
			adminPassword = '';
		}
		generated = '';
		kept = false;
		problem = '';
	}
</script>

<Dialog {title} wide onclose={() => !busy && onclose()}>
	{#if generated}
		<p>{t('settings-homes-backup', { user: target })}</p>
		<RecoveryKey key={generated} onsave={() => saveRecoveryKey(generated)} onprint={() => printRecoveryKey(generated)} copyable={!handedOver} onkept={(verified) => { if (verified) kept = true; else checking = true; }} />
	{:else}
		{#if handedOver}
			<p>{t('settings-homes-choose-password', { user: target })}</p>
		{:else if adding}
			<p>{t('settings-homes-handover')}</p>
			<TextField bind:value={name} label={t('settings-homes-name')} showLabel />
		{:else if operation === 'remove'}
			<p>{t('settings-homes-remove-warning')}</p>
		{:else if operation === 'request'}
			<p>{t('settings-homes-request-help')}</p>
		{:else if operation === 'fingerprint'}
			<p>{t('settings-homes-fingerprint-help')}</p>
		{:else if operation === 'enable'}
			<p>{t('settings-homes-lockout')}</p>
		{:else if operation === 'retire'}
			<p>{t('settings-homes-archive', { user })}</p>
		{:else if operation === 'reset'}
			<p>{t('settings-homes-reset-warning', { user })}</p>
		{/if}
		{#if needsKey}
			<Phrase label={operation === 'reset' ? t('settings-homes-user-key', { user }) : t('settings-homes-key')} bind:phrase={entered} />
		{/if}
		{#if !handedOver && operation !== 'reset' && operation !== 'reseal'}
			<PasswordField label={t('settings-homes-password')} showLabel bind:value={adminPassword} autocomplete="current-password" />
		{/if}
		{#if setting && !adding}
			<PasswordField label={t('settings-users-password-new')} showLabel bind:value={password} autocomplete="new-password" />
			<PasswordField label={t('settings-users-password-confirm')} showLabel bind:value={confirmation} autocomplete="new-password" />
		{/if}
	{/if}
	{#if problem}<p class="text-[13px] text-[var(--danger)]">{problem}</p>{/if}
	{#snippet actions()}
		{#if generated || handedOver}
			<button type="button" class="button" disabled={busy} onclick={back}>{t('settings-navigate-back')}</button>
		{:else if operation === 'fingerprint'}
			<button type="button" class="button" disabled={!ready} onclick={() => submit(true)}>{#if busy && forgetting}<Spinner />{/if}{t('settings-homes-forget-fingerprint')}</button>
		{/if}
		<button type="button" class="button" disabled={busy} onclick={onclose}>{t('settings-users-cancel')}</button>
		<button type="button" class="button primary" disabled={!ready} onclick={() => submit()}>
			{#if busy && !forgetting}<Spinner />{/if}{action}
		</button>
	{/snippet}
</Dialog>

{#if checking}
	<WriteDownDialog checkOnly words={generated.split(' ')} onchecked={() => (kept = true)} onclose={() => (checking = false)} />
{/if}
