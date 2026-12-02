<script lang="ts">
	import Copy from '@luft/symbols/icons/copy';
	import { t } from '@luft/i18n';
	import { Dialog, errorText, Spinner } from '@luft/ui';
	import { commands } from '#lib/bindings.js';

	interface Props {
		onclose: () => void;
	}

	let { onclose }: Props = $props();

	let key = $state<string | null>(null);
	let problem = $state('');
	let copied = $state(false);

	commands.encryptionMyKey().then(
		(found) => (key = found),
		(caught) => (problem = errorText(caught))
	);

	async function copy() {
		if (!key) return;
		await navigator.clipboard.writeText(key).then(
			() => (copied = true),
			(caught) => (problem = errorText(caught))
		);
	}
</script>

<Dialog title={t('rover-my-key-title')} description={t('rover-my-key-description')} wide {onclose}>
	{#if key}
		<p class="max-h-40 overflow-y-auto rounded-[16px] bg-[var(--surface)] px-5 py-4 font-mono text-[12.5px] leading-relaxed break-all text-[var(--text)] select-all">{key}</p>
		<div class="flex items-center gap-2">
			<button type="button" class="plain-button" onclick={copy}><Copy size={16} />{t('rover-my-key-copy')}</button>
			{#if copied}
				<span class="text-[12.5px] text-[var(--text-muted)]">{t('rover-my-key-copied')}</span>
			{/if}
		</div>
	{:else if problem}
		<p class="text-[13px] text-[var(--danger)]">{problem}</p>
	{:else}
		<Spinner />
	{/if}
	{#snippet actions()}
		<button type="button" class="button primary" onclick={onclose}>{t('ui-dialog-done')}</button>
	{/snippet}
</Dialog>
