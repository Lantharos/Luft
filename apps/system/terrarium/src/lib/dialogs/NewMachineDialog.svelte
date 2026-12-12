<script lang="ts">
	import { t } from '@luft/i18n';
	import { basename, ConfirmDialog, Dialog, errorText, Segmented, Select, Switch } from '@luft/ui';
	import Disc from '@luft/symbols/icons/disc-3';
	import Monitor from '@luft/symbols/icons/monitor';
	import Windows from '@luft/symbols/icons/windows';
	import { commands, type Kind } from '#lib/bindings.js';
	import { machines } from '#lib/state/machines.svelte.js';
	import Hardware from './Hardware.svelte';
	import KindTile from './KindTile.svelte';
	import SettingRow from './SettingRow.svelte';

	interface Props {
		onclose: () => void;
	}

	let { onclose }: Props = $props();

	type Version = 'nightly' | 'stable' | 'local';

	const GIB = 1024;

	let kind = $state<Kind>('luft');
	let version = $state<Version>('nightly');
	let image = $state(machines.host.images[0] ?? '');
	let disc = $state<string | null>(null);
	let memoryMb = $state(Math.min(8 * GIB, Math.floor(machines.host.memoryMb / GIB) * GIB));
	let cpus = $state(Math.min(4, machines.host.cpus));
	let fresh = $state(false);
	let accelerated = $state(false);
	let warning = $state(false);
	let busy = $state(false);
	let error = $state('');

	let versions = $derived([
		{ value: 'nightly' as const, label: t('terrarium-nightly') },
		{ value: 'stable' as const, label: t('terrarium-stable') },
		...(machines.host.images.length ? [{ value: 'local' as const, label: t('terrarium-this-build') }] : [])
	]);
	let ready = $derived(kind !== 'disc' || disc !== null);

	async function choose() {
		const chosen = await commands.chooseDisc().catch((reason) => ((error = errorText(reason)), null));
		if (chosen) disc = chosen;
	}

	async function create() {
		busy = true;
		error = '';
		try {
			const id = await commands.create({
				kind,
				image: kind === 'luft' ? (version === 'local' ? image : version) : null,
				disc: kind === 'disc' ? disc : null,
				memoryMb,
				cpus,
				graphics: kind === 'windows' && accelerated ? 'accelerated' : 'standard',
				fresh
			});
			machines.select(id);
			onclose();
		} catch (reason) {
			error = errorText(reason);
			busy = false;
		}
	}
</script>

<Dialog title={t('terrarium-new')} wide {onclose}>
	<div class="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label={t('terrarium-kind')}>
		<KindTile icon={Monitor} title={t('terrarium-kind-luft')} detail={t('terrarium-kind-luft-detail')} checked={kind === 'luft'} onclick={() => (kind = 'luft')} />
		<KindTile icon={Windows} title={t('terrarium-kind-windows')} detail={t('terrarium-kind-windows-detail')} checked={kind === 'windows'} onclick={() => (kind = 'windows')} />
		<KindTile icon={Disc} title={t('terrarium-kind-disc')} detail={t('terrarium-kind-disc-detail')} checked={kind === 'disc'} onclick={() => (kind = 'disc')} />
	</div>
	<div class="mt-4 flex flex-col">
		{#if kind === 'luft'}
			<SettingRow label={t('terrarium-version')}>
				<Segmented label={t('terrarium-version')} options={versions} value={version} onchange={(value) => (version = value)} />
			</SettingRow>
			{#if version === 'local' && machines.host.images.length > 1}
				<SettingRow label={t('terrarium-image')}>
					<Select label={t('terrarium-image')} options={machines.host.images.map((value) => ({ value, label: value }))} value={image} onchange={(value) => (image = value)} />
				</SettingRow>
			{/if}
		{:else if kind === 'windows' && machines.host.graphics}
			<SettingRow label={t('terrarium-graphics')}>
				<Switch label={t('terrarium-graphics')} checked={accelerated} onchange={(checked) => (checked ? (warning = true) : (accelerated = false))} />
			</SettingRow>
		{:else if kind === 'disc'}
			<SettingRow label={t('terrarium-disc')}>
				<button type="button" class="button max-w-[260px]" onclick={choose}>
					<span class="truncate">{disc ? basename(disc) : t('terrarium-choose-disc')}</span>
				</button>
			</SettingRow>
		{/if}
		<Hardware bind:memoryMb bind:cpus bind:fresh />
	</div>
	{#if error}
		<p class="mt-2 text-[13px] text-[var(--danger)]" data-selectable>{error}</p>
	{/if}
	{#snippet actions()}
		<button type="button" class="button" onclick={onclose}>{t('terrarium-cancel')}</button>
		<button type="button" class="button primary" disabled={!ready || busy} onclick={create}>{t('terrarium-create')}</button>
	{/snippet}
</Dialog>
{#if warning}
	<ConfirmDialog
		title={t('terrarium-graphics-title')}
		description={t('terrarium-graphics-detail')}
		action={t('terrarium-graphics-action')}
		run={async () => void (accelerated = true)}
		onclose={() => (warning = false)}
	/>
{/if}
