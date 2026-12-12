<script lang="ts">
	import Bell from '@luft/symbols/icons/bell';
	import LayoutGrid from '@luft/symbols/icons/layout-grid';
	import Mic from '@luft/symbols/icons/mic';
	import MicOff from '@luft/symbols/icons/mic-off';
	import SlidersHorizontal from '@luft/symbols/icons/sliders-horizontal';
	import Speaker from '@luft/symbols/icons/speaker';
	import Volume2 from '@luft/symbols/icons/volume-2';
	import VolumeX from '@luft/symbols/icons/volume-x';
	import { t } from '@luft/i18n';
	import { onDestroy } from 'svelte';
	import { Row, Section, Select, Slider } from '@luft/ui';
	import { commands, events } from '#lib/bindings.js';
	import type { DeviceView, Direction, Port, SoundSnapshot } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import ToggleTile from '#lib/components/cards/ToggleTile.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import MoreButton from '#lib/components/tiles/MoreButton.svelte';
	import NavGrid from '#lib/components/tiles/NavGrid.svelte';
	import NavTile from '#lib/components/tiles/NavTile.svelte';
	import { percent } from '#lib/format.js';
	import ExtensionRows from '#lib/panels/personalization/extensions/ExtensionRows.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import AppsSection from './devices/AppsSection.svelte';
	import DeviceCard from './devices/DeviceCard.svelte';
	import DevicesSection from './devices/DevicesSection.svelte';
	import InputDots from './devices/InputDots.svelte';
	import { Meters } from './devices/meter.svelte';
	import OutputBars from './devices/OutputBars.svelte';
	import CustomSounds from './system/CustomSounds.svelte';
	import SystemSounds from './system/SystemSounds.svelte';

	const LOUD_MAX = 1.5;

	const loudness = useSettings<{ 'allow-volume-above-100-percent': boolean; 'event-sounds': boolean }>('org.gnome.desktop.sound', ['allow-volume-above-100-percent', 'event-sounds']);
	const meters = new Meters();

	let sound = $state<SoundSnapshot | null>(null);
	let page = $state<'apps' | 'devices' | null>(null);

	let max = $derived(loudness.values['allow-volume-above-100-percent'] ? LOUD_MAX : 1);
	let output = $derived(sound?.outputs.find((device) => device.name === sound?.defaultOutput));
	let input = $derived(sound?.inputs.find((device) => device.name === sound?.defaultInput));
	let playing = $derived(sound?.apps.length ?? 0);

	$effect(() => {
		if (page === 'apps' && !playing) page = null;
	});

	const connection = (port: Port) => (port.detected ? port.description : t('settings-sound-connection-undetected', { name: port.description }));

	function side(balance: number) {
		if (Math.abs(balance) < 0.005) return t('settings-sound-balance-center');
		const amount = { share: percent(Math.abs(balance)) };
		return balance < 0 ? t('settings-sound-balance-left', amount) : t('settings-sound-balance-right', amount);
	}

	onDestroy(events.soundChanged((next) => (sound = next)));
	let stopMeters: (() => void) | null = null;
	let open = true;
	void commands.soundStart().then(() => {
		if (open) stopMeters = meters.start();
	});
	onDestroy(() => {
		open = false;
		stopMeters?.();
	});
</script>

{#snippet portPicker(direction: Direction, device: DeviceView)}
	{#if device.ports.length > 1 && device.port}
		<Row title={direction === 'output' ? t('settings-sound-output-connection') : t('settings-sound-input-connection')}>
			<Select
				label={direction === 'output' ? t('settings-sound-output-connection') : t('settings-sound-input-connection')}
				options={device.ports.map((port) => ({ value: port.name, label: connection(port) }))}
				value={device.port}
				onchange={(port) => commands.soundSetPort({ direction, index: device.index, port })}
			/>
		</Row>
	{/if}
{/snippet}

{#if app.section === 'custom'}
	<SubPage title={t('settings-sound-custom')} onclose={() => (app.section = 'system')}>
		<CustomSounds />
	</SubPage>
{:else if app.section === 'system'}
	<SubPage title={t('settings-sound-system')} onclose={() => (app.section = null)}>
		<SystemSounds oncustomize={() => (app.section = 'custom')} />
	</SubPage>
{:else if sound && page === 'apps'}
	<SubPage title={t('settings-sound-apps')} onclose={() => (page = null)}>
		<AppsSection apps={sound.apps} outputs={sound.outputs} {max} />
	</SubPage>
{:else if sound && page === 'devices'}
	<SubPage title={t('settings-sound-profiles')} onclose={() => (page = null)}>
		<DevicesSection cards={sound.cards} />
	</SubPage>
{:else if sound}
	<div class="grid grid-cols-2 gap-3 [&>:last-child:nth-child(odd)]:col-span-2">
		{#if output}
			<DeviceCard direction="output" device={output} devices={sound.outputs} {max} icon={Speaker} mutedIcon={VolumeX}>
				{#snippet meter()}
					<OutputBars levels={output!.muted ? [] : meters.output} />
				{/snippet}
			</DeviceCard>
		{/if}
		{#if input}
			<DeviceCard direction="input" device={input} devices={sound.inputs} max={1} icon={Mic} mutedIcon={MicOff}>
				{#snippet meter()}
					<InputDots level={input!.muted ? 0 : meters.input} />
				{/snippet}
			</DeviceCard>
		{/if}
	</div>

	<NavGrid>
		{#if playing}
			<NavTile title={t('settings-sound-apps')} icon={LayoutGrid} tint="devices" value={t('settings-sound-apps-playing', { count: playing })} onclick={() => (page = 'apps')} />
		{/if}
		<NavTile
			title={t('settings-sound-system')}
			icon={Bell}
			tint="devices"
			value={t(loudness.values['event-sounds'] === false ? 'settings-sound-system-off' : 'settings-sound-system-on')}
			onclick={() => (app.section = 'system')}
		/>
		{#if sound.cards.length}
			<NavTile title={t('settings-sound-profiles')} icon={SlidersHorizontal} tint="devices" onclick={() => (page = 'devices')} />
		{/if}
	</NavGrid>

	{#if output}
		<Dash>
			{#if output.balance !== null}
				<Card title={t('settings-sound-balance')} span={4}>
					{#snippet action()}<span class="text-[var(--text-soft)]">{side(output!.balance!)}</span>{/snippet}
					<div class="flex items-center gap-3 text-[var(--text-muted)]">
						<Speaker size={16} class="-scale-x-100" />
						<div class="min-w-0 flex-1">
							<Slider
								label={t('settings-sound-balance')}
								min={-1}
								max={1}
								value={output.balance}
								format={side}
								oninput={(balance) => commands.soundSetBalance({ index: output!.index, balance })}
								onchange={(balance) => commands.soundSetBalance({ index: output!.index, balance })}
							/>
						</div>
						<Speaker size={16} />
					</div>
				</Card>
			{/if}
			<ToggleTile
				title={t('settings-sound-louder')}
				description={t('settings-sound-louder-description')}
				icon={Volume2}
				checked={max > 1}
				span={2}
				onchange={(on) => loudness.set('allow-volume-above-100-percent', on)}
			/>
		</Dash>
	{/if}

	<ExtensionRows page="sound" />

	{#if (output && output.ports.length > 1) || (input && input.ports.length > 1)}
		<MoreButton title={t('settings-sound-more')}>
			<Section>
				{#if output}{@render portPicker('output', output)}{/if}
				{#if input}{@render portPicker('input', input)}{/if}
			</Section>
		</MoreButton>
	{/if}
{/if}
