<script lang="ts">
	import { t } from '@luft/i18n';
	import { bytes, tooltip } from '@luft/ui';
	import Download from '@luft/symbols/icons/download';
	import File from '@luft/symbols/icons/file';
	import FileImage from '@luft/symbols/icons/file-image';
	import FileText from '@luft/symbols/icons/file-text';
	import { commands } from '#lib/bindings.js';
	import type { Attachment } from '#lib/bindings.js';
	import * as api from '#lib/bridge/index.js';
	import { toasts } from '#lib/shell/toasts.svelte.js';

	interface Props {
		source: api.PartSource;
		attachments: Attachment[];
	}

	let { source, attachments }: Props = $props();

	let shown = $derived(attachments.filter((attachment) => !attachment.inline));

	function icon(mime: string) {
		if (mime.startsWith('image/')) return FileImage;
		if (mime.startsWith('text/') || mime === 'application/pdf') return FileText;
		return File;
	}

	async function save(index: number) {
		const path = await commands.saveAttachment({ ...source, index }, api.FOREVER).catch(toasts.fail);
		if (path) toasts.show(t('mailman-reader-saved'), { action: { label: t('mailman-reader-open'), run: () => void api.openSaved(path).catch(toasts.fail) } });
	}
</script>

{#if shown.length}
	<div class="flex flex-wrap gap-2 pt-3">
		{#each shown as attachment (attachment.index)}
			{const Icon = $derived(icon(attachment.mime))}
			<div class="attachment">
				<button type="button" class="open" data-leaves onclick={() => void api.openAttachment(source, attachment.index).catch(toasts.fail)}>
					<Icon size={17} class="flex-none text-[var(--text-muted)]" />
					<span class="min-w-0 truncate">{attachment.name}</span>
					<span class="flex-none text-[12px] text-[var(--text-muted)]">{bytes(attachment.size)}</span>
				</button>
				<button type="button" class="icon-button save" aria-label={t('mailman-reader-save')} onclick={() => void save(attachment.index)} {@attach tooltip(t('mailman-reader-save'))}>
					<Download size={15} />
				</button>
			</div>
		{/each}
	</div>
{/if}

<style>
	.attachment {
		display: flex;
		max-width: 320px;
		align-items: center;
		border-radius: 14px;
		background: var(--surface);
		padding-right: 4px;
	}

	.open {
		display: flex;
		min-width: 0;
		height: 40px;
		flex: 1;
		align-items: center;
		gap: 10px;
		padding-inline: 12px 6px;
		font-size: 13px;
	}

	.save {
		height: 30px;
		width: 30px;
	}

	.attachment:hover {
		background: var(--surface-hover);
	}
</style>
