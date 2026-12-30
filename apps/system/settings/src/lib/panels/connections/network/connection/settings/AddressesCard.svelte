<script lang="ts">
	import SlidersHorizontal from '@luft/symbols/icons/sliders-horizontal';
	import { untrack } from 'svelte';
	import { t } from '@luft/i18n';
	import { IconButton, Select } from '@luft/ui';
	import type { Family, MacChoice, Profile } from '@luft/network';
	import Card from '#lib/components/cards/Card.svelte';
	import { configurable, macChoice } from '../../../../../../../adler/connections/network/mac';
	import type { Errors } from '../validate';
	import AdvancedDialog from './AdvancedDialog.svelte';
	import FieldLine from './FieldLine.svelte';
	import IpDialog from './IpDialog.svelte';

	interface Props {
		profile: Profile;
		custom: boolean;
		errors: Errors;
	}

	const METHOD_LABELS: Record<string, string> = {
		auto: 'settings-network-automatic',
		dhcp: 'settings-network-ip-dhcp',
		manual: 'settings-network-ip-manual',
		'link-local': 'settings-network-ip-link-local',
		shared: 'settings-network-ip-shared',
		ignore: 'settings-network-ip-ignore',
		disabled: 'settings-network-ip-disabled'
	};
	const OFFERED = ['auto', 'manual', 'link-local', 'disabled'];
	const FAMILIES: [Family, string][] = [
		['ipv4', 'IPv4'],
		['ipv6', 'IPv6']
	];

	let { profile = $bindable(), custom = $bindable(), errors }: Props = $props();

	const original = untrack(() => profile.mac);

	let editing = $state<Family | null>(null);
	let advanced = $state(false);

	let wifi = $derived(profile.kind === 'wifi');
	let physical = $derived(wifi || profile.kind === 'wired');
	let choice = $derived<MacChoice>(custom ? 'custom' : macChoice(profile.kind, profile.mac));
	let macChoices = $derived<{ value: MacChoice; label: string }[]>(
		wifi
			? [
					{ value: 'random', label: t('settings-network-mac-random') },
					{ value: 'stable', label: t('settings-network-mac-stable') },
					{ value: 'builtin', label: t('settings-network-mac-private-off') }
				]
			: [
					{ value: 'builtin', label: t('settings-network-mac-builtin') },
					{ value: 'random', label: t('settings-network-mac-random') },
					{ value: 'stable', label: t('settings-network-mac-stable') },
					{ value: 'custom', label: t('settings-network-mac-custom') }
				]
	);

	const methods = (method: string) =>
		(OFFERED.includes(method) ? OFFERED : [...OFFERED, method]).map((value) => ({ value, label: value in METHOD_LABELS ? t(METHOD_LABELS[value]) : value }));
	const invalid = (prefix: string) => Object.keys(errors).some((key) => key.startsWith(prefix));

	function chooseMethod(family: Family, method: string) {
		profile[family].method = method;
		if (method === 'manual') editing = family;
	}

	function chooseMac(next: MacChoice) {
		custom = next === 'custom';
		if (macChoice(profile.kind, original) === next) profile.mac = original;
		else if (next === 'builtin') profile.mac = 'permanent';
		else profile.mac = custom ? '' : next;
		if (custom) advanced = true;
	}
</script>

<Card title={t('settings-network-ip-addresses')}>
	{#each FAMILIES as [family, name] (family)}
		<FieldLine label={name} invalid={invalid(`${family}.`)}>
			<Select label={t('settings-network-ip-method.label', { family: name })} options={methods(profile[family].method)} value={profile[family].method} onchange={(method) => chooseMethod(family, method)} />
			{#if configurable(profile[family].method)}
				<IconButton icon={SlidersHorizontal} label={t('settings-network-ip-edit', { family: name })} onclick={() => (editing = family)} />
			{/if}
		</FieldLine>
	{/each}
	{#if physical}
		<FieldLine label={wifi ? t('settings-network-private-address') : t('settings-network-hardware-address')} invalid={Boolean(errors.mac || errors.mtu)}>
			<Select label={wifi ? t('settings-network-private-address') : t('settings-network-hardware-address')} options={macChoices} value={choice} onchange={chooseMac} />
			<IconButton icon={SlidersHorizontal} label={t('settings-network-advanced')} onclick={() => (advanced = true)} />
		</FieldLine>
	{/if}
</Card>

{#if editing}
	<IpDialog family={editing} title={editing === 'ipv4' ? 'IPv4' : 'IPv6'} bind:ip={profile[editing]} {errors} onclose={() => (editing = null)} />
{/if}

{#if advanced}
	<AdvancedDialog bind:profile {custom} {errors} onclose={() => (advanced = false)} />
{/if}
