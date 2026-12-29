<script lang="ts">
	import { appWindow } from '@lantharos/sabine';
	import HardDrive from '@luft/symbols/icons/hard-drive';
	import Windows from '@luft/symbols/icons/windows';
	import Sparkles from '@luft/symbols/icons/sparkles';
	import SlidersHorizontal from '@luft/symbols/icons/sliders-horizontal';
	import { t } from '@luft/i18n';
	import { bytes, Choice, Spinner } from '@luft/ui';
	import type { Drive, Target, WindowsVolume } from '#lib/bindings.js';
	import StepFrame from '#lib/components/StepFrame.svelte';
	import { install } from '#lib/state/install.svelte.js';
	import Alongside from './Alongside.svelte';
	import Custom from './Custom.svelte';
	import MeetRoom from './MeetRoom.svelte';
	import MovingBox from './MovingBox.svelte';
	import WholeDrive from './WholeDrive.svelte';
	import WindowsOptions from './WindowsOptions.svelte';
	import { begin } from '../begin.js';
	import ConfirmInstall from '../ConfirmInstall.svelte';
	import { windowsName } from './explain.js';

	type View = 'choose' | 'alongside' | 'whole' | 'custom';

	let view = $state<View>(install.meet ? 'alongside' : 'choose');
	let trail = $state<View[]>([]);
	let choicesSeen = $derived(view === 'choose' || trail.includes('choose'));

	$effect(() => {
		if (install.meet && view === 'choose' && trail.length === 0) view = 'alongside';
	});

	let size = $state(0);
	let wholeDrive = $state<string | null>(null);
	let freeSpace = $state<string | null>(null);
	let confirming = $state(false);
	let boxSkipped = $state(false);

	let survey = $derived(install.survey);
	let windowsDrive = $derived(install.windowsDrive as (Drive & { windows: WindowsVolume }) | null);
	let meet = $derived(install.meet);
	let meetDrive = $derived(meet ? install.drive(meet.drive) : null);
	let meetElsewhere = $derived(!!meet?.otherDrive && !!meetDrive);
	let target = $derived.by((): Target | null => {
		if (view === 'alongside' && meet?.space) return { kind: 'free', drive: meet.drive, offset: meet.space.offset };
		if (view === 'alongside' && windowsDrive && size > 0) return { kind: 'alongside', drive: windowsDrive.block, size };
		if (view === 'whole' && wholeDrive) return { kind: 'whole', drive: wholeDrive };
		if (view === 'custom' && freeSpace) {
			const [drive, offset] = freeSpace.split('@');
			return { kind: 'free', drive, offset: Number(offset) };
		}
		return null;
	});
	let startedHere = $derived(install.usableDrives.length === 0 && !!survey?.drives.some((drive) => drive.blocked === 'running' && !drive.removable));

	const TITLES: Record<View, [string, string]> = {
		choose: ['setup-destination-choose-title', 'setup-destination-choose-description'],
		alongside: ['setup-destination-alongside-title', 'setup-destination-alongside-description'],
		whole: ['setup-destination-whole-title', 'setup-destination-whole-description'],
		custom: ['setup-destination-custom-title', 'setup-destination-custom-description']
	};

	let [title, description] = $derived.by(() => {
		if (view === 'alongside' && meet?.space && meetElsewhere) {
			return [t('setup-destination-meet-drive-title', { drive: meetDrive!.name }), t('setup-destination-meet-drive-description')];
		}
		if (view === 'alongside' && meet?.space) return [t('setup-destination-meet-title'), t('setup-destination-meet-description')];
		return TITLES[view].map((id) => t(id));
	});

	async function justTry() {
		await appWindow.close();
	}

	async function start(chosen: Target) {
		confirming = false;
		await begin(chosen);
	}

	function open(next: View) {
		if (next === 'whole' && !wholeDrive && install.usableDrives.length === 1) wholeDrive = install.usableDrives[0].block;
		trail = [...trail, view];
		view = next;
	}

	function back() {
		install.startError = '';
		view = trail.at(-1)!;
		trail = trail.slice(0, -1);
	}
