<script lang="ts">
	import { onMount } from 'svelte';
	import { appWindow } from '@lantharos/sabine';
	import { t } from '@luft/i18n';
	import { Dialog, RecoveryKeyDialog } from '@luft/ui';
	import { commands, events } from '#lib/bindings.js';
	import type { FileEntry } from '#lib/bindings.js';
	import type { FileManager } from '#lib/file-manager/manager.svelte.js';
	import type { TrashCounter } from '#lib/file-manager/places/places.svelte.js';
	import { dialogs } from '#lib/features/dialogs.svelte.js';
	import { folderLooks } from '#lib/features/looks/looks.svelte.js';
	import { folderCounts } from '#lib/features/onscreen/folder-counts.svelte.js';
	import { history } from '#lib/features/history.svelte.js';
	import { search } from '#lib/features/search.svelte.js';
	import { thumbnailSize, thumbnails } from '#lib/features/onscreen/thumbnails.svelte.js';
	import { settings } from '#lib/state/settings.svelte.js';
	import { googleSignIn } from '#lib/features/google-sign-in.svelte.js';
	import CompressDialog from './archive/CompressDialog.svelte';
	import GoogleSignInDialog from './cloud/GoogleSignInDialog.svelte';
	import ChangeLockDialog from './encryption/ChangeLockDialog.svelte';
	import EncryptDialog from './encryption/EncryptDialog.svelte';
	import MyKeyDialog from './encryption/MyKeyDialog.svelte';
	import ShareDialog from './encryption/ShareDialog.svelte';
	import UnlockDialog from './encryption/UnlockDialog.svelte';
	import FolderLookDialog from './look/FolderLookDialog.svelte';
	import DeleteForeverDialog from './trash/DeleteForeverDialog.svelte';
	import EmptyTrashDialog from './trash/EmptyTrashDialog.svelte';
	import AskDialog from './network/AskDialog.svelte';
	import ConnectDialog from './network/ConnectDialog.svelte';
	import ConflictDialog from './conflict/ConflictDialog.svelte';
	import OpenInDialog from './properties/OpenInDialog.svelte';
	import PropertiesDialog from './properties/PropertiesDialog.svelte';
	import BatchRenameDialog from './rename/BatchRenameDialog.svelte';
	import SearchDialog from './search/SearchDialog.svelte';
	import UndoToast from './UndoToast.svelte';

	interface Props {
		manager: FileManager;
		trash: TrashCounter;
	}

	let { manager, trash }: Props = $props();

	const LIST_ICON_PIXELS = 32;

	let keyBeside = $state(false);
	let conflicted = $derived(manager.operations.find((operation) => operation.conflict));
	let dialog = $derived(dialogs.current);
	let pixels = $derived((manager.viewMode === 'grid' ? settings.value.gridSize : LIST_ICON_PIXELS) * window.devicePixelRatio);

	onMount(() => {
		const unsubscribe = [
			events.roverHistory(history.receive),
			events.roverThumbnails(thumbnails.receive),
			events.roverCounts(folderCounts.receive),
			events.roverSearch(search.receive)
		];
		thumbnails.skipWhen(manager.cloud.onlineOnly);
		void commands.historyState().then(history.receive);
		return () => unsubscribe.forEach((stop) => stop());
	});

	$effect(() => thumbnails.resize(thumbnailSize(pixels)));

	$effect(() => {
		void dialog;
		keyBeside = false;
	});

	$effect(() => {
		void manager.entries;
		folderLooks.refresh();
	});

	function driveAt(entries: FileEntry[]) {
		return entries.length === 1 ? manager.drives.list.find((drive) => drive.mountPoint === entries[0].path) : undefined;
	}
</script>

<UndoToast />

