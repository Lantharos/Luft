<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row } from '@luft/ui';
	import type { Account } from '#lib/bindings.js';
	import AccountDialog from './AccountDialog.svelte';

	interface Props {
		account: Account;
	}

	let { account }: Props = $props();

	let open = $state(false);

	let kind = $derived(account.config.protocol.kind === 'jmap' ? 'JMAP' : account.config.google ? t('mailman-account-google') : t('mailman-account-imap'));
</script>

<Row title={account.name || account.email} description="{account.email} · {kind}" onclick={() => (open = true)} />

{#if open}
	<AccountDialog {account} onclose={() => (open = false)} />
{/if}
