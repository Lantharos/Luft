<script lang="ts">
	import AppWindow from '@luft/symbols/icons/app-window';
	import Mic from '@luft/symbols/icons/mic';
	import Search from '@luft/symbols/icons/search';
	import X from '@luft/symbols/icons/x';
	import { t } from '@luft/i18n';
	import { AppIcon } from '@luft/ui';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { commands } from '#lib/bindings.js';
	import type { App } from '#lib/bindings.js';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import ChooseAppDialog from '#lib/panels/system/apps/ChooseAppDialog.svelte';

	type Press = 'search' | 'app' | 'nothing';
	type CopilotKey = { press: Press; app: string; hold: boolean };

	const PRESSES: { value: Press; label: string }[] = [
		{ value: 'search', label: 'settings-keyboard-copilot-open-gust' },
		{ value: 'app', label: 'settings-keyboard-copilot-open-app' },
		{ value: 'nothing', label: 'settings-keyboard-copilot-nothing' }
	];
	const PRESS_ICONS = { search: Search, app: AppWindow, nothing: X };

	const key = useSettings<CopilotKey>('com.lantharos.luft.copilot-key', ['press', 'app', 'hold']);
	const dictation = useSettings<{ enabled: boolean }>('com.lantharos.luft.dictation', ['enabled']);

	let apps = $state<App[]>([]);
	let choosing = $state(false);

	let press = $derived(key.values.press ?? 'search');
	let chosen = $derived(apps.find((app) => app.id === key.values.app));

	void commands.appsInstalled().then((list) => (apps = list));

	async function pick(value: Press) {
		await key.set('press', value);
		if (value === 'app' && !chosen) choosing = true;
	}

	async function choose(id: string) {
		choosing = false;
		await key.set('app', id);
	}
</script>

<Group title={t('settings-keyboard-copilot')}>
	<OptionTiles title={t('settings-keyboard-copilot-press')} options={PRESSES.map((option) => ({ ...option, label: t(option.label) }))} value={press} onchange={pick}>
		{#snippet visual(option)}
			{#if option.value === 'app' && chosen}
				<AppIcon icon={chosen.icon} id={chosen.id} size={30} />
			{:else}
				{const Icon = $derived(PRESS_ICONS[option.value])}
				<Icon size={26} />
			{/if}
		{/snippet}
	</OptionTiles>
	<Dash>
		{#if press === 'app'}
			<Card title={t('settings-keyboard-copilot-app')}>
				{#snippet action()}
					<button type="button" class="button" onclick={() => (choosing = true)}>{chosen ? t('settings-keyboard-copilot-change') : t('settings-keyboard-copilot-choose')}</button>
				{/snippet}
				<span class="truncate text-[15px] font-medium">{chosen?.name ?? t('settings-keyboard-copilot-no-app')}</span>
			</Card>
		{/if}
		<ToggleTile
			title={t('settings-keyboard-copilot-hold')}
			description={dictation.values.enabled ? t('settings-keyboard-copilot-hold-description') : t('settings-keyboard-copilot-hold-off')}
			icon={Mic}
			checked={key.values.hold ?? true}
			onchange={(on) => key.set('hold', on)}
		/>
	</Dash>
</Group>

{#if choosing}
	<ChooseAppDialog title={t('settings-keyboard-copilot-choose-app')} description={t('settings-keyboard-copilot-choose-app-description')} onchoose={choose} onclose={() => (choosing = false)} />
{/if}