{#if conflicted?.conflict}
	{#key conflicted.conflict.source.path}
		<ConflictDialog operation={conflicted} />
	{/key}
{/if}

{#if dialog?.kind === 'open-in'}
	{#key dialog.path}
		<OpenInDialog path={dialog.path} {manager} onclose={dialogs.close} />
	{/key}
{:else if dialog?.kind === 'properties'}
	<PropertiesDialog entries={dialog.entries} drive={driveAt(dialog.entries)} onclose={dialogs.close} />
{:else if dialog?.kind === 'rename'}
	<BatchRenameDialog entries={dialog.entries} siblings={manager.entries} onclose={dialogs.close} />
{:else if dialog?.kind === 'compress'}
	<CompressDialog entries={dialog.entries} destination={dialog.destination} onclose={dialogs.close} />
{:else if dialog?.kind === 'look'}
	<FolderLookDialog entries={dialog.entries} onclose={dialogs.close} />
{:else if dialog?.kind === 'empty-trash'}
	{const trashPath = $derived(dialog.trashPath)}
	<EmptyTrashDialog onconfirm={() => manager.actions.emptyTrash(trashPath).then(trash.refresh)} onclose={dialogs.close} />
{:else if dialog?.kind === 'delete-forever'}
	{const ids = $derived(dialog.ids)}
	<DeleteForeverDialog count={ids.length} onconfirm={() => manager.actions.deleteForever(ids).then(trash.refresh)} onclose={dialogs.close} />
{:else if dialog?.kind === 'delete-items'}
	{const paths = $derived(dialog.paths)}
	<DeleteForeverDialog count={paths.length} onconfirm={() => manager.actions.deleteItems(paths)} onclose={dialogs.close} />
{:else if dialog?.kind === 'encrypt'}
	<EncryptDialog entries={dialog.entries} notify={manager.notify} onclose={dialogs.close} />
{:else if dialog?.kind === 'unlock'}
	{#key dialog.request}
		<UnlockDialog request={dialog.request} onclose={dialogs.close} />
	{/key}
{:else if dialog?.kind === 'recovery-key'}
	{const { key, opens } = $derived(dialog)}
	<RecoveryKeyDialog
		{key}
		title={t('rover-recovery-title')}
		description={t('rover-recovery-description')}
		fresh
		warning={keyBeside ? t('rover-recovery-beside') : undefined}
		onsave={async () => {
			const saved = await commands.encryptionSaveKey({ key, opens }, { timeoutMs: 600_000 });
			keyBeside = saved.besideWhatItOpens;
			return saved.saved;
		}}
		onprint={() => commands.encryptionPrintKey({ key }, { timeoutMs: 600_000 })}
		onclose={dialogs.close}
	/>
{:else if dialog?.kind === 'change-lock'}
	<ChangeLockDialog entry={dialog.entry} ways={dialog.ways} onclose={dialogs.close} />
{:else if dialog?.kind === 'share-encrypted'}
	<ShareDialog entry={dialog.entry} ways={dialog.ways} notify={manager.notify} onclose={dialogs.close} />
{:else if dialog?.kind === 'my-key'}
	<MyKeyDialog onclose={dialogs.close} />
{:else if dialog?.kind === 'still-working'}
	<Dialog
		title={t('rover-closing-title')}
		description={t('rover-closing-description')}
		onclose={dialogs.close}
	>
		{#snippet actions()}
			<button class="button danger" type="button" onclick={() => appWindow.close()}>{t('rover-closing-close')}</button>
			<button class="button primary" type="button" onclick={dialogs.close}>{t('rover-closing-keep')}</button>

		{/snippet}
	</Dialog>
{:else if dialog?.kind === 'connect'}
	<ConnectDialog {manager} onclose={dialogs.close} />
{/if}

{#if manager.network.ask}
	{#key manager.network.ask}
		<AskDialog ask={manager.network.ask} onclose={() => (manager.network.ask = null)} />
	{/key}
{/if}

{#if search.open}
	<SearchDialog {manager} />
{/if}

{#if googleSignIn.step}
	<GoogleSignInDialog step={googleSignIn.step} />
{/if}
