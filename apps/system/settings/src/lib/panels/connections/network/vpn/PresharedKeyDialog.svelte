<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, errorText, PasswordField, Spinner } from '@luft/ui';
	import { waitForPerson } from '@luft/network';
	import { commands } from '#lib/bindings.js';

	interface Props {
		connection: string;
		onclose: () => void;
	}

	let { connection, onclose }: Props = $props();

	const KEY_LENGTH = 44;

	let key = $state('');
	let busy = $state(false);
	let problem = $state('');

	let complete = $derived(key.trim().length === KEY_LENGTH);
	let error = $derived(key.trim() && !complete ? t('settings-network-wireguard-error-preshared-key') : undefined);

	async function submit() {
		if (!complete || busy) return;
		busy = true;
		problem = '';
		try {
			await commands.networkWireguardPresharedKey({ path: connection, key: key.trim() }, waitForPerson);
			onclose();
		} catch (reason) {
			problem = errorText(reason);
			busy = false;
		}
	}
</script>

<Dialog title={t('settings-network-wireguard-preshared-key')} description={t('settings-network-wireguard-preshared-key-dialog')} {onclose}>
	<PasswordField label={t('settings-network-wireguard-preshared-key')} bind:value={key} {error} />
	{#if problem}
		<p class="text-[13px] text-[var(--danger)]">{problem}</p>
	{/if}
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('settings-network-cancel')}</button>
		<button type="button" class="button primary" disabled={!complete || busy} onclick={submit}>{#if busy}<Spinner />{/if}{t('settings-network-save')}</button>
	{/snippet}
</Dialog>
