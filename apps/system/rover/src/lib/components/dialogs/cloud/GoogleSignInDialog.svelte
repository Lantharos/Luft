<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog } from '@luft/ui';
	import type { Step } from '#lib/bindings.js';
	import { googleSignIn } from '#lib/features/google-sign-in.svelte.js';

	let { step }: { step: Step } = $props();

	let failed = $derived(step.step === 'failed' ? step.message : null);
	let waiting = $derived(step.step === 'browser');
</script>

<Dialog
	title={failed ? t('rover-google-failed-title') : waiting ? t('rover-google-browser-title') : t('rover-google-working-title')}
	description={failed ?? (waiting ? t('rover-google-browser-description') : undefined)}
	onclose={googleSignIn.cancel}
>
	{#snippet actions()}
		{#if failed}
			<button class="button primary" type="button" onclick={googleSignIn.cancel}>{t('rover-close')}</button>
		{:else}
			<button class="button" type="button" onclick={googleSignIn.cancel}>{t('rover-cancel')}</button>
			{#if waiting}
				<button class="button primary" type="button" onclick={googleSignIn.openPage}>{t('rover-google-browser-again')}</button>
			{/if}
		{/if}
	{/snippet}
</Dialog>
