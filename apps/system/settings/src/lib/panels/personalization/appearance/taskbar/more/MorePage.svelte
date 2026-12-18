<script lang="ts">
	import { t } from '@luft/i18n';
	import { onDestroy } from 'svelte';
	import { Row, Section, Select, Switch } from '@luft/ui';
	import { commands, events } from '#lib/bindings.js';
	import type { Displays } from '#lib/bindings.js';
	import Bell from '@luft/symbols/icons/bell';
	import Bookmark from '@luft/symbols/icons/bookmark';
	import Layers from '@luft/symbols/icons/layers';
	import Monitor from '@luft/symbols/icons/monitor';
	import AppWindow from '@luft/symbols/icons/app-window';
	import Dash from '#lib/components/cards/Dash.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
	import { TASKBAR_KEYS, type TaskbarSettings } from '../options';
	import { AUTO_HIDE } from './options';

	let { onclose }: { onclose: () => void } = $props();

	const settings = useSettings<TaskbarSettings>(KESTREL_SCHEMA, TASKBAR_KEYS);

	let displays = $state(1);
	const receiveDisplays = (state: Displays) => (displays = state.logical.length);
	void commands.displayState().then(receiveDisplays);
	onDestroy(events.displayChanged(receiveDisplays));

	let values = $derived(settings.values);
	let shown = $derived(values['taskbar-shown'] ?? true);
	let everyDisplay = $derived((values['taskbar-displays'] ?? 'all') === 'all');
	let autoHide = $derived(AUTO_HIDE.map((option) => ({ value: option.value, label: t(option.label) })));
</script>

<SubPage title={t('settings-taskbar-more')} {onclose}>
	<Section>
		<Row title={t('settings-taskbar-shown')} description={shown ? undefined : t('settings-taskbar-hidden-description')}>
			<Switch label={t('settings-taskbar-shown')} checked={shown} onchange={(on) => settings.set('taskbar-shown', on)} />
		</Row>
		{#if shown}
			<Row title={t('settings-taskbar-auto-hide')}>
				<Select label={t('settings-taskbar-auto-hide')} options={autoHide} value={values['taskbar-auto-hide'] ?? 'never'} onchange={(value) => settings.set('taskbar-auto-hide', value)} />
			</Row>
		{/if}
	</Section>

	{#if shown}
		<Dash>
			<ToggleTile title={t('settings-taskbar-show-pinned')} icon={Bookmark} checked={values['taskbar-show-pinned'] ?? true} onchange={(on) => settings.set('taskbar-show-pinned', on)} />
			<ToggleTile title={t('settings-taskbar-badges')} icon={Bell} checked={values['taskbar-badges'] ?? true} onchange={(on) => settings.set('taskbar-badges', on)} />
			<ToggleTile
				title={t('settings-taskbar-per-workspace')}
				icon={Layers}
				span={6}
				checked={values['taskbar-windows-per-workspace'] ?? false}
				onchange={(on) => settings.set('taskbar-windows-per-workspace', on)}
			/>
			{#if displays > 1}
				<ToggleTile title={t('settings-taskbar-every-display')} icon={Monitor} checked={everyDisplay} onchange={(on) => settings.set('taskbar-displays', on ? 'all' : 'primary')} />
				{#if everyDisplay}
					<ToggleTile
						title={t('settings-taskbar-per-display')}
						icon={AppWindow}
						checked={values['taskbar-windows-per-display'] ?? false}
						onchange={(on) => settings.set('taskbar-windows-per-display', on)}
					/>
				{/if}
			{/if}
		</Dash>
	{/if}
</SubPage>
