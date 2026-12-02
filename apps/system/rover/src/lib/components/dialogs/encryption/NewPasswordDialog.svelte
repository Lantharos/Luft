<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog } from '@luft/ui';
	import NewPassword from './NewPassword.svelte';

	interface Props {
		title: string;
		action: string;
		onchosen: (password: string) => void;
		onclose: () => void;
	}

	let { title, action, onchosen, onclose }: Props = $props();

	let password = $state('');
	let ready = $state(false);

	const choose = () => ready && onchosen(password);
</script>

<Dialog {title} {onclose}>
	<NewPassword bind:password bind:ready onsubmit={choose} />
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('rover-cancel')}</button>
		<button type="button" class="button primary" disabled={!ready} onclick={choose}>{action}</button>
	{/snippet}
</Dialog>
