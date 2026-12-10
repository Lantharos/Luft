<script lang="ts">
	import Keyboard from '@luft/symbols/icons/keyboard';
	import Mic from '@luft/symbols/icons/mic';
	import PenLine from '@luft/symbols/icons/pen-line';
	import { t } from '@luft/i18n';
	import { commands, events, type PrintersState } from '#lib/bindings.js';
	import MoreButton from '#lib/components/tiles/MoreButton.svelte';
	import NavGrid from '#lib/components/tiles/NavGrid.svelte';
	import NavTile from '#lib/components/tiles/NavTile.svelte';
	import ExtensionRows from '#lib/panels/personalization/extensions/ExtensionRows.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { hardware } from '#lib/state/hardware.svelte.js';
	import DictationPage from './input/dictation/DictationPage.svelte';
	import CopilotKeySection from './input/keyboard/CopilotKeySection.svelte';
	import InputSources from './input/keyboard/InputSources.svelte';
	import OwnLayouts from './input/keyboard/OwnLayouts.svelte';
	import TypingSection from './input/keyboard/TypingSection.svelte';
	import MouseSection from './input/pointing/MouseSection.svelte';
	import TouchpadSection from './input/pointing/TouchpadSection.svelte';
	import RecordDialog from './input/shortcuts/RecordDialog.svelte';
	import ShortcutsPage from './input/shortcuts/ShortcutsPage.svelte';
	import { ShortcutStore, type Binding } from './input/shortcuts/store.svelte';
	import PenPage from './pen/PenPage.svelte';
	import { jobsFor } from './printers/describe';
	import PrinterPage from './printers/PrinterPage.svelte';
	import PrintersSection from './printers/PrintersSection.svelte';

	const store = new ShortcutStore();
	const dictation = useSettings<{ enabled: boolean }>('com.lantharos.kestrel.dictation', ['enabled']);

	let recording = $state<Binding | null>(null);
	let printers = $state<PrintersState | null>(null);
	let printer = $state<string | null>(null);

	let opened = $derived(printers?.printers.find((candidate) => candidate.name === printer));

	$effect(() => {
		void commands.printersState().then((current) => (printers = current));
		return events.printersChanged((current) => (printers = current));
	});

	const record = (binding: Binding) => (recording = binding);
	const close = () => (app.section = null);
</script>

{#if opened && printers}
	<PrinterPage printer={opened} jobs={jobsFor(opened.name, printers.jobs)} onclose={() => (printer = null)} />
{:else if app.section === 'dictation'}
	<DictationPage {store} onrecord={record} onclose={close} />
{:else if app.section === 'shortcuts'}
	<ShortcutsPage {store} onrecord={record} onclose={close} />
{:else if app.section === 'pen' && hardware.present?.pen}
	<PenPage onclose={close} />
{:else}
	<NavGrid>
		<NavTile title={t('settings-shortcuts-title')} icon={Keyboard} tint="devices" onclick={() => (app.section = 'shortcuts')} />
		<NavTile
			title={t('settings-dictation-title')}
			icon={Mic}
			tint="devices"
			value={dictation.values.enabled ? t('settings-keyboard-dictation-on') : t('settings-keyboard-dictation-off')}
			onclick={() => (app.section = 'dictation')}
		/>
		{#if hardware.present?.pen}
			<NavTile title={t('settings-page-pen')} icon={PenLine} tint="devices" onclick={() => (app.section = 'pen')} />
		{/if}
	</NavGrid>
	<InputSources {store} onrecord={record} />
	{#if hardware.present?.mouse}
		<MouseSection />
	{/if}
	{#if hardware.present?.touchpad}
		<TouchpadSection />
	{/if}
	{#if printers}
		<PrintersSection known={printers} focused={app.section === 'printers'} onopen={(name) => (printer = name)} />
	{/if}
	<ExtensionRows page="input" />
	<MoreButton title={t('settings-devices-more')}>
		<TypingSection />
		{#if hardware.present?.copilotKey}
			<CopilotKeySection />
		{/if}
		<OwnLayouts />
	</MoreButton>
{/if}

{#if recording}
	<RecordDialog {store} binding={recording} onclose={() => (recording = null)} />
{/if}
