<script lang="ts">
	import { app } from '#lib/state/app.svelte.js';
	import SystemOverview from './overview/SystemOverview.svelte';
	import UpdatesPage from './updates/UpdatesPage.svelte';
</script>

{#if app.section === 'update-settings'}
	<UpdatesPage onclose={() => (app.section = null)} />
{:else}
	<SystemOverview onupdates={() => (app.section = 'update-settings')} />
{/if}
