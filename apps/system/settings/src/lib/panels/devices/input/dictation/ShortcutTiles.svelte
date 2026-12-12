<script lang="ts">
	import Keyboard from '@luft/symbols/icons/keyboard';
	import MicOff from '@luft/symbols/icons/mic-off';
	import { t } from '@luft/i18n';
	import OptionTiles from '#lib/components/tiles/OptionTiles.svelte';
	import { canonical, labels } from '../shortcuts/keys/accelerator';
	import Keys from '../shortcuts/keys/Keys.svelte';
	import type { Binding, ShortcutStore } from '../shortcuts/store.svelte';

	type ShortcutChoice = 'chord' | 'custom' | 'off';

	interface Props {
		store: ShortcutStore;
		binding: Binding | undefined;
		onrecord: (binding: Binding) => void;
	}

	let { store, binding, onrecord }: Props = $props();

	const SUPER_ALT = '<Super><Alt>';

	let accelerators = $derived(binding?.accelerators ?? []);
	let shortcut = $derived<ShortcutChoice>(
		!accelerators.length ? 'off' : accelerators.length === 1 && canonical(accelerators[0]) === canonical(SUPER_ALT) ? 'chord' : 'custom'
	);
	let options = $derived<{ value: ShortcutChoice; label: string }[]>([
		{ value: 'chord', label: labels(SUPER_ALT).join(' + ') },
		{ value: 'custom', label: shortcut === 'custom' ? t('settings-dictation-shortcut-own') : t('settings-dictation-shortcut-another') },
		{ value: 'off', label: t('settings-dictation-shortcut-off') }
	]);

	async function pick(choice: ShortcutChoice) {
		if (!binding) return;
		if (choice === 'custom') onrecord(binding);
		else await store.assign(binding, choice === 'chord' ? [SUPER_ALT] : []);
	}
</script>

<OptionTiles title={t('settings-dictation-shortcut')} {options} value={shortcut} disabled={!binding} onchange={pick}>
	{#snippet visual(option)}
		{#if option.value === 'chord'}
			<Keys accelerators={[SUPER_ALT]} />
		{:else if option.value === 'custom' && shortcut === 'custom'}
			<Keys {accelerators} />
		{:else if option.value === 'custom'}
			<Keyboard size={26} />
		{:else}
			<MicOff size={26} />
		{/if}
	{/snippet}
</OptionTiles>
