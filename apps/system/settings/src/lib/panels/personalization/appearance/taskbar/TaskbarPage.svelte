<script lang="ts">
	import ExtensionRows from '#lib/panels/personalization/extensions/ExtensionRows.svelte';
	import { t } from '@luft/i18n';
	import LayoutGrid from '@luft/symbols/icons/layout-grid';
	import SlidersHorizontal from '@luft/symbols/icons/sliders-horizontal';
	import { paintFor } from './paint.js';
	import { Row, Section, Segmented, Slider } from '@luft/ui';
	import {
		BUILT_IN_ELEMENTS,
		completeArrangement,
		DEFAULT_ARRANGEMENT,
		edgesIn,
		LARGEST,
		mainEdge,
		parseArrangement,
		presentIn,
		presetIn,
		presetLayout,
		sizeOf,
		smallestSize,
		storeArrangement,
		type BarSettings,
		type Edge,
		type Layout,
		type PresetName
	} from '@luft/ui/taskbar';
	import { commands } from '#lib/bindings.js';
	import type { App } from '#lib/bindings.js';
	import Strip from '#lib/components/Strip.svelte';
	import RowValue from '#lib/components/RowValue.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import GradientBlur from './GradientBlur.svelte';
	import Swatches from '#lib/components/pickers/Swatches.svelte';
	import { KESTREL_SCHEMA, useSettings } from '#lib/state/gsettings.svelte.js';
	import { extensions } from '../../extensions/extensions.svelte';
	import { currentWallpaper } from '#lib/state/wallpaper.svelte.js';
	import { GLASS_SCHEMA, type Glass } from '../glass/glass';
	import { GUST_LOOKS, WEB_SEARCH } from './gust/options';
	import { useBars } from './bars.svelte';
	import { AUTO_HIDE, BARS, LOOKS, SHAPES, SIZE_DETENTS, TASKBAR_KEYS, type TaskbarSettings } from './options';
	import Presets from './Presets.svelte';
	import TaskbarPreview from './preview/TaskbarPreview.svelte';

	interface Props {
		onopen: (section: 'gust' | 'more') => void;
		onclose: () => void;
	}

	let { onopen, onclose }: Props = $props();

	const PREVIEW_APPS = 5;
	const RUNNING_APPS = 2;

	const taskbar = useSettings<TaskbarSettings>(KESTREL_SCHEMA, TASKBAR_KEYS);
	const bars = useBars();
	const glass = useSettings<Glass>(GLASS_SCHEMA, ['material', 'rina-frost']);
	let material = $derived(glass.values.material ?? 'luca');
	let frost = $derived(glass.values['rina-frost'] ?? 0);
	const wallpaper = currentWallpaper();

	let installed = $state<App[]>([]);

	let values = $derived(taskbar.values);
	let showPinned = $derived(values['taskbar-show-pinned'] ?? true);
	let shown = $derived(values['taskbar-shown'] ?? true);
	let gustButton = $derived(values['taskbar-gust-button'] ?? true);
	let previewApps = $derived.by(() => {
		const byId = new Map(installed.map((app) => [app.id, app]));
		const pinned = (values['favorite-apps'] ?? []).map((id) => byId.get(id)).filter((app) => app !== undefined);
		const apps = [...new Set([...pinned, ...installed])];
		return apps.slice(0, showPinned ? PREVIEW_APPS : RUNNING_APPS);
	});

	function translated<T>(options: { value: T; label: string }[]) {
		return options.map((option) => ({ value: option.value, label: t(option.label) }));
	}

	const extensionOf = (element: string) => extensions.find(element.slice(0, element.indexOf('/')));
	let running = $derived((extensions.list ?? []).filter((extension) => extension.state === 'running'));
	const present = (element: string) =>
		element === 'gust' ? gustButton : BUILT_IN_ELEMENTS.includes(element) || running.some((extension) => element.startsWith(`${extension.id}/`));
	let arrangement = $derived(completeArrangement(parseArrangement(values['taskbar-arrangement'] ?? storeArrangement(DEFAULT_ARRANGEMENT)), BUILT_IN_ELEMENTS));
	let visible = $derived(presentIn(arrangement, present));
	let edges = $derived(edgesIn(visible));
	let chosen = $state<Edge | null>(null);
	let edge = $derived(chosen && edges.includes(chosen) ? chosen : mainEdge(visible));
	let bar = $derived(bars.values[edge]);

	const label = (element: string) => {
		const names: Record<string, string> = {
			gust: t('settings-taskbar-element-gust'),
			dock: t('settings-taskbar-element-dock'),
			tray: t('settings-taskbar-element-tray'),
			status: t('settings-taskbar-element-status'),
			clock: t('settings-taskbar-element-clock')
		};
		return names[element] ?? extensionOf(element)?.name ?? element;
	};
	const arrange = (next: Layout) => {
		bars.setAll(next.bars);
		void taskbar.set('taskbar-arrangement', storeArrangement(next.arrangement));
	};
	const applyPreset = (name: PresetName) => arrange(presetLayout(name, { arrangement, bars: bars.values }));
	const change = (changes: Partial<BarSettings>) => bars.set(edge, changes);

	let barOptions = $derived(translated(BARS.filter(({ value }) => edges.includes(value))));
	let sliding = $state<number | null>(null);
	let storedSize = $derived(sizeOf(bars.values, visible, edge));
	let size = $derived(sliding ?? storedSize);
	let smallest = $derived(smallestSize(visible, edge));
	let shownBars = $derived(sliding === null ? bars.values : { ...bars.values, [edge]: { ...bar, size: sliding } });
	const pixels = (value: number) => t('settings-taskbar-size-pixels', { size: value });
	const resize = (value: number) => {
		sliding = null;
		change({ size: value });
	};
	let looks = $derived(
		LOOKS.map((option) => {
			const surface = paintFor(option.value, material, frost).surface;
			const behind = wallpaper.url ? `center / cover url("${wallpaper.url}")` : 'var(--control)';
			return { value: option.value, label: t(option.label), overlay: option.value === 'gradient-blur' ? blurSwatch : undefined, color: `linear-gradient(${surface}, ${surface}), ${behind}` };
		})
	);
	let gustSummary = $derived(
		[t(GUST_LOOKS.find((option) => option.value === (values['gust-look'] ?? 'panel'))!.label), WEB_SEARCH.find((option) => option.value === (values['search-web-engine'] ?? 'duckduckgo'))!.label].join(', ')
	);

	$effect(() => {
		void commands.appsInstalled().then((apps) => (installed = apps));
	});

	void extensions.load();
