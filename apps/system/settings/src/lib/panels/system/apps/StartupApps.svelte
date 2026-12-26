<script lang="ts">
	import { t } from '@luft/i18n';
	import X from '@luft/symbols/icons/x';
	import { AppIcon, IconButton, Switch } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import type { Entry } from '#lib/bindings.js';
	import AddTile from '#lib/components/cards/AddTile.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ChooseAppDialog from './ChooseAppDialog.svelte';
	import ReopenTile from './ReopenTile.svelte';

	let apps = $state<Entry[]>([]);
	let adding = $state(false);

	async function load() {
		apps = await commands.appsStartup();
	}

	async function toggle(app: Entry, enabled: boolean) {
		app.enabled = enabled;
		try {
			await commands.appsStartupSet({ id: app.id, enabled });
		} finally {
			await load();
		}
	}

	async function remove(app: Entry) {
		await commands.appsStartupRemove({ id: app.id });
		await load();
	}

	async function add(id: string) {
		adding = false;
		await commands.appsStartupAdd({ app: id });
		await load();
	}

	void load();
</script>

<Group title={t('settings-apps-startup')}>
	<Dash>
		{#each apps as app (app.id)}
			<div class={['startup', { on: app.enabled }]} style:--span={2}>
				<AppIcon icon={app.icon} id={app.id} size={30} />
				<span class="min-w-0 flex-1 truncate text-[13.5px]">{app.name}</span>
				{#if app.removable}
					<IconButton icon={X} label={t('settings-apps-startup-remove', { app: app.name })} onclick={() => remove(app)} />
				{/if}
				<Switch label={t('settings-apps-startup-app', { app: app.name })} checked={app.enabled} onchange={(enabled) => toggle(app, enabled)} />
			</div>
		{/each}
		<AddTile title={t('settings-apps-startup-add')} span={2} onclick={() => (adding = true)} />
		<ReopenTile />
	</Dash>
</Group>

{#if adding}
	<ChooseAppDialog
		title={t('settings-apps-startup-add-title')}
		exclude={apps.filter((app) => app.enabled).map((app) => app.id)}
		onchoose={add}
		onclose={() => (adding = false)}
	/>
{/if}

<style>
	.startup {
		display: flex;
		min-width: 0;
		min-height: 60px;
		align-items: center;
		gap: 10px;
		padding: 10px 12px 10px 14px;
		border-radius: 18px;
		background: var(--card);
	}
</style>
