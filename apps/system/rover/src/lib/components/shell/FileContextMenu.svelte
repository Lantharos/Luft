<script lang="ts">
	import Archive from '@luft/symbols/icons/archive';
	import ArrowLeftRight from '@luft/symbols/icons/arrow-left-right';
	import ChartPie from '@luft/symbols/icons/chart-pie';
	import Check from '@luft/symbols/icons/check';
	import Clipboard from '@luft/symbols/icons/clipboard';
	import Cloud from '@luft/symbols/icons/cloud';
	import Code from '@luft/symbols/icons/code';
	import Copy from '@luft/symbols/icons/copy';
	import CopyPlus from '@luft/symbols/icons/copy-plus';
	import Download from '@luft/symbols/icons/download';
	import Ellipsis from '@luft/symbols/icons/ellipsis';
	import ExternalLink from '@luft/symbols/icons/external-link';
	import Eye from '@luft/symbols/icons/eye';
	import EyeOff from '@luft/symbols/icons/eye-off';
	import FilePlus from '@luft/symbols/icons/file-plus';
	import FolderPlus from '@luft/symbols/icons/folder-plus';
	import GitBranch from '@luft/symbols/icons/git-branch';
	import Globe from '@luft/symbols/icons/globe';
	import Info from '@luft/symbols/icons/info';
	import KeyRound from '@luft/symbols/icons/key-round';
	import Link from '@luft/symbols/icons/link';
	import Lock from '@luft/symbols/icons/lock';
	import LockOpen from '@luft/symbols/icons/lock-open';
	import PackageOpen from '@luft/symbols/icons/package-open';
	import Palette from '@luft/symbols/icons/palette';
	import PanelLeft from '@luft/symbols/icons/panel-left';
	import Plus from '@luft/symbols/icons/plus';
	import Printer from '@luft/symbols/icons/printer';
	import RefreshCw from '@luft/symbols/icons/refresh-cw';
	import Scissors from '@luft/symbols/icons/scissors';
	import Search from '@luft/symbols/icons/search';
	import Send from '@luft/symbols/icons/send';
	import SquarePen from '@luft/symbols/icons/square-pen';
	import Terminal from '@luft/symbols/icons/terminal';
	import Trash2 from '@luft/symbols/icons/trash-2';
	import { t } from '@luft/i18n';
	import { ContextMenu, MenuItem, MenuSeparator, MenuSubmenu } from '@luft/ui';
	import type { Component } from 'svelte';
	import type { FileAction, FileActionChoice, FileEntry } from '#lib/bindings.js';
	import * as tools from '#lib/features/actions.js';
	import * as cloud from '#lib/features/cloud.js';
	import * as encryption from '#lib/features/encryption.svelte.js';
	import { isArchive } from '#lib/features/archives.js';
	import { dialogs } from '#lib/features/dialogs.svelte.js';
	import type { ContextMenuState, FileManager } from '#lib/file-manager/manager.svelte.js';
	import * as sidebar from '#lib/file-manager/places/sidebar.js';
	import type { ViewState } from '#lib/file-manager/view/view-state.svelte.js';
	import type { VcsState } from '#lib/vcs/state.svelte.js';
	import DocumentMenu from '../cloud/DocumentMenu.svelte';
	import SymbolicIcon from './SymbolicIcon.svelte';

	interface Props {
		menu: ContextMenuState;
		manager: FileManager;
		view: ViewState;
		vcs: VcsState;
	}

	let { menu, manager, view, vcs }: Props = $props();

	let target = $derived(menu.target);
	let googleDocument = $derived(target ? manager.cloud.documentAt(target.path) : undefined);
	let inSidebar = $derived(Boolean(target && sidebar.contains(target.path, manager.userDirs)));
	let offersVcs = $derived(Boolean(vcs.project && (!target || target.isDir || vcs.statusFor(target.path, false))));
	let targets = $derived(target ? tools.targetsOf(manager, target) : []);
	let cloudDrive = $derived(target ? manager.cloud.holding(target.path) : undefined);
	let kept = $derived(cloud.keptEverywhere(manager, targets));
	let archives = $derived(targets.length > 0 && targets.every((entry) => !entry.isDir && isArchive(entry.name)));
	let printable = $derived(tools.printable(targets));
	let plain = $derived(targets.length > 0 && targets.every((entry) => !entry.locked));
	let locked = $derived(targets.length > 0 && targets.every((entry) => entry.locked === 'file' || entry.locked === 'vault'));
	let added = $derived(manager.fileActions.for(targets));
	let shareable = $derived(targets.length === 1 && (!target?.isDir || Boolean(cloudDrive?.shareLinks || cloudDrive?.web)));

	const runAdded = (action: FileAction, choice: string | null = null) =>
		manager.fileActions.run(action.id, targets.map((entry) => entry.path), choice).catch(manager.notify);

	function choose(action: FileAction, choice: Extract<FileActionChoice, { kind: 'choice' }>) {
		if (choice.keepsMenuOpen) void runAdded(action, choice.key);
		else run(() => runAdded(action, choice.key));
	}

	function close() {
		manager.contextMenu = null;
	}

	function run(action: () => unknown) {
		void action();
		close();
	}

	function viewChanges(entry: FileEntry | null) {
		vcs.panelOpen = true;
		if (entry && !entry.isDir) void vcs.loadDiff(vcs.relativePath(entry.path));
	}

	function saveChanges(entry: FileEntry | null) {
		vcs.openSaveDialog(entry && !entry.isDir ? [vcs.relativePath(entry.path)] : null);
	}
