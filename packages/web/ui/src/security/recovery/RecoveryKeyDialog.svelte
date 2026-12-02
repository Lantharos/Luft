<script lang="ts">
	import { t } from '@luft/i18n';
	import Dialog from '../../dialogs/Dialog.svelte';
	import RecoveryKey from './RecoveryKey.svelte';

	interface Props {
		key: string;
		title: string;
		description: string;
		fresh?: boolean;
		warning?: string;
		onsave: () => Promise<boolean>;
		onprint: () => Promise<boolean>;
		onclose: () => void;
	}

	let { key, title, description, fresh = false, warning, onsave, onprint, onclose }: Props = $props();

	let kept = $state(false);

	const close = () => (!fresh || kept) && onclose();
</script>

<Dialog {title} {description} wide onclose={close}>
	<RecoveryKey {key} {onsave} {onprint} onkept={fresh ? () => (kept = true) : undefined} />
	{#if warning}
		<p class="px-1 text-[12.5px] text-[var(--danger)]">{warning}</p>
	{/if}
	{#snippet actions()}
		<button type="button" class="button primary" disabled={fresh && !kept} onclick={onclose}>{t('ui-dialog-done')}</button>
	{/snippet}
</Dialog>
