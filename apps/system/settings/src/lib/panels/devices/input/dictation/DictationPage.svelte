<script lang="ts">
	import Mic from '@luft/symbols/icons/mic';
	import { i18n, t } from '@luft/i18n';
	import { onDestroy } from 'svelte';
	import { Row, Section, Select, Switch } from '@luft/ui';
	import { commands, events } from '#lib/bindings.js';
	import type { Model, Overview } from '#lib/bindings.js';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import StateHero from '#lib/components/cards/StateHero.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { useSettings } from '#lib/state/gsettings.svelte.js';
	import { hardware } from '#lib/state/hardware.svelte.js';
	import { labels } from '../shortcuts/keys/accelerator';
	import type { Binding, ShortcutStore } from '../shortcuts/store.svelte';
	import ModelCard from './ModelCard.svelte';
	import ShortcutTiles from './ShortcutTiles.svelte';
	import { openHomepage, type EngineChoice } from './api';

	type Dictation = { enabled: boolean; language: string; engine: EngineChoice };

	interface Props {
		store: ShortcutStore;
		onrecord: (binding: Binding) => void;
		onclose: () => void;
	}

	let { store, onrecord, onclose }: Props = $props();

	const ENGINE_NAMES = { parakeet: 'Parakeet', whisper: 'Whisper' };

	const settings = useSettings<Dictation>('com.lantharos.kestrel.dictation', ['enabled', 'language', 'engine']);
	const inputSources = useSettings<{ sources: [string, string][] }>('org.gnome.desktop.input-sources', ['sources']);
	const copilotKey = useSettings<{ hold: boolean }>('com.lantharos.kestrel.copilot-key', ['hold']);

	let info = $state<Overview | null>(null);
	let unavailable = $state(false);

	let enabled = $derived(settings.values.enabled ?? false);
	let binding = $derived(store.find('com.lantharos.kestrel.keybindings', 'dictate'));
	let accelerators = $derived(binding?.accelerators ?? []);
	let engines = $derived<{ value: EngineChoice; label: string }[]>([
		{ value: 'automatic', label: t('settings-dictation-engine-automatic') },
		{ value: 'parakeet', label: ENGINE_NAMES.parakeet },
		{ value: 'whisper', label: ENGINE_NAMES.whisper }
	]);
	let ways = $derived([
		...accelerators.map((accelerator) => labels(accelerator).join('+')),
		...(hardware.present?.copilotKey && (copilotKey.values.hold ?? true) ? [t('settings-dictation-copilot-key')] : [])
	]);
	let holdWith = $derived(new Intl.ListFormat(i18n.formats, { type: 'disjunction' }).format(ways));
	let usable = $derived(info?.engines ?? []);
	let spoken = $derived(info?.languages.find((language) => language.code === settings.values.language) ?? info?.language);
	let engine = $derived.by(() => {
		const chosen = settings.values.engine;
		return chosen && chosen !== 'automatic' && usable.includes(chosen) ? chosen : spoken?.engine;
	});
	let available = $derived(!spoken || usable.includes(spoken.engine));
	let model = $derived(engine && usable.includes(engine) ? info?.models.find((model) => model.engine === engine) : undefined);
	let missing = $derived(model && !model.installed ? model : undefined);
	let downloaded = $derived(info?.models.filter((other) => other !== missing && (other.usage > 0 || other.download)) ?? []);
	let languages = $derived([
		{
			value: '',
			label: info && !settings.values.language ? t('settings-dictation-language-automatic-current', { language: info.language.name }) : t('settings-dictation-language-automatic')
		},
		...(info?.languages
			.filter((language) => usable.includes(language.engine))
			.map((language) => ({ value: language.code, label: language.name })) ?? [])
	]);

	function describeEngine() {
		if (!engine || !spoken) return '';
		const args = { engine: ENGINE_NAMES[engine], language: spoken.name };
		return engine === 'whisper' ? t('settings-dictation-engine-graphics-card', args) : t('settings-dictation-engine-description', args);
	}

	async function refresh() {
		try {
			info = await commands.dictation();
			unavailable = false;
		} catch {
			unavailable = true;
		}
	}

	const stop = events.dictationChanged((next) => (info = next));
	onDestroy(stop);

	$effect(() => {
		void settings.values.enabled;
		void settings.values.language;
		void settings.values.engine;
		void inputSources.values.sources;
		void refresh();
	});
</script>

<SubPage title={t('settings-dictation-title')} {onclose}>
	<StateHero
		title={unavailable ? t('settings-dictation-not-installed') : holdWith ? t('settings-dictation-hold', { keys: holdWith }) : t('settings-dictation-needs-shortcut')}
		icon={Mic}
		tint="devices"
	>
		{#snippet trailing()}
			<Switch label={t('settings-dictation-title')} checked={enabled} disabled={unavailable} onchange={(on) => settings.set('enabled', on)} />
		{/snippet}
		{#if missing && !unavailable}
			<ModelCard model={missing} flat />
		{/if}
	</StateHero>

	<ShortcutTiles {store} {binding} {onrecord} />

	{#if info}
		{@const current = info}
		<Dash>
			<Card title={t('settings-dictation-language')}>
				<Select label={t('settings-dictation-language')} options={languages} value={settings.values.language ?? ''} onchange={(code) => settings.set('language', code)} />
				<span class="text-[12.5px]" class:text-[var(--danger)]={!available} class:text-[var(--text-muted)]={available}>
					{available ? t('settings-dictation-language-description') : t('settings-dictation-language-unavailable', { language: spoken?.name ?? '' })}
				</span>
			</Card>
			{#if usable.length > 1}
				<Card title={t('settings-dictation-engine')}>
					<Select label={t('settings-dictation-engine')} options={engines} value={settings.values.engine ?? 'automatic'} onchange={(engine) => settings.set('engine', engine)} />
					<span class="text-[12.5px] text-[var(--text-muted)]">{describeEngine()}</span>
				</Card>
			{/if}
		</Dash>

		{#if downloaded.length}
			<Group title={t('settings-dictation-models')}>
				<Dash>
					{#each downloaded as model (model.id)}
						<ModelCard {model} removable />
					{/each}
				</Dash>
			</Group>
		{/if}

		<Section title={t('settings-dictation-credits')}>
			{#each current.models as model (model.id)}
				{@render credit(model)}
			{/each}
		</Section>
	{/if}
</SubPage>

{#snippet credit(model: Model)}
	<Row title={model.name} description={t('settings-dictation-credit', { credit: model.credit, licence: model.licence })}>
		<button type="button" class="button" onclick={() => openHomepage(model.homepage)}>{t('settings-dictation-learn-more')}</button>
	</Row>
{/snippet}
