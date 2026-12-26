<script lang="ts">
	import { t } from '@luft/i18n';
	import { activationToken, Dialog, errorText } from '@luft/ui';
	import { commands } from '#lib/bindings.js';

	let { folder, onclose }: { folder: string; onclose: () => void } = $props();

	let problem = $state('');

	async function reveal() {
		try {
			await commands.reveal({ path: folder, token: await activationToken() });
			onclose();
		} catch (error) {
			problem = errorText(error);
		}
	}
</script>

<Dialog title={t('unreadable-title')} description={t('unreadable-description')} {onclose}>
	{#if problem}
		<p class="text-[13px] text-[var(--danger)]">{problem}</p>
	{/if}
	{#snippet actions()}
		<button type="button" class="button" data-leaves onclick={() => void reveal()}>{t('saved-show')}</button>
		<button type="button" class="button primary" onclick={onclose}>{t('dialog-done')}</button>
	{/snippet}
</Dialog>
