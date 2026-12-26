<script lang="ts">
	import Ellipsis from '@luft/symbols/icons/ellipsis';
	import { t } from '@luft/i18n';
	import { AppIcon, ConfirmDialog, MenuButton, MenuItem } from '@luft/ui';
	import type { AppStore } from '#lib/bindings.js';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import { forgetApp } from '../api';

	let { stores, refresh }: { stores: AppStore[]; refresh: () => Promise<void> } = $props();

	let forgetting = $state<AppStore | null>(null);

	async function forget(store: AppStore) {
		const forgotten = await forgetApp(store.key);
		await refresh();
		return forgotten;
	}
</script>

<Group title={t('settings-passwords-stores')}>
	<Dash>
		{#each stores as store (store.key)}
			<div class="store" style:--span={2}>
				<div class="flex items-start justify-between">
					<AppIcon icon={store.icon} id={store.id ?? undefined} size={40} />
					<MenuButton class="icon-button -mt-1 -mr-2" label={t('settings-passwords-forget-for', { app: store.name })} align="end">
						{#snippet trigger()}<Ellipsis size={18} />{/snippet}
						{#snippet children(close)}
							<MenuItem danger onclick={() => ((forgetting = store), close())}>{t('settings-passwords-forget')}</MenuItem>
						{/snippet}
					</MenuButton>
				</div>
				<div class="flex min-w-0 flex-col">
					<span class="truncate text-[15px] font-semibold">{store.name}</span>
					<span class="truncate text-[13px] text-[var(--text-muted)]">{t('settings-passwords-stores-count', { count: store.secrets })}</span>
				</div>
			</div>
		{/each}
	</Dash>
</Group>

{#if forgetting}
	{const store = $derived(forgetting)}
	<ConfirmDialog
		title={t('settings-passwords-forget-title', { app: store.name })}
		description={t('settings-passwords-forget-description', { app: store.name })}
		action={t('settings-passwords-forget')}
		danger
		run={() => forget(store)}
		onclose={() => (forgetting = null)}
	/>
{/if}

<style>
	.store {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 14px;
		padding: 16px 18px 15px;
		border-radius: 22px;
		background: var(--card);
	}
</style>
