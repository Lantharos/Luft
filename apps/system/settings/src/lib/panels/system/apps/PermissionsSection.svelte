<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '@luft/i18n';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import PermissionApp from './PermissionApp.svelte';
	import { Permissions } from './permissions.svelte';

	const permissions = new Permissions();

	onMount(() => permissions.start());
</script>

{#if permissions.apps.length}
	<Group title={t('settings-apps-permissions')}>
		<Dash>
			{#each permissions.apps as app (app.id)}
				<PermissionApp {app} {permissions} />
			{/each}
		</Dash>
	</Group>

	{#if permissions.error}
		<p class="-mt-4 px-2 text-[13px] text-[var(--danger)]">{permissions.error}</p>
	{/if}
{/if}
