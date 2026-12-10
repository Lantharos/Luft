<script lang="ts">
	import { t } from '@luft/i18n';
	import { Row, Section, Select, Switch } from '@luft/ui';
	import type { Displays } from '#lib/bindings.js';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
	import { modeOf, monitorOf, pickMode, touchTaskbarOffered, variableRefreshOffered, type Draft, type Output } from '../config';

	type VariableRefresh = 'off' | 'games' | 'fullscreen';

	interface Props {
		displays: Displays;
		draft: Draft;
		output: Output;
		mirrorable: boolean;
		onmirror: (on: boolean) => void;
	}

	let { displays, draft, output, mirrorable, onmirror }: Props = $props();

	const kestrel = useSettings<{ 'variable-refresh': Exclude<VariableRefresh, 'off'>; 'touch-taskbar-off': string[] }>(KESTREL_SCHEMA, [
		'variable-refresh',
		'touch-taskbar-off'
	]);

	let monitor = $derived(monitorOf(displays, output.connector));
	let mode = $derived(modeOf(displays, output));
	let variable = $derived(variableRefreshOffered(displays, draft, output));
	let touch = $derived(touchTaskbarOffered(displays, draft, output));
	let touchOff = $derived(kestrel.values['touch-taskbar-off'] ?? []);
	let choices = $derived<{ value: VariableRefresh; label: string }[]>([
		{ value: 'off', label: t('settings-display-variable-refresh-off') },
		{ value: 'games', label: t('settings-display-variable-refresh-games') },
		{ value: 'fullscreen', label: t('settings-display-variable-refresh-fullscreen') }
	]);

	function setTouchTaskbar(on: boolean) {
		const others = touchOff.filter((key) => key !== monitor.key);
		kestrel.set('touch-taskbar-off', on ? others : [...others, monitor.key]);
	}

	function setVariableRefresh(choice: VariableRefresh) {
		if (choice !== 'off') kestrel.set('variable-refresh', choice);
		if (mode.variable !== (choice !== 'off')) output.mode = pickMode(monitor, mode, mode.refresh, choice !== 'off').id;
	}
</script>

<Section>
	{#if mirrorable}
		<Row title={t('settings-display-mirror')} description={t('settings-display-mirror-description')}>
			<Switch label={t('settings-display-mirror')} checked={draft.mirrored} onchange={onmirror} />
		</Row>
	{/if}
	{#if variable}
		<Row title={t('settings-display-variable-refresh')} description={t('settings-display-variable-refresh-description')}>
			<Select label={t('settings-display-variable-refresh')} options={choices} value={mode.variable ? (kestrel.values['variable-refresh'] ?? 'games') : 'off'} onchange={setVariableRefresh} />
		</Row>
	{/if}
	{#if touch}
		<Row title={t('settings-display-touch-taskbar')} description={t('settings-display-touch-taskbar-description')}>
			<Switch label={t('settings-display-touch-taskbar')} checked={!touchOff.includes(monitor.key)} onchange={setTouchTaskbar} />
		</Row>
	{/if}
</Section>
