<script lang="ts">
	import { t } from '@luft/i18n';
	import type { AppUpdate } from '#lib/bindings.js';
	import { updateJob } from '#lib/app/jobs.js';
	import { navigation } from '#lib/state/navigation.svelte.js';
	import { operations } from '#lib/state/operations.svelte.js';

	let { update }: { update: AppUpdate } = $props();
</script>

{#if update.store?.widens}
	<button type="button" class="button" onclick={() => navigation.push({ page: 'app', target: { installed: update.key }, name: update.name })}>{t('updates-review')}</button>
{:else}
	<button type="button" class="button" onclick={() => operations.run(update.key, update.name, updateJob(update))}>{t('updates-update')}</button>
{/if}
