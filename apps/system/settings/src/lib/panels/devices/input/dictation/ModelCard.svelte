<script lang="ts">
	import { t } from '@luft/i18n';
	import { bytes, ProgressBar } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { Model } from '#lib/bindings.js';

	interface Props {
		model: Model;
		removable?: boolean;
		flat?: boolean;
	}

	let { model, removable = false, flat = false }: Props = $props();

	let download = $derived(model.download);
	let downloading = $derived(!!download && !download.problem);

	function describe() {
		if (download?.problem) return t('settings-dictation-model-failed', { reason: download.problem });
		if (download) return t('settings-dictation-model-downloading', { received: bytes(download.received), total: bytes(download.total) });
		if (model.installed) return t('settings-dictation-model-installed', { size: bytes(model.usage) });
		if (model.usage > 0) return t('settings-dictation-model-partial', { received: bytes(model.usage), total: bytes(model.size) });
		return t('settings-dictation-model-size', { size: bytes(model.size) });
	}
</script>

<div class={['model', { flat }]}>
	<div class="flex items-center gap-3">
		<span class="flex min-w-0 flex-1 flex-col gap-0.5">
			<span class="truncate text-[14.5px] font-medium">{model.name}</span>
			<span class={['truncate text-[12.5px]', { 'text-[var(--danger)]': download?.problem, 'text-[var(--text-muted)]': !download?.problem }]}>{describe()}</span>
		</span>
		{#if download}
			{#if download.problem}
				<button type="button" class="button" onclick={() => commands.dictationInstall({ model: model.id })}>{t('settings-dictation-model-retry')}</button>
			{/if}
			<button type="button" class="button" onclick={() => commands.dictationCancel({ model: model.id })}>{t('settings-dictation-model-cancel')}</button>
		{:else}
			{#if !model.installed}
				<button type="button" class="button" onclick={() => commands.dictationInstall({ model: model.id })}>
					{model.usage > 0 ? t('settings-dictation-model-resume') : t('settings-dictation-model-download')}
				</button>
			{/if}
			{#if removable}
				<button type="button" class="button" onclick={() => commands.dictationRemove({ model: model.id })}>{t('settings-dictation-model-remove')}</button>
			{/if}
		{/if}
	</div>
	{#if downloading}
		<ProgressBar fraction={download?.total ? download.received / download.total : null} />
	{/if}
</div>

<style>
	.model {
		--span: 3;
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 12px;
		padding: 14px 14px 14px 18px;
		border-radius: 20px;
		background: var(--card);
	}

	.flat {
		padding: 0;
		background: none;
	}
</style>
