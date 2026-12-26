<script lang="ts">
	import { t } from '@luft/i18n';
	import type { PaletteSource } from '@luft/ui';
	import type { App } from '#lib/app/app.svelte.js';
	import { useApp } from '#lib/app/context.js';
	import type { Document } from '#lib/documents/document.svelte.js';
	import { encodingName } from '#lib/documents/encodings.js';
	import { describeIndentation } from '#lib/editor/indentation.js';
	import { encodingPicker, indentationPicker, languagePicker, lineEndingPicker } from '#lib/palette/pickers.js';
	import { quickOpen } from '#lib/palette/sources.js';
	import { tildify } from '#lib/utils/paths.js';

	const app = useApp();
	let workspace = $derived(app.workspace);
	let document = $derived(workspace.active);
	let cursor = $derived(workspace.cursor);

	let selection = $derived.by(() => {
		if (cursor.selections > 1) return t('draft-status-cursors', { count: cursor.selections });
		return cursor.selected ? t('draft-status-selected', { count: cursor.selected }) : '';
	});

	function pick(build: (app: App, document: Document) => PaletteSource) {
		if (document) app.palette.show(build(app, document));
	}
</script>

<footer class={['status-bar', { hidden: !document && !workspace.notice }]}>
	<span class="min-w-0 flex-1 truncate">
		{#if workspace.notice}
			<button type="button" class="status-notice" onclick={() => (workspace.notice = null)}>{workspace.notice}</button>
		{:else if document}
			{document.path ? tildify(document.path, workspace.home) : document.name}
		{/if}
	</span>
	{#if document}
		{#if selection}
			<span class="shrink-0">{selection}</span>
		{/if}
		<button type="button" class="status-item" onclick={() => app.palette.show(quickOpen(app), ':')}>{t('draft-status-position', { line: String(cursor.line), column: String(cursor.column) })}</button>
		<button type="button" class="status-item" onclick={() => pick(indentationPicker)}>{describeIndentation(document.indentation)}</button>
		<button type="button" class="status-item" onclick={() => pick(encodingPicker)}>{encodingName(document.encoding, document.bom)}</button>
		<button type="button" class="status-item" onclick={() => pick(lineEndingPicker)}>{document.lineEnding.toUpperCase()}</button>
		<button type="button" class="status-item" onclick={() => pick(languagePicker)}>{document.language ?? t('draft-plain-text')}</button>
	{/if}
</footer>

<style>
	.status-bar {
		display: flex;
		height: 30px;
		flex: none;
		align-items: center;
		gap: 2px;
		padding-inline: 18px 10px;
		color: var(--text-muted);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
		box-shadow: 0 -1px 0 var(--hairline);
	}

	.status-item {
		height: 22px;
		flex: none;
		border-radius: var(--radius-pill);
		padding-inline: 8px;
		transition: background-color var(--motion-tap) var(--ease-decelerate), color var(--motion-tap) var(--ease-decelerate);
	}

	.status-item:hover {
		background: var(--surface-hover);
		color: var(--text);
	}

	.status-notice {
		max-width: 100%;
		overflow: hidden;
		color: var(--danger);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
