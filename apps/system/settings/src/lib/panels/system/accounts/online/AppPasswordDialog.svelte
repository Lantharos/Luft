<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, PasswordField, Spinner } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { Account, Service } from '#lib/bindings.js';

	interface Props {
		account: Account;
		services: Service[];
		onclose: () => void;
	}

	let { account, services, onclose }: Props = $props();

	let password = $state('');
	let saving = $state(false);
	let problem = $state('');

	async function save() {
		if (!password) {
			problem = t('settings-accounts-error-password');
			return;
		}
		saving = true;
		problem = '';
		try {
			await commands.accountsSetServices({ account: account.id, services, password });
			onclose();
		} catch (reason) {
			problem = String(reason);
		}
		saving = false;
	}
</script>

<Dialog title={t('settings-accounts-icloud-calendars')} description={t('settings-accounts-icloud-calendars.description')} {onclose}>
	<PasswordField bind:value={password} label={t('settings-accounts-app-specific-password')} showLabel autocomplete="off" onkeydown={(event: KeyboardEvent) => event.key === 'Enter' && void save()} />
	{#if problem}
		<p class="text-[12.5px] text-[var(--danger)]">{problem}</p>
	{/if}
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('settings-accounts-cancel')}</button>
		<button type="button" class="button primary" disabled={saving} onclick={save}>{#if saving}<Spinner />{/if}{t('settings-accounts-continue')}</button>
	{/snippet}
</Dialog>
