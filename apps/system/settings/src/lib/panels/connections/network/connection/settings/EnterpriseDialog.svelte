<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog } from '@luft/ui';
	import type { Enterprise } from '@luft/network';
	import type { Errors } from '../validate';
	import DialogFields from './DialogFields.svelte';
	import EnterpriseFields from './EnterpriseFields.svelte';

	interface Props {
		enterprise: Enterprise;
		password: string;
		errors: Errors;
		saved: boolean;
		onreveal: () => Promise<void>;
		onclose: () => void;
	}

	let { enterprise = $bindable(), password = $bindable(), errors, saved, onreveal, onclose }: Props = $props();
</script>

<Dialog title={t('settings-network-eap')} wide {onclose}>
	<DialogFields>
		<EnterpriseFields bind:enterprise bind:password {errors} {saved} {onreveal} />
	</DialogFields>
	{#snippet actions()}
		<button type="button" class="button primary" onclick={onclose}>{t('settings-more-done')}</button>
	{/snippet}
</Dialog>
