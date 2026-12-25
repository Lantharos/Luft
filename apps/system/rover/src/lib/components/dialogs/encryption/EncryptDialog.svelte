<script lang="ts">
	import Plus from '@luft/symbols/icons/plus';
	import { t } from '@luft/i18n';
	import { Dialog } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { FileEntry, SecurityKey } from '#lib/bindings.js';
	import { dialogs } from '#lib/features/dialogs.svelte.js';
	import { LONG_WORK } from '#lib/features/encryption.svelte.js';
	import AddKeyDialog from './AddKeyDialog.svelte';
	import KeyList from './KeyList.svelte';
	import NewPassword from './NewPassword.svelte';

	interface Props {
		entries: FileEntry[];
		notify: (caught: unknown) => void;
		onclose: () => void;
	}

	let { entries, notify, onclose }: Props = $props();

	let password = $state('');
	let passwordReady = $state(false);
	let keys = $state<SecurityKey[]>([]);
	let adding = $state(false);
	let ready = $derived(passwordReady || (password === '' && keys.length > 0));

	async function encrypt() {
		if (!ready) return;
		const request = { paths: entries.map((entry) => entry.path), password: password || null, keys: $state.snapshot(keys) };
		onclose();
		await commands.encryptItems(request, LONG_WORK).then((key) => key && dialogs.recoveryKey(key, request.paths), notify);
	}
</script>

<Dialog title={entries.length === 1 ? t('rover-encrypt-title-one', { name: entries[0].name }) : t('rover-encrypt-title', { count: entries.length })} {onclose}>
	<NewPassword bind:password bind:ready={passwordReady} onsubmit={encrypt} />
	<KeyList {keys} onremove={(removed) => (keys = keys.filter((key) => key !== removed))} />
	<button type="button" class="plain-button self-start" onclick={() => (adding = true)}><Plus size={16} />{t('rover-encrypt-add-key')}</button>
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('rover-cancel')}</button>
		<button type="button" class="button primary" disabled={!ready} onclick={encrypt}>{t('rover-encrypt')}</button>
	{/snippet}
</Dialog>

{#if adding}
	<AddKeyDialog
		onadded={(key) => {
			keys = [...keys.filter((known) => known.credential !== key.credential), key];
			adding = false;
		}}
		onclose={() => (adding = false)}
	/>
{/if}
