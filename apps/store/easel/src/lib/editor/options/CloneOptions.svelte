<script lang="ts">
	import { t } from '@luft/i18n';
	import { Segmented, Switch } from '@luft/ui';
	import { useApp } from '#lib/app/context.js';
	import type { Editor } from '../editor.svelte';
	import BrushOptions from './BrushOptions.svelte';

	let { editor, heal }: { editor: Editor; heal: boolean } = $props();
	const app = useApp();
	let settings = $derived(editor.settings);
	let patch = $derived(editor.patch);

	async function stampCopied() {
		if (!(await patch.fromClipboard())) app.toasts.show(t('easel-stamp-nothing-copied'));
	}
</script>

{#if !heal && patch.preview}
	<img src={patch.preview} alt="" class="max-h-40 w-full rounded-xl object-contain" style="background: repeating-conic-gradient(#0000000f 0 25%, transparent 0 50%) 0 0 / 14px 14px" />
	<p class="px-1 text-[12.5px] text-(--text-muted)">{t('easel-stamp-hint')}</p>
	<button type="button" class="chip self-start" onclick={() => patch.clear()}>{t('easel-stamp-stop')}</button>
{:else}
	<BrushOptions brush={settings.brush} />
	<Segmented
		label={t('easel-option-copy-from')}
		value={settings.cloneFrom}
		options={[
			{ value: 'layer', label: t('easel-copy-from-layer') },
			{ value: 'all', label: t('easel-copy-from-all') }
		]}
		onchange={(value) => (settings.cloneFrom = value)}
	/>
	<div class="flex items-center justify-between px-1 text-[13px]">
		<span>{t('easel-option-aligned')}</span>
		<Switch label={t('easel-option-aligned')} checked={settings.cloneAligned} onchange={(checked) => (settings.cloneAligned = checked)} />
	</div>
	<p class="px-1 text-[12.5px] text-(--text-muted)">{t('easel-clone-hint')}</p>
	{#if !heal}
		<div class="flex flex-wrap gap-1.5">
			<button type="button" class="chip" disabled={!editor.doc.selectionActive} onclick={() => patch.fromSelection(editor.doc, settings.cloneFrom, t('easel-history-deselect'))}>
				{t('easel-stamp-selection')}
			</button>
			<button type="button" class="chip" onclick={stampCopied}>{t('easel-stamp-copied')}</button>
		</div>
	{/if}
{/if}
