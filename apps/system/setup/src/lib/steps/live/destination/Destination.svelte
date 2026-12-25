<script lang="ts">
	import { appWindow } from '@lantharos/sabine';
	import ArrowRightLeft from '@luft/symbols/icons/arrow-right-left';
	import HardDrive from '@luft/symbols/icons/hard-drive';
	import Windows from '@luft/symbols/icons/windows';
	import Sparkles from '@luft/symbols/icons/sparkles';
	import SlidersHorizontal from '@luft/symbols/icons/sliders-horizontal';
	import { t } from '@luft/i18n';
	import { bytes, Choice, Spinner } from '@luft/ui';
	import type { Drive, Target, WindowsVolume } from '#lib/bindings.js';
	import StepFrame from '#lib/components/StepFrame.svelte';
	import { flow } from '#lib/state/flow.svelte.js';
	import { install } from '#lib/state/install.svelte.js';
	import Alongside from './Alongside.svelte';
	import Custom from './Custom.svelte';
	import MeetRoom from './MeetRoom.svelte';
	import MovingBox from './MovingBox.svelte';
	import Replace from './Replace.svelte';
	import WholeDrive from './WholeDrive.svelte';
	import WindowsOptions from './WindowsOptions.svelte';
	import { begin } from '../begin.js';
	import ConfirmInstall from '../ConfirmInstall.svelte';
	import { whyNotReplaced, windowsName } from './explain.js';

	type View = 'choose' | 'alongside' | 'whole' | 'custom' | 'replace';

	let systems = $derived(install.forSomeoneElse || install.recoveryRequired ? [] : install.systems);
	let replaceable = $derived(systems.filter((system) => !system.blocked));
	let view = $state<View>(install.meet ? 'alongside' : 'choose');
	let trail = $state<View[]>([]);
	let replacing = $state<string | null>(null);
	let choicesSeen = $derived(view === 'choose' || trail.includes('choose'));

	$effect(() => {
		if (view !== 'choose' || trail.length > 0) return;
		if (install.meet) {
			view = 'alongside';
		} else if (install.intent === 'replace' && !replacing && replaceable.length === 1) {
			replacing = replaceable[0].id;
			view = 'replace';
		}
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
		if (view === 'replace' && replacing) return { kind: 'replace', system: replacing };
		if (view === 'custom' && freeSpace) {
			const [drive, offset] = freeSpace.split('@');
			return { kind: 'free', drive, offset: Number(offset) };
		}
		return null;
	});
	let buttonLabel = $derived.by(() => {
		if (install.starting) return 'setup-destination-starting';
		if (target && install.needsProtectionStep(target)) return 'setup-continue';
		return view === 'replace' ? 'setup-destination-replace' : 'setup-destination-install';
	});
	let chosenSystem = $derived(install.systems.find((system) => system.id === replacing) ?? null);

	const TITLES: Record<Exclude<View, 'replace'>, [string, string]> = {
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
		if (view === 'replace') return [t('setup-destination-replace-title', { system: chosenSystem?.name ?? 'Linux' }), t('setup-destination-replace-description')];
		return TITLES[view].map((id) => t(id));
	});

	async function justTry() {
		await appWindow.close();
	}

	function choose() {
		if (!target) return;
		flow.restore(['protect']);
		if (!install.needsProtectionStep(target)) {
			confirming = true;
			return;
		}
		install.target = target;
		flow.next();
	}

	async function start(chosen: Target) {
		confirming = false;
		flow.skip('protect');
		await begin(chosen, null);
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
			{#each systems as system (system.id)}
				<Choice
					icon={ArrowRightLeft}
					title={t('setup-destination-replace-choice', { system: system.name })}
					description={system.blocked ? whyNotReplaced(system, survey.smallestRoot) : t('setup-destination-replace-choice-description')}
					disabled={!!system.blocked}
					onclick={() => {
						replacing = system.id;
						open('replace');
					}}
				/>
			{/each}
			<Choice
				icon={HardDrive}
				title={t('setup-destination-whole-choice')}
				description={t('setup-destination-whole-choice-description')}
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
	{:else if view === 'replace' && chosenSystem}
		<Replace system={chosenSystem} />
	{:else if view === 'custom'}
		<Custom selected={freeSpace} onselect={(key) => (freeSpace = key)} />
	{/if}
	{#if target && target.kind !== 'replace'}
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
			<button type="button" class="button primary large px-6" disabled={!target || install.starting} onclick={choose}>
				{#if install.starting}<Spinner />{/if}{t(buttonLabel)}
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
