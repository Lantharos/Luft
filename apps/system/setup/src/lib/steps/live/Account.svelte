<script lang="ts">
	import { t } from '@luft/i18n';
	import { Checkbox, Dialog, PasswordField, Spinner, TextField, WriteDownDialog } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import KeyBackup from '#lib/components/trust/KeyBackup.svelte';
	import StepFrame from '#lib/components/StepFrame.svelte';
	import { flow } from '#lib/state/flow.svelte.js';
	import { install } from '#lib/state/install.svelte.js';

	const USER_NAME = /^[a-z_][a-z0-9_-]{0,31}$/;
	const HOSTNAME = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

	let kept = install.replacing?.owner ?? null;
	let fullName = $state(install.fullName || (kept?.fullName ?? install.movingBox?.fullName ?? ''));
	let userName = $state(install.user || (kept?.name ?? ''));
	let editedUserName = $state(!!(install.user || kept));
	let hostname = $state(install.hostname);
	let editedHostname = $state(!!install.hostname);
	let password = $state('');
	let repeated = $state('');
	let recovery = $state(false);
	let phrase = $state('');
	let keptKey = $state(false);
	let checking = $state(false);
	let saving = $state(false);
	let problem = $state('');

	let suggested = $derived(
		fullName
			.trim()
			.split(/\s+/)[0]
			.normalize('NFD')
			.replace(/[^\p{ASCII}]/gu, '')
			.toLowerCase()
			.replace(/[^a-z0-9_-]/g, '')
			.replace(/^[^a-z_]+/, '')
	);
	$effect(() => {
		if (!editedUserName) userName = suggested;
	});
	$effect(() => {
		if (!editedHostname) hostname = userName ? install.suggestHostname(userName) : '';
	});

	let nameError = $derived(userName && !USER_NAME.test(userName) ? t('setup-account-user-name-invalid') : '');
	let hostnameError = $derived(hostname && !HOSTNAME.test(hostname) ? t('setup-account-computer-name-invalid') : '');
	let fullNameError = $derived(/[:,\n]/.test(fullName) ? t('setup-account-full-name-invalid') : '');
	let repeatError = $derived(repeated && repeated !== password ? t('setup-account-mismatch') : '');
	let privateHome = $derived(!install.replacing);
	let restarting = $state(false);
	let lengthError = $derived(privateHome && password && ([...password].length < 8 || new TextEncoder().encode(password).length >= 512) ? t('setup-account-length') : '');
	let named = $derived(Boolean(kept || (fullName.trim() && userName && !nameError && !fullNameError && hostname && !hostnameError)));
	let ready = $derived(named && !lengthError && Boolean(password) && repeated === password);

	function cancelKey() {
		if (saving) return;
		phrase = '';
		keptKey = false;
		checking = false;
		problem = '';
	}

	async function submit(event?: SubmitEvent) {
		event?.preventDefault();
		if (!ready || saving) return;
		saving = true;
		problem = '';
		try {
			if (privateHome && (install.recoveryRequired || recovery) && !phrase) {
				phrase = await commands.trustRecoveryKey();
				return;
			}
			if (phrase && !keptKey) return;
			await install.createAccount(userName, fullName.trim(), password, hostname, phrase);
			if (flow.phase === 'unclaimed') restarting = true;
			else flow.next();
		} catch (error) {
			problem = String(error);
		} finally {
			saving = restarting;
		}
	}
</script>

<form class="contents" onsubmit={submit}>
	<StepFrame title={kept ? t('setup-account-password-title', { name: kept.fullName || kept.name }) : t('setup-account-title')} description={t(privateHome ? 'setup-account-encrypted' : 'setup-account-description')} hideBack={saving}>
		<div class="grid max-w-[520px] gap-2">
			{#if !kept}
				<TextField bind:value={fullName} label={t('setup-account-full-name')} showLabel placeholder={t('setup-account-full-name-example')} autocomplete="name" error={fullNameError} live />
				<div class="grid grid-cols-2 gap-3">
					<TextField bind:value={userName} label={t('setup-account-user-name')} showLabel error={nameError} live onkeydown={() => (editedUserName = true)} />
					<TextField bind:value={hostname} label={t('setup-account-computer-name')} showLabel error={hostnameError} live onkeydown={() => (editedHostname = true)} />
				</div>
			{/if}
			<PasswordField bind:value={password} label={t('setup-account-password')} error={lengthError} showLabel autocomplete="new-password" />
			<PasswordField bind:value={repeated} label={t('setup-account-repeat')} showLabel autocomplete="new-password" error={repeatError} live />
		</div>
		{#if privateHome && !install.recoveryRequired}
			<div class="mt-2">
				<Checkbox checked={recovery} label={t('setup-account-recovery')} disabled={saving} onchange={(checked) => (recovery = checked)}>{t('setup-account-recovery')}</Checkbox>
				{#if !recovery}
					<p class="text-[13px] text-[var(--text-muted)]">{t('setup-account-recovery-warning')}</p>
				{/if}
			</div>
		{/if}
		{#if problem && !phrase}
			<p class="text-[13.5px] text-[var(--danger)]">{problem}</p>
		{/if}
		{#snippet actions()}
			<button type="submit" class="button primary large px-6" disabled={!ready || saving}>{#if saving}<Spinner />{/if}{t(!saving ? 'setup-continue' : flow.phase === 'unclaimed' ? 'setup-protect-claiming' : 'setup-saving')}</button>
		{/snippet}
	</StepFrame>
</form>

{#if phrase}
	<Dialog wide title={t('setup-account-recovery')} onclose={cancelKey}>
		<p>{t('setup-protect-keep-safe')}</p>
		<KeyBackup key={phrase} onkept={(verified) => { if (verified) keptKey = true; else checking = true; }} />
		{#if problem}<p class="text-[var(--danger)]">{problem}</p>{/if}
		{#snippet actions()}
			<button type="button" class="button" disabled={saving} onclick={cancelKey}>{t('setup-back')}</button>
			<button type="button" class="button primary" disabled={!keptKey || saving} onclick={() => submit()}>{#if saving}<Spinner />{/if}{t('setup-continue')}</button>
		{/snippet}
	</Dialog>
{/if}

{#if checking}
	<WriteDownDialog checkOnly words={phrase.split(' ')} onchecked={() => (keptKey = true)} onclose={() => (checking = false)} />
{/if}
