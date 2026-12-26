<script lang="ts">
	import { appWindow } from '@lantharos/sabine';
	import { t } from '@luft/i18n';
	import { IconButton, MenuButton, MenuItem, MenuSeparator } from '@luft/ui';
	import Camera from '@luft/symbols/icons/camera';
	import CopyPlus from '@luft/symbols/icons/copy-plus';
	import Ellipsis from '@luft/symbols/icons/ellipsis';
	import ExternalLink from '@luft/symbols/icons/external-link';
	import Pause from '@luft/symbols/icons/pause';
	import Play from '@luft/symbols/icons/play';
	import { snapshotName } from '#lib/format.js';
	import { commands, type Machine } from '#lib/bindings.js';
	import { dialogs } from '#lib/state/dialogs.svelte.js';
	import { isAgents, machines } from '#lib/state/machines.svelte.js';
	import { popouts } from '#lib/state/popouts.svelte.js';
	import BusyIconButton from './BusyIconButton.svelte';

	interface Props {
		machine: Machine;
	}

	let { machine }: Props = $props();

	let id = $derived(machine.id);
	let state = $derived(machine.state);
	let live = $derived(state === 'running' || state === 'paused');
	let stopped = $derived(state === 'off' || state === 'asleep');
	let accelerated = $derived(machine.graphics === 'accelerated');

	const snapshot = () => machines.run(() => commands.snapshot({ id, name: snapshotName() }));
	const popOut = () => machines.run(() => appWindow.open(`index.html?machine=${encodeURIComponent(id)}`));
</script>

{#if live && !accelerated}
	{#if state === 'paused'}
		<BusyIconButton icon={Play} label={t('terrarium-resume')} run={() => machines.run(() => commands.resume({ id }))} />
	{:else}
		<BusyIconButton icon={Pause} label={t('terrarium-pause')} run={() => machines.run(() => commands.pause({ id }))} />
	{/if}
{/if}
{#if isAgents(machine)}
	<IconButton icon={CopyPlus} label={t('terrarium-fork')} onclick={() => dialogs.open({ kind: 'fork', machine })} />
{/if}
{#if !accelerated && (live || stopped)}
	<BusyIconButton icon={Camera} label={t('terrarium-snapshot')} run={snapshot} />
{/if}
{#if live && !isAgents(machine) && !popouts.open.has(id)}
	<BusyIconButton icon={ExternalLink} label={t('terrarium-pop-out')} run={popOut} />
{/if}
<MenuButton label={t('terrarium-more')} class="icon-button" align="end" minWidth={220}>
	{#snippet trigger()}
		<Ellipsis size={18} />
	{/snippet}
	{#snippet children(close)}
		{const act = $derived((task: () => Promise<unknown>) => (close(), void machines.run(task)))}
		{const ask = $derived((open: () => void) => (close(), open()))}
		{#if stopped}
			<MenuItem onclick={() => act(() => commands.start({ id }))}>{state === 'asleep' ? t('terrarium-wake') : t('terrarium-start')}</MenuItem>
		{/if}
		{#if state === 'asleep'}
			<MenuItem onclick={() => ask(() => dialogs.open({ kind: 'turn-off', machine }))}>{t('terrarium-turn-off-asleep')}</MenuItem>
		{/if}
		{#if live}
			{#if !accelerated}
				<MenuItem onclick={() => act(() => commands.sleep({ id }))}>{t('terrarium-sleep')}</MenuItem>
			{/if}
			<MenuItem onclick={() => act(() => commands.restart({ id }))}>{t('terrarium-restart')}</MenuItem>
			<MenuItem onclick={() => act(() => commands.stop({ id, force: false }))}>{t('terrarium-shut-down')}</MenuItem>
			<MenuItem onclick={() => act(() => commands.stop({ id, force: true }))}>{t('terrarium-turn-off')}</MenuItem>
		{/if}
		{#if state === 'stopping'}
			<MenuItem onclick={() => act(() => commands.stop({ id, force: true }))}>{t('terrarium-turn-off')}</MenuItem>
		{/if}
		<MenuSeparator />
		<MenuItem onclick={() => ask(() => dialogs.open({ kind: 'rename', machine }))}>{t('terrarium-rename')}</MenuItem>
		{#if !isAgents(machine)}
			<MenuItem onclick={() => ask(() => dialogs.open({ kind: 'fork', machine }))}>{t('terrarium-fork')}</MenuItem>
		{/if}
		<MenuItem onclick={() => ask(() => dialogs.open({ kind: 'settings', machine }))}>{t('terrarium-settings')}</MenuItem>
		<MenuSeparator />
		<MenuItem danger onclick={() => ask(() => dialogs.open({ kind: 'delete', machine }))}>{t('terrarium-delete')}</MenuItem>
	{/snippet}
</MenuButton>