</script>

{#snippet blurSwatch()}
	<GradientBlur edge="bottom" radius={3} />
{/snippet}

<SubPage title={t('settings-page-taskbar')} {onclose}>
	<section class="flex flex-col gap-5">
		<TaskbarPreview
			wallpaper={wallpaper.url}
			apps={previewApps}
			layout={{ arrangement, bars: shownBars }}
			selected={edge}
			{material}
			{frost}
			{shown}
			{present}
			{label}
			onselect={(next) => (chosen = next)}
			onarrange={arrange}
		/>
		<Strip>
			{#if edges.length > 1}
				<div>
					<span class="caption">{t('settings-taskbar-bar')}</span>
					<Segmented label={t('settings-taskbar-bar')} options={barOptions} value={edge} onchange={(value) => (chosen = value)} />
				</div>
			{/if}
			<div>
				<span class="caption">{t('settings-taskbar-shape')}</span>
				<Segmented label={t('settings-taskbar-shape')} options={translated(SHAPES)} value={bar.shape} onchange={(shape) => change({ shape })} />
			</div>
			<div>
				<span class="caption">{t('settings-taskbar-look')}</span>
				<span class="flex h-10 items-center">
					<Swatches label={t('settings-taskbar-look')} options={looks} value={bar.look} onchange={(look) => change({ look })} />
				</span>
			</div>
			<div>
				<span class="caption">{t('settings-taskbar-size')}</span>
				<span class="flex h-10 w-[240px] items-center gap-4">
					<Slider
						label={t('settings-taskbar-size')}
						value={storedSize}
						min={smallest}
						max={LARGEST}
						step={1}
						detents={SIZE_DETENTS.filter((detent) => detent >= smallest)}
						format={pixels}
						oninput={(value) => (sliding = value === storedSize ? null : value)}
						onchange={resize}
					/>
					<span class="w-12 shrink-0 text-[13px] tabular-nums text-[var(--text-soft)]">{pixels(size)}</span>
				</span>
			</div>
			<div>
				<span class="caption">{t('settings-taskbar-auto-hide')}</span>
				<Segmented label={t('settings-taskbar-auto-hide')} options={translated(AUTO_HIDE)} value={bar.autoHide} onchange={(autoHide) => change({ autoHide })} />
			</div>
		</Strip>
		<Presets current={presetIn(arrangement, bars.values)} onselect={applyPreset} />
	</section>

	<Section>
		<Row title={t('settings-page-gust')} icon={LayoutGrid} onclick={() => onopen('gust')}>
			<RowValue text={gustSummary} />
		</Row>
		<Row title={t('settings-taskbar-more')} icon={SlidersHorizontal} onclick={() => onopen('more')}>
			{#if !shown}
				<RowValue text={t('settings-taskbar-hidden')} />
			{/if}
		</Row>
	</Section>

	<ExtensionRows page="taskbar" />
</SubPage>
