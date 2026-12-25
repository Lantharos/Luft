<script lang="ts">
	import Eye from '@luft/symbols/icons/eye';
	import RotateCcw from '@luft/symbols/icons/rotate-ccw';
	import Trash2 from '@luft/symbols/icons/trash-2';
	import { t } from '@luft/i18n';
	import { ContextMenu, MenuItem, MenuSeparator } from '@luft/ui';
	import { dialogs } from '#lib/features/dialogs.svelte.js';
	import type { ContextMenuState, FileManager } from '#lib/file-manager/manager.svelte.js';
	import type { ViewState } from '#lib/file-manager/view/view-state.svelte.js';

	interface Props {
		menu: ContextMenuState;
		manager: FileManager;
		view: ViewState;
	}

	let { menu, manager, view }: Props = $props();

	function close() {
		manager.contextMenu = null;
	}

	function run(action: () => unknown) {
		void action();
		close();
	}
</script>

<ContextMenu at={menu} onclose={close}>
	{#if menu.target}
		<MenuItem onclick={() => run(() => manager.actions.restoreTrash([...manager.selection]))}>
			<RotateCcw size={16} />
			<span>{t('rover-trash-restore')}</span>
		</MenuItem>
		{#if !menu.target.isDir}
			<MenuItem onclick={() => run(view.toggleQuickLook)}>
				<Eye size={16} />
				<span>{t('rover-menu-quick-look')}</span>
			</MenuItem>
		{/if}
		<MenuSeparator />
		<MenuItem danger onclick={() => run(manager.actions.trashSelected)}>
			<Trash2 size={16} />
			<span>{t('rover-menu-delete-permanently')}</span>
		</MenuItem>
	{:else}
		<MenuItem danger disabled={manager.trash.items.length === 0} onclick={() => run(() => dialogs.emptyTrash(manager.trash.location))}>
			<Trash2 size={16} />
			<span>{t('rover-empty-trash')}</span>
		</MenuItem>
	{/if}
</ContextMenu>
