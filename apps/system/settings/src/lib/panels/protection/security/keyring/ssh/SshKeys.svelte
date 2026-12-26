<script lang="ts">
	import { t } from '@luft/i18n';
	import { ConfirmDialog, errorText } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { Ssh, SshKey } from '#lib/bindings.js';
	import AddTile from '#lib/components/cards/AddTile.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import { copy } from '#lib/components/values/clipboard.svelte.js';
	import CopyField from '#lib/components/values/CopyField.svelte';
	import { Runner } from '../runner.svelte';
	import AddKeyDialog from './AddKeyDialog.svelte';
	import SshKeyCard from './SshKeyCard.svelte';

	let { ssh, refresh }: { ssh: Ssh; refresh: () => Promise<void> } = $props();

	const runner = new Runner(() => refresh());

	let adding = $state(false);
	let removing = $state<SshKey | null>(null);

	let sorted = $derived([...ssh.keys].sort((a, b) => b.added - a.added));
	let environment = $derived(`export SSH_AUTH_SOCK=${ssh.socket}`);

	const label = (key: SshKey) => key.name || t('settings-passwords-ssh-unnamed');

	async function copyPublic(key: SshKey) {
		runner.error = '';
		try {
			await copy(await commands.keyringSshPublicKey({ fingerprint: key.fingerprint }));
		} catch (reason) {
			runner.error = errorText(reason);
		}
	}

	async function remove(key: SshKey) {
		await commands.keyringSshRemove({ fingerprint: key.fingerprint });
		await refresh();
	}
</script>

<Group title={t('settings-passwords-ssh')}>
	<Dash>
		{#each sorted as key (key.fingerprint)}
			<SshKeyCard
				{key}
				label={label(key)}
				busy={runner.busy}
				onload={() => runner.run(() => commands.keyringSshLoad({ fingerprint: key.fingerprint }))}
				oncopy={() => copyPublic(key)}
				onremove={() => (removing = key)}
				onconfirm={(confirm) => runner.run(() => commands.keyringSshConfirm({ fingerprint: key.fingerprint, confirm }))}
			/>
		{/each}
		<AddTile title={t('settings-passwords-ssh-add-row')} span={sorted.length % 2 ? 3 : 2} onclick={() => (adding = true)} />
	</Dash>
	{#if ssh.socket}
		<CopyField text={environment} />
	{/if}
</Group>

{#if runner.error}
	<p class="-mt-4 px-2 text-[13px] text-[var(--danger)]">{runner.error}</p>
{/if}

{#if adding}
	<AddKeyDialog chipKeys={ssh.chipKeys} {refresh} onclose={() => (adding = false)} />
{/if}

{#if removing}
	{const key = $derived(removing)}
	<ConfirmDialog
		title={t('settings-passwords-ssh-remove-title', { name: label(key) })}
		description={key.chip ? t('settings-passwords-ssh-remove-chip') : t('settings-passwords-ssh-remove-description')}
		action={t('settings-protection-remove')}
		danger
		run={() => remove(key)}
		onclose={() => (removing = null)}
	/>
{/if}
