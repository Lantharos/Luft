<script lang="ts">
	import { t } from '@luft/i18n';
	import ArrowDown from '@luft/symbols/icons/arrow-down';
	import ArrowUp from '@luft/symbols/icons/arrow-up';
	import Pencil from '@luft/symbols/icons/pencil';
	import X from '@luft/symbols/icons/x';
	import { IconButton, Row, Section } from '@luft/ui';
	import { commands } from '#lib/bindings.js';
	import Group from '#lib/components/cards/Group.svelte';
	import HeadButton from '#lib/components/cards/HeadButton.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import AddSourceDialog from './AddSourceDialog.svelte';
	import { openKeyboards } from './api';
	import ShortcutButton from '../shortcuts/keys/ShortcutButton.svelte';
	import type { Binding, ShortcutStore } from '../shortcuts/store.svelte';
	import { fromLayout, fromMethod, type Source } from '../../../../../../adler/keyboard/source';

	type Setting = [string, string];

	interface Props {
		store: ShortcutStore;
		onrecord: (binding: Binding) => void;
	}

	let { store, onrecord }: Props = $props();

	const inputSources = useSettings<{ sources: Setting[] }>('org.gnome.desktop.input-sources', ['sources']);

	let available = $state.raw<Source[]>([]);
	let keyboardsInstalled = $state(false);
	let adding = $state(false);

	let known = $derived(new Map(available.map((source) => [`${source.type}:${source.id}`, source])));
	let sources = $derived(inputSources.values.sources ?? []);
	let addable = $derived(available.filter((source) => !sources.some(([type, id]) => type === source.type && id === source.id)));
	let switcher = $derived(store.find('org.gnome.desktop.wm.keybindings', 'switch-input-source'));

	function move(index: number, step: number) {
		const next = [...sources];
		[next[index], next[index + step]] = [next[index + step], next[index]];
		void inputSources.set('sources', next);
	}

	function remove(index: number) {
		void inputSources.set('sources', sources.filter((_, position) => position !== index));
	}

	function add(source: Source) {
		adding = false;
		void inputSources.set('sources', [...sources, [source.type, source.id]]);
	}

	async function refresh() {
		const [layouts, methods] = await Promise.all([commands.keyboardLayouts(), commands.keyboardInputMethods().catch(() => [])]);
		available = [...layouts.map(fromLayout), ...methods.map(fromMethod)];
	}

	void refresh();
	void commands.keyboardsInstalled().then((installed) => (keyboardsInstalled = installed));
</script>

<svelte:window onfocus={() => void refresh()} />

<Group title={t('settings-keyboard-sources')}>
	{#snippet action()}
		<HeadButton label={t('settings-keyboard-add-source-button')} onclick={() => (adding = true)} />
	{/snippet}
	<Section description={t('settings-keyboard-sources-description')}>
		{#each sources as [type, id], index (`${type}:${id}`)}
			{const source = $derived(known.get(`${type}:${id}`))}
			<Row title={source?.name ?? id}>
				{#if keyboardsInstalled && source?.link}
					{const link = $derived(source.link)}
					<IconButton icon={Pencil} label={t('settings-keyboard-source-edit')} onclick={() => void openKeyboards(link)} />
				{/if}
				<IconButton icon={ArrowUp} label={t('settings-keyboard-source-up')} disabled={index === 0} onclick={() => move(index, -1)} />
				<IconButton icon={ArrowDown} label={t('settings-keyboard-source-down')} disabled={index === sources.length - 1} onclick={() => move(index, 1)} />
				<IconButton icon={X} label={t('settings-keyboard-source-remove')} disabled={sources.length === 1} onclick={() => remove(index)} />
			</Row>
		{/each}
		{#if switcher && sources.length > 1}
			<Row title={t('settings-keyboard-switch-source')}>
				<ShortcutButton accelerators={switcher.accelerators} label={switcher.name} onclick={() => onrecord(switcher)} />
			</Row>
		{/if}
	</Section>
</Group>

{#if adding}
	<AddSourceDialog sources={addable} onadd={add} onclose={() => (adding = false)} />
{/if}
