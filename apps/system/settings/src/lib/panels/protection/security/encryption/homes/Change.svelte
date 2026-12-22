<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, PasswordField, RecoveryKey, Spinner, TextField, errorText } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import { generateRecoveryKey, printRecoveryKey, saveRecoveryKey } from '../../api';
	import Phrase from './Phrase.svelte';

	let { operation, user, trusted = false, onclose, ondone }: {
		operation: 'fingerprint' | 'add' | 'reset' | 'retire' | 'replace' | 'reseal' | 'enable';
		user: string;
		trusted?: boolean;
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
	let problem = $state('');
	let busy = $state(false);
	let forgetting = $state(false);
	let fresh = $derived(operation === 'replace' || operation === 'add');
	let setting = $derived(operation === 'reset' || operation === 'add');
	let needsKey = $derived(operation !== 'replace' || trusted);
	let title = $derived(t(`settings-homes-${operation}`));
	let action = $derived(fresh && !generated ? t('settings-homes-continue') :
		operation === 'fingerprint' ? t('settings-homes-allow-fingerprint') : title);
	let validPassword = $derived(
		[...password].length >= 8 &&
		encoder.encode(password).length < 512 &&
		!/[\r\n\0]/.test(password) &&
		password === confirmation
	);
	let ready = $derived(!busy && (generated ? kept :
		(operation !== 'add' || /^[a-z][a-z0-9_-]{0,31}$/.test(name)) &&
		(operation !== 'replace' || Boolean(password)) &&
		(!needsKey || Boolean(entered)) &&
		(!setting || validPassword)));

	async function submit(forget = false) {
		if (!ready) return;
		busy = true;
		forgetting = forget;
		problem = '';
		try {
			if (fresh && !generated) {
				generated = await generateRecoveryKey();
				return;
			}
			await commands.securityManageHome({
				operation: forget ? 'forget-fingerprint' : operation, user: target, password,
				authorization: operation === 'reset' ? '' : entered,
				phrase: operation === 'reset' ? entered : generated
			}, { timeoutMs: 300_000 });
			ondone();
		} catch (reason) {
			problem = errorText(reason);
		} finally {
			busy = false;
		}
	}

	function back() {
		generated = '';
		kept = false;
		problem = '';
	}
</script>

<Dialog {title} wide onclose={() => !busy && onclose()}>
	{#if generated}
		<p>{t('settings-homes-backup', { user: target })}</p>
		<RecoveryKey key={generated} onsave={() => saveRecoveryKey(generated)} onprint={() => printRecoveryKey(generated)} onkept={() => (kept = true)} />
	{:else}
		{#if operation === 'add'}
			<TextField bind:value={name} label={t('settings-homes-name')} showLabel />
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
		{#if operation === 'replace'}
			<PasswordField label={t('settings-users-password-current')} showLabel bind:value={password} autocomplete="current-password" />
		{/if}
		{#if setting}
			<PasswordField label={t('settings-users-password-new')} showLabel bind:value={password} autocomplete="new-password" />
			<PasswordField label={t('settings-users-password-confirm')} showLabel bind:value={confirmation} autocomplete="new-password" />
		{/if}
	{/if}
	{#if problem}<p class="text-[13px] text-[var(--danger)]">{problem}</p>{/if}
	{#snippet actions()}
		{#if generated}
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
