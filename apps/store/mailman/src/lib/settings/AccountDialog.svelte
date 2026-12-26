<script lang="ts">
	import { t } from '@luft/i18n';
	import { ConfirmDialog, Dialog, TextField } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { Account } from '#lib/bindings.js';
	import { mail } from '#lib/mail/mail.svelte.js';
	import { toasts } from '#lib/shell/toasts.svelte.js';
	import Identities from './Identities.svelte';

	interface Props {
		account: Account;
		onclose: () => void;
	}

	let { account, onclose }: Props = $props();

	let name = $derived(account.name);
	let removing = $state(false);

	async function rename() {
		const renamed = name.trim() || account.email;
		if (renamed === account.name) return;
		await commands.renameAccount({ id: account.id, name: renamed });
		await mail.reloadAccounts();
	}

	function done() {
		void rename();
		onclose();
	}

	async function remove() {
		await commands.removeAccount({ id: account.id });
		toasts.show(t('mailman-account-removed', { email: account.email }));
		await mail.reloadAccounts();
	}
</script>

<Dialog title={account.email} onclose={done}>
	<div class="flex flex-col gap-4">
		<TextField bind:value={name} label={t('mailman-account-name')} showLabel onkeydown={(event) => event.key === 'Enter' && done()} />
		<Identities {account} />
	</div>
	{#snippet actions()}
		<button type="button" class="button danger mr-auto" onclick={() => (removing = true)}>{t('mailman-account-remove')}</button>
		<button type="button" class="button primary" onclick={done}>{t('mailman-settings-done')}</button>
	{/snippet}
</Dialog>

{#if removing}
	<ConfirmDialog
		title={t('mailman-account-remove-title', { email: account.email })}
		description={t('mailman-account-remove-description')}
		action={t('mailman-account-remove')}
		danger
		run={remove}
		onclose={() => (removing = false)}
	/>
{/if}
