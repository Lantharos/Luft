<script lang="ts">
	import { managed } from '@luft/organization';
	import { t } from '@luft/i18n';
	import StepFrame from '#lib/components/StepFrame.svelte';
	import { flow } from '#lib/state/flow.svelte.js';
	import { organization } from '#lib/state/organization.svelte.js';

	let name = $derived(organization.joining?.name ?? '');
	let decided = $derived(organization.joining ? managed(organization.joining.policy) : []);
</script>

{#if organization.joining}
	<StepFrame title={t('setup-organization-title', { organization: name })} description={t('setup-organization-description', { organization: name })}>
		{#if decided.length}
			<ul class="flex flex-col gap-2.5 text-[14px] text-[var(--text-soft)]">
				{#each decided as line (line)}
					<li>{line}</li>
				{/each}
			</ul>
		{:else}
			<p class="text-[14px] text-[var(--text-soft)]">{t('setup-organization-nothing', { organization: name })}</p>
		{/if}
		{#snippet actions()}
			<button type="button" class="button primary large px-6" onclick={() => flow.next()}>{t('setup-continue')}</button>
		{/snippet}
	</StepFrame>
{:else}
	<StepFrame title={t('setup-organization-unusable-title')} description={t('setup-organization-unusable-description')}>
		<p class="text-[14px] text-[var(--text-soft)]">{organization.unusable}</p>
		{#snippet actions()}
			<button type="button" class="button primary large px-6" onclick={() => flow.next()}>{t('setup-continue')}</button>
		{/snippet}
	</StepFrame>
{/if}
