<script lang="ts">
	import { t } from '@luft/i18n';
	import { Dialog, Spinner, TextField } from '@luft/ui';
	import { organization } from '#lib/state/organization.svelte.js';

	interface Props {
		onclose: (joining: boolean) => void;
	}

	let { onclose }: Props = $props();

	let field = $state<TextField>();
	let code = $state('');
	let looking = $state(false);
	let problem = $state('');

	$effect(() => field?.focus());

	async function look() {
		if (!code.trim() || looking) return;
		looking = true;
		problem = '';
		try {
			await organization.fromCode(code);
			onclose(true);
		} catch (error) {
			problem = String(error);
		} finally {
			looking = false;
		}
	}
</script>

<Dialog title={t('setup-organization-code-title')} description={t('setup-organization-code-description')} onclose={() => onclose(false)}>
	<TextField
		bind:this={field}
		bind:value={code}
		label={t('setup-organization-code')}
		placeholder="acme.example/k7q4m2"
		inputmode="url"
		autocomplete="off"
		error={problem}
		disabled={looking}
		onkeydown={(event) => event.key === 'Enter' && void look()}
	/>
	{#snippet actions()}
		<button type="button" class="button" disabled={looking} onclick={() => onclose(false)}>{t('setup-organization-cancel')}</button>
		<button type="button" class="button primary" disabled={!code.trim() || looking} onclick={look}>{#if looking}<Spinner />{/if}{t('setup-continue')}</button>
	{/snippet}
</Dialog>
