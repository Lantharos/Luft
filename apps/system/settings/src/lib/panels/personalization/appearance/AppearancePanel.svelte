<script lang="ts">
	import { app } from '#lib/state/app.svelte.js';
	import CursorStore from './cursors/CursorStore.svelte';
	import { customise } from './customise';
	import FontsPage from './fonts/FontsPage.svelte';
</script>

{#if app.section === 'cursors'}
	<CursorStore onclose={() => customise()} />
{:else if app.section === 'fonts'}
	<FontsPage onclose={() => customise()} />
{/if}