</script>

<StepFrame {title} {description} onback={trail.length > 0 ? back : undefined} hideBack={install.starting}>
	{#if !survey}
		<div class="flex items-center gap-3 py-2 text-[14px] text-[var(--text-soft)]">
			{#if install.surveyError}
				<span class="text-[var(--danger)]">{install.surveyError}</span>
				<button type="button" class="plain-button" onclick={() => install.look()}>{t('setup-try-again')}</button>
			{:else}
				<Spinner size={18} />{t('setup-destination-looking')}
			{/if}
		</div>
	{:else if view === 'choose'}
		<div class="-mx-2 flex flex-col gap-1">
			{#if meet?.space}
				<Choice
					icon={meetElsewhere ? HardDrive : Windows}
					title={meetElsewhere ? t('setup-destination-meet-drive-choice', { drive: meetDrive!.name }) : t('setup-destination-meet-choice')}
					description={meetElsewhere
						? t('setup-destination-meet-drive-choice-description', { size: bytes(meet.space.size), drive: meetDrive!.name })
						: t('setup-destination-meet-choice-description', { size: bytes(meet.space.size) })}
					onclick={() => open('alongside')}
				/>
			{:else if windowsDrive}
				<Choice
					icon={Windows}
					title={t('setup-destination-alongside-choice', { windows: windowsName(windowsDrive.windows) })}
					description={t('setup-destination-alongside-choice-description')}
					onclick={() => open('alongside')}
				/>
			{/if}
			<Choice
				icon={HardDrive}
				title={t('setup-destination-whole-choice')}
				description={t(startedHere ? 'setup-destination-whole-choice-started-here' : 'setup-destination-whole-choice-description')}
				disabled={install.usableDrives.length === 0}
				onclick={() => open('whole')}
			/>
			<Choice icon={SlidersHorizontal} title={t('setup-destination-custom-choice')} description={t('setup-destination-custom-choice-description')} onclick={() => open('custom')} />
		</div>
	{:else if view === 'alongside' && meet?.space && meetDrive}
		<MeetRoom drive={meetDrive} space={meet.space} packed={install.movingBox?.bytes ?? null} elsewhere={meetElsewhere} />
	{:else if view === 'alongside' && windowsDrive}
		<Alongside drive={windowsDrive} smallest={survey.smallestSystem} onsize={(next) => (size = next)} />
	{:else if view === 'whole'}
		<WholeDrive selected={wholeDrive} onselect={(block) => (wholeDrive = block)} />
	{:else if view === 'custom'}
		<Custom selected={freeSpace} onselect={(key) => (freeSpace = key)} />
	{/if}
	{#if target}
		<WindowsOptions windows={install.windowsStaying(target)} />
	{/if}
	{#if install.startError}
		<p class="mt-4 text-[13.5px] text-[var(--danger)]">{install.startError}</p>
	{/if}
	{#snippet actions()}
		{#if view === 'choose'}
			<button type="button" class="plain-button large" onclick={justTry}><Sparkles size={17} />{t('setup-destination-try-choice')}</button>
		{/if}
		{#if !choicesSeen && survey}
			<button type="button" class="plain-button large" disabled={install.starting} onclick={() => open('choose')}>{t('setup-destination-more-options')}</button>
		{/if}
		{#if view !== 'choose'}
			<button type="button" class="button primary large px-6" disabled={!target || install.starting} onclick={() => (confirming = true)}>
				{#if install.starting}<Spinner />{/if}{t(install.starting ? 'setup-destination-starting' : 'setup-destination-install')}
			</button>
		{/if}
	{/snippet}
</StepFrame>

{#if survey?.meet?.movingBox && !install.movingBox && !boxSkipped}
	<MovingBox onskip={() => (boxSkipped = true)} />
{/if}

{#if confirming && target}
	<ConfirmInstall {target} onconfirm={() => start(target!)} onclose={() => (confirming = false)} />
{/if}
