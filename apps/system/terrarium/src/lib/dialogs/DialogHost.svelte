<script lang="ts">
	import { t } from '@luft/i18n';
	import { ConfirmDialog } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import { dialogs } from '#lib/state/dialogs.svelte.js';
	import { machines } from '#lib/state/machines.svelte.js';
	import NameDialog from './NameDialog.svelte';
	import NewMachineDialog from './NewMachineDialog.svelte';
	import SettingsDialog from './SettingsDialog.svelte';
	import SnapshotsDialog from './SnapshotsDialog.svelte';

	let current = $derived(dialogs.current);
</script>

{#if current?.kind === 'new'}
	<NewMachineDialog onclose={dialogs.close} />
{:else if current?.kind === 'rename'}
	{const { id, name } = $derived(current.machine)}
	<NameDialog title={t('terrarium-rename-title')} action={t('terrarium-rename-action')} {name} run={(next) => commands.change({ id, change: { name: next } })} onclose={dialogs.close} />
{:else if current?.kind === 'fork'}
	{const { id, name } = $derived(current.machine)}
	<NameDialog
		title={t('terrarium-fork-title')}
		action={t('terrarium-fork-action')}
		name={t('terrarium-fork-name', { name })}
		run={async (next) => machines.select(await commands.fork({ id, name: next }))}
		onclose={dialogs.close}
	/>
{:else if current?.kind === 'settings'}
	<SettingsDialog machine={current.machine} onclose={dialogs.close} />
{:else if current?.kind === 'snapshots'}
	<SnapshotsDialog id={current.id} onclose={dialogs.close} />
{:else if current?.kind === 'turn-off'}
	{const { id, name } = $derived(current.machine)}
	<ConfirmDialog title={t('terrarium-turn-off-title', { name })} description={t('terrarium-turn-off-detail')} action={t('terrarium-turn-off')} danger run={async () => void (await commands.stop({ id, force: true }))} onclose={dialogs.close} />
{:else if current?.kind === 'delete'}
	{const { id, name } = $derived(current.machine)}
	<ConfirmDialog title={t('terrarium-delete-title', { name })} description={t('terrarium-delete-detail')} action={t('terrarium-delete-action')} danger run={async () => void (await commands.delete({ id }))} onclose={dialogs.close} />
{:else if current?.kind === 'restore'}
	{const { machine, snapshot } = $derived(current)}
	<ConfirmDialog
		title={t('terrarium-restore-title', { name: snapshot.name })}
		description={t('terrarium-restore-detail', { name: machine.name })}
		action={t('terrarium-restore-action')}
		run={async () => void (await commands.restore({ id: machine.id, snapshot: snapshot.id }))}
		onclose={dialogs.close}
	/>
{:else if current?.kind === 'delete-snapshot'}
	{const { machine, snapshot } = $derived(current)}
	<ConfirmDialog
		title={t('terrarium-delete-snapshot-title', { name: snapshot.name })}
		description={t('terrarium-delete-snapshot-detail')}
		action={t('terrarium-delete-snapshot-action')}
		danger
		run={async () => void (await commands.deleteSnapshot({ id: machine.id, snapshot: snapshot.id }))}
		onclose={dialogs.close}
	/>
{/if}
