<script lang="ts">
	import AppWindow from '@luft/symbols/icons/app-window';
	import { t } from '@luft/i18n';
	import type { Access } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import HistorySection from './HistorySection.svelte';
	import StoreTiles from './StoreTiles.svelte';

	interface Props {
		access: Access;
		problem: string;
		refresh: () => Promise<void>;
		onclose: () => void;
	}

	let { access, problem, refresh, onclose }: Props = $props();
</script>

<SubPage title={t('settings-passwords-apps')} {onclose}>
	{#if problem}
		<p class="-my-3 px-2 text-[13px] text-[var(--danger)]">{problem}</p>
	{/if}

	<div class="flex">
		<Card title={t('settings-passwords-apps-allowed')} icon={AppWindow} span={6} onclick={() => app.open('apps')}>
			<span class="text-[13.5px] text-[var(--text-soft)]">{t('settings-passwords-apps-allowed-hint')}</span>
		</Card>
	</div>

	{#if access.stores.length}
		<StoreTiles stores={access.stores} {refresh} />
	{/if}

	{#if access.history.length}
		<HistorySection history={access.history} {refresh} />
	{/if}
</SubPage>
