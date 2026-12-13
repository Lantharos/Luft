<script lang="ts">
	import Download from '@luft/symbols/icons/download';
	import Globe from '@luft/symbols/icons/globe';
	import Link from '@luft/symbols/icons/link';
	import SquarePen from '@luft/symbols/icons/square-pen';
	import Trash2 from '@luft/symbols/icons/trash-2';
	import { t } from '@luft/i18n';
	import { MenuItem, MenuSeparator, MenuSubmenu } from '@luft/ui';
	import type { Document, FileEntry } from '#lib/bindings.js';
	import * as documents from '#lib/features/documents.js';
	import type { FileManager } from '#lib/file-manager/manager.svelte.js';

	interface Props {
		manager: FileManager;
		entry: FileEntry;
		document: Document;
		onclose: () => void;
	}

	let { manager, entry, document, onclose }: Props = $props();

	function run(action: () => unknown) {
		void action();
		onclose();
	}
</script>

<MenuItem onclick={() => run(() => documents.open(manager, entry.path))}>
	<Globe size={16} />
	<span>{t('rover-document-open', { kind: document.kind })}</span>
</MenuItem>
{#if document.formats.length > 0}
	<MenuSubmenu>
		{#snippet label()}
			<Download size={16} />
			<span>{t('rover-document-save-as')}</span>
		{/snippet}
		{#each document.formats as format (format)}
			<MenuItem onclick={() => run(() => documents.saveAs(manager, entry.path, format))}>
				<span>{t('rover-document-format', { format, kind: document.kind })}</span>
			</MenuItem>
		{/each}
	</MenuSubmenu>
{/if}
<MenuItem onclick={() => run(() => documents.copyLink(manager, entry.path))}>
	<Link size={16} />
	<span>{t('rover-menu-copy-link')}</span>
</MenuItem>
<MenuSeparator />
<MenuItem onclick={() => run(() => manager.startRename(entry))}>
	<SquarePen size={16} />
	<span>{t('rover-menu-rename')}</span>
</MenuItem>
<MenuSeparator />
<MenuItem danger onclick={() => run(() => manager.actions.trashSelected())}>
	<Trash2 size={16} />
	<span>{t('rover-document-trash')}</span>
</MenuItem>
