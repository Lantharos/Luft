<script lang="ts">
	import { onMount } from 'svelte';
	import { appWindow, events as sabineEvents } from '@lantharos/sabine';
	import { appearance, GlassShell, keepWindowState } from '@luft/ui';
	import { commands, events } from '#lib/bindings.js';
	import DetailsPane from '#lib/components/details/DetailsPane.svelte';
	import DialogHost from '#lib/components/dialogs/DialogHost.svelte';
	import FilePane from '#lib/components/pane/FilePane.svelte';
	import QuickLook from '#lib/components/preview/QuickLook.svelte';
	import CloudNotes from '#lib/components/cloud/CloudNotes.svelte';
	import ForeignDriveNote from '#lib/components/drives/ForeignDriveNote.svelte';
	import ChooserBar from '#lib/components/shell/ChooserBar.svelte';
	import FileContextMenu from '#lib/components/shell/FileContextMenu.svelte';
	import TrashContextMenu from '#lib/components/shell/TrashContextMenu.svelte';
	import OperationDock from '#lib/components/shell/OperationDock.svelte';
	import StatusBar from '#lib/components/shell/StatusBar.svelte';
	import PlaceMenu from '#lib/components/sidebar/PlaceMenu.svelte';
	import Sidebar from '#lib/components/sidebar/Sidebar.svelte';
	import TabStrip from '#lib/components/toolbar/TabStrip.svelte';
	import Toolbar from '#lib/components/toolbar/Toolbar.svelte';
	import VcsPanel from '#lib/components/vcs/VcsPanel.svelte';
	import VcsSaveDialog from '#lib/components/vcs/VcsSaveDialog.svelte';
	import VcsTrustDialog from '#lib/components/vcs/VcsTrustDialog.svelte';
	import { dialogs } from '#lib/features/dialogs.svelte.js';
	import { googleSignIn } from '#lib/features/google-sign-in.svelte.js';
	import { chooserRequest, ChooserState } from '#lib/file-manager/chooser.svelte.js';
	import { DragController } from '#lib/file-manager/drag/controller.svelte.js';
	import { handleKeydown } from '#lib/file-manager/keyboard.js';
	import { FileManager } from '#lib/file-manager/manager.svelte.js';
	import { openActivation, openLaunch } from '#lib/file-manager/open-targets.js';
	import { TrashCounter } from '#lib/file-manager/places/places.svelte.js';
	import { setEntryContext } from '#lib/file-manager/view/entry-props.js';
	import { ViewState } from '#lib/file-manager/view/view-state.svelte.js';
	import type { KeptTabs } from '#lib/types/index.js';
	import { VcsState } from '#lib/vcs/state.svelte.js';

	const request = chooserRequest();
	const manager = new FileManager(request ?? 0);
	const drag = new DragController(manager);
	const vcs = new VcsState();
	const trash = new TrashCounter();
	let chooser = $state<ChooserState | null>(null);
	const view = new ViewState(manager, () => chooser);
	setEntryContext({
		manager,
		drag,
		view,
		vcs,
		get chooser() {
			return chooser;
		}
	});
	let sidebar = $state<{ focusSearch: () => void }>();

	$effect(() => {
		document.documentElement.dataset.scheme = appearance.scheme;
	});

	onMount(() => {
		const unsubscribe = [
			events.roverOperations((operations) => {
				manager.receiveOperations(operations);
				trash.receiveOperations(operations);
			}),
			events.roverDrives(manager.reloadDrives),
			events.roverNetwork(manager.reloadNetwork),
			events.roverCloud(() => manager.cloud.load().then(googleSignIn.drivesChanged)),
			events.roverCloudSignIn(googleSignIn.receive),
			events.roverNetworkAsk(manager.network.receiveAsk),
			events.roverVcs(vcs.receive),
			events.roverCloseAsked(dialogs.stillWorking),
			events.roverDirectory(({ path, changes }) => {
				if (changes) manager.applyChanges(path, changes);
				else void manager.refreshListing(path);
				vcs.folderChanged(path);
			}),
			sabineEvents.singleInstance((activation) => void openActivation(manager, activation))
		];
		void start();
		return () => unsubscribe.forEach((stop) => stop());
	});

	$effect(() => {
		if (manager.view !== 'home' || chooser) return vcs.clear();
		if (manager.currentPath && !manager.loading.active) void vcs.open(manager.currentPath);
	});

	$effect(() => {
		if (manager.trash.contents) void trash.refresh();
	});

	async function start() {
		const [state, kept] = await Promise.all([commands.appState(), request === null ? appWindow.restoredState<KeptTabs>() : null]);
		if (request !== null) chooser = new ChooserState(request, await commands.chooserConfig({ request }), manager);
		await manager.start(state, chooser?.config.currentFolder ?? undefined, kept);
		if (!chooser) {
			keepWindowState(manager.keptTabs);
			await openLaunch(manager, state.launch);
		}
		void manager.actions.watchClipboard();
		const operations = await commands.listOperations();
		manager.receiveOperations(operations);
		trash.receiveOperations(operations);
	}

	function refreshOnFocus() {
		vcs.refresh();
		void trash.refresh();
		void manager.actions.watchClipboard();
	}

	function dismissContextMenu(event: Event) {
		if (event.target instanceof Element && event.target.closest('[role="menu"]')) return;
		manager.closeMenus();
	}
</script>

<svelte:window
	onkeydown={(event) => handleKeydown(event, { manager, chooser, view, focusSearch: () => sidebar?.focusSearch() })}
	onclick={dismissContextMenu}
	onpointerdown={dismissContextMenu}
	oncontextmenu={dismissContextMenu}
	onfocus={refreshOnFocus}
	onmouseup={manager.handleNavigationButton}
	onpointermove={drag.settle}
/>

<div class="h-[100dvh] w-screen min-w-[800px] overflow-hidden bg-transparent text-[var(--text)]">
	<GlassShell class={['h-full', manager.root ? '[--sidebar-width:0px]' : '[--sidebar-width:260px]']}>
		{#if !manager.root}
			<Sidebar bind:this={sidebar} {manager} {drag} {chooser} {trash} />
		{/if}

		<main class="glass-content relative isolate">
			<Toolbar {manager} {drag} {view} {vcs} {chooser} />
			<TabStrip {manager} {drag} />
			{#if !chooser}
				<CloudNotes {manager} />
				<ForeignDriveNote {manager} />
			{/if}

			<div class="flex min-h-0 flex-1 overflow-hidden">
				<FilePane />
				{#if view.detailsOpen}
					<DetailsPane />
				{/if}
				<VcsPanel {vcs} />
			</div>

			{#if chooser}
				<ChooserBar {chooser} selectedCount={manager.selection.size} notice={manager.notice} />
			{:else}
				<StatusBar {manager} {vcs} />
			{/if}
		</main>

		<OperationDock operations={manager.operations} onerror={manager.notify} />
		<QuickLook />

		{#if manager.contextMenu && !chooser}
			{#key manager.contextMenu}
				{#if manager.view === 'trash'}
					<TrashContextMenu menu={manager.contextMenu} {manager} {view} />
				{:else}
					<FileContextMenu menu={manager.contextMenu} {manager} {view} {vcs} />
				{/if}
			{/key}
		{/if}
		{#if manager.placeMenu && !chooser}
			{#key manager.placeMenu}
				<PlaceMenu menu={manager.placeMenu} {manager} {trash} />
			{/key}
		{/if}

		<VcsSaveDialog {vcs} />
		<VcsTrustDialog {vcs} />
		<DialogHost {manager} {trash} />
	</GlassShell>
</div>