</script>

{#snippet item(Icon: Component, label: string, action: () => unknown, danger = false, disabled = false)}
	<MenuItem {danger} {disabled} onclick={() => run(action)}>
		<Icon size={16} />
		<span>{label}</span>
	</MenuItem>
{/snippet}

{#snippet heading(Icon: Component, label: string)}
	<Icon size={16} />
	<span>{label}</span>
{/snippet}

{#snippet glyph(icon: string | null)}
	{#if icon}
		<SymbolicIcon path={icon} />
	{:else}
		<span class="size-4 flex-none"></span>
	{/if}
{/snippet}

{#snippet addedAction(action: FileAction)}
	{#if action.items}
		<MenuSubmenu onopen={() => manager.fileActions.opened(action.id)}>
			{#snippet label()}
				{@render glyph(action.icon)}
				<span>{action.label}</span>
			{/snippet}
			{#each action.items as choice, index (choice.kind === 'choice' ? choice.key : `separator-${index}`)}
				{#if choice.kind === 'separator'}
					<MenuSeparator />
				{:else}
					<MenuItem disabled={choice.disabled} onclick={() => choose(action, choice)}>
						{@render glyph(choice.icon)}
						<span>{choice.label}</span>
					</MenuItem>
				{/if}
			{/each}
		</MenuSubmenu>
	{:else}
		<MenuItem onclick={() => run(() => runAdded(action))}>
			{@render glyph(action.icon)}
			<span>{action.label}</span>
		</MenuItem>
	{/if}
{/snippet}

<ContextMenu at={menu} onclose={close}>
	{#if target && googleDocument}
		<DocumentMenu {manager} entry={target} document={googleDocument} onclose={close} />
	{:else if target}
		{@render item(ExternalLink, t('rover-open'), () => manager.openEntry(target))}
		{#if target.isDir}
			{@render item(Plus, t('rover-menu-open-in-tab'), () => manager.openTab(target.path))}
		{:else}
			{@render item(Eye, t('rover-menu-quick-look'), view.toggleQuickLook)}
		{/if}
		{#if offersVcs}
			<MenuSubmenu>
				{#snippet label()}
					{@render heading(GitBranch, t('rover-menu-changes'))}
				{/snippet}
				{@render item(Code, target.isDir ? t('rover-menu-view-project-changes') : t('rover-menu-view-changes'), () => viewChanges(target))}
				{@render item(Check, target.isDir ? t('rover-menu-commit-changes') : t('rover-menu-commit-file'), () => saveChanges(target))}
			</MenuSubmenu>
		{/if}
		<MenuSeparator />
		{@render item(Scissors, t('rover-menu-cut'), manager.actions.cut)}
		{@render item(Copy, t('rover-menu-copy'), manager.actions.copy)}
		{@render item(Link, t('rover-menu-copy-paths', { count: targets.length }), () => tools.copyPaths(manager, targets))}
		{@render item(CopyPlus, t('rover-menu-duplicate'), () => tools.duplicate(manager, targets))}
		{@render item(SquarePen, targets.length > 1 ? t('rover-menu-rename-several') : t('rover-menu-rename'), () => tools.rename(manager, targets))}
		<MenuSeparator />
		{#if archives}
			{@render item(PackageOpen, t('rover-menu-extract-here'), () => tools.extract(manager, targets))}
		{/if}
		{@render item(Archive, t('rover-menu-compress'), () => tools.compress(manager, targets))}
		{#if plain}
			{@render item(Lock, t('rover-menu-encrypt'), () => encryption.encrypt(targets))}
		{:else if locked}
			{@render item(LockOpen, t('rover-menu-decrypt'), () => encryption.decrypt(manager, targets))}
		{:else if target.locked === 'openVault' && targets.length === 1}
			{@render item(Lock, t('rover-menu-lock'), () => encryption.lock(manager, target))}
		{/if}
		{#if cloudDrive}
			{#if kept}
				{@render item(Cloud, t('rover-free-up-space'), () => cloud.free(manager, targets))}
			{:else}
				{@render item(Download, t('rover-menu-keep-on-device'), () => cloud.keep(manager, targets))}
			{/if}
		{/if}
		{#if shareable}
			<MenuSubmenu>
				{#snippet label()}
					{@render heading(Send, t('rover-menu-share'))}
				{/snippet}
				{#if !target.isDir}
					{@render item(Send, t('rover-menu-share-encrypted'), () => encryption.share(manager, target))}
				{/if}
				{#if cloudDrive?.shareLinks}
					{@render item(Link, t('rover-menu-copy-share-link'), () => cloud.copyShareLink(manager, target))}
				{/if}
				{#if cloudDrive?.web}
					{@render item(Globe, t('rover-menu-open-in-browser'), () => cloud.openInBrowser(manager, target))}
				{/if}
			</MenuSubmenu>
		{/if}
		{#each added as action (action.id)}
			{@render addedAction(action)}
		{/each}
		<MenuSubmenu>
			{#snippet label()}
				{@render heading(Ellipsis, t('rover-menu-more'))}
			{/snippet}
			{#if inSidebar}
				{@render item(EyeOff, t('rover-menu-remove-from-sidebar'), () => sidebar.removePath(target.path, manager.userDirs))}
			{:else}
				{@render item(PanelLeft, t('rover-menu-add-to-sidebar'), () => sidebar.add([target.path], manager.entries, manager.userDirs))}
			{/if}
			{#if targets.every((entry) => entry.isDir)}
				{@render item(Palette, t('rover-menu-change-icon'), () => dialogs.look(targets))}
			{/if}
			{#if manager.converter}
				{@render item(ArrowLeftRight, t('rover-menu-convert'), () => tools.convert(manager, targets))}
			{/if}
			{#if printable}
				{@render item(Printer, t('rover-menu-print'), () => tools.printFiles(manager, targets))}
			{/if}
			{#if locked && targets.length === 1}
				{@render item(KeyRound, t('rover-menu-change-lock'), () => encryption.change(manager, target))}
			{/if}
			{#if target.isDir}
				{@render item(Terminal, t('rover-menu-open-in-terminal'), () => tools.openTerminal(manager, target.path))}
				{#if manager.drives.manageable}
					{@render item(ChartPie, t('rover-menu-explore-space'), () => tools.exploreSpace(manager, target.path))}
				{/if}
			{/if}
		</MenuSubmenu>
		{@render item(Info, t('rover-menu-properties'), () => tools.showProperties(targets))}
		<MenuSeparator />
		{@render item(Trash2, cloudDrive ? t('rover-menu-delete-permanently') : t('rover-menu-move-to-trash'), manager.actions.trashSelected, true)}
	{:else}
		{@render item(FolderPlus, t('rover-new-folder'), () => manager.startCreate('folder'))}
		{@render item(FilePlus, t('rover-new-file'), () => manager.startCreate('file'))}
		<MenuSeparator />
		{@render item(Clipboard, t('rover-menu-paste'), manager.actions.paste, false, !manager.canPaste)}
		<MenuSeparator />
		{@render item(Search, t('rover-menu-search-here'), () => tools.searchHere(manager))}
		{@render item(Terminal, t('rover-menu-terminal-here'), () => tools.openTerminal(manager, manager.currentPath))}
		{#if manager.drives.manageable}
			{@render item(ChartPie, t('rover-menu-explore-space'), () => tools.exploreSpace(manager, manager.currentPath))}
		{/if}
		{#if offersVcs}
			<MenuSubmenu>
				{#snippet label()}
					{@render heading(GitBranch, t('rover-menu-changes'))}
				{/snippet}
				{@render item(Code, t('rover-menu-view-project-changes'), () => viewChanges(null))}
				{@render item(Check, t('rover-menu-commit-changes'), () => saveChanges(null))}
				{@render item(RefreshCw, t('rover-menu-sync-project'), vcs.sync)}
			</MenuSubmenu>
		{:else if vcs.untrusted}
			{@render item(GitBranch, t('rover-menu-show-git-status'), () => (vcs.asking = true))}
		{/if}
		{@render item(Info, t('rover-menu-properties'), () => tools.showPathProperties(manager, manager.currentPath))}
	{/if}
</ContextMenu>
