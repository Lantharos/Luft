<script lang="ts">
	import { t } from '@luft/i18n';
	import { ConfirmDialog } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { AuthorizedKey } from '#lib/bindings.js';
	import AddTile from '#lib/components/cards/AddTile.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import AddKeyDialog from './AddKeyDialog.svelte';
	import { keyName } from './describe';
	import KeyCard from './KeyCard.svelte';
	import type { RemoteLoginState } from './state.svelte';

	let { remote }: { remote: RemoteLoginState } = $props();

	let adding = $state(false);
	let removing = $state<AuthorizedKey | null>(null);

	async function remove(key: AuthorizedKey) {
		await commands.remoteLoginRemoveKey({ fingerprint: key.fingerprint });
		await remote.refreshKeys();
	}
</script>

<Group title={t('settings-remote-login-keys')}>
	<Dash>
		{#each remote.keys as key (key.fingerprint)}
			<KeyCard {key} onremove={() => (removing = key)} />
		{/each}
		<AddTile title={t('settings-remote-login-key-add')} span={2} onclick={() => (adding = true)} />
	</Dash>
</Group>

{#if adding}
	<AddKeyDialog refresh={remote.refreshKeys} onclose={() => (adding = false)} />
{/if}

{#if removing}
	{const key = $derived(removing)}
	<ConfirmDialog
		title={t('settings-remote-login-key-remove-title', { name: keyName(key) })}
		description={t('settings-remote-login-key-remove-description')}
		action={t('settings-protection-remove')}
		danger
		run={() => remove(key)}
		onclose={() => (removing = null)}
	/>
{/if}
