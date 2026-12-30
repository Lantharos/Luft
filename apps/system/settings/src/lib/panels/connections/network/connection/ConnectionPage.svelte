<script lang="ts">
	import Trash2 from '@luft/symbols/icons/trash-2';
	import { onMount } from 'svelte';
	import { t } from '@luft/i18n';
	import { ConfirmDialog, errorText, Spinner } from '@luft/ui';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import DangerButton from '#lib/components/values/DangerButton.svelte';
	import { waitForPerson, type Network, type Profile } from '@luft/network';
	import { commands } from '#lib/bindings.js';
	import BehaviourTiles from './BehaviourTiles.svelte';
	import { describeLive } from './live/live';
	import LiveFacts from './live/LiveFacts.svelte';
	import LiveHero from './live/LiveHero.svelte';
	import { macChoice, prepare, type Target } from '../../../../../../adler/connections/network/mac';
	import AddressesCard from './settings/AddressesCard.svelte';
	import NetworkCard from './settings/NetworkCard.svelte';
	import { checkProfile } from './validate';

	interface Props {
		target: Target;
		title: string;
		network: Network;
		onclose: () => void;
	}

	let { target, title, network, onclose }: Props = $props();

	let profile = $state<Profile | null>(null);
	let original = $state('');
	let password = $state('');
	let savedPassword = $state('');
	let customMac = $state(false);
	let saving = $state(false);
	let problem = $state('');
	let confirming = $state(false);

	let live = $derived(describeLive(target, network));
	let originalSecurity = $derived(original ? (JSON.parse(original) as Profile).wireless?.security : undefined);
	let passwordNeeded = $derived(Boolean(profile?.wireless && profile.wireless.security !== originalSecurity));
	let errors = $derived(profile ? checkProfile(profile, { password, passwordNeeded, customMac }) : {});
	let changed = $derived(Boolean(profile) && (JSON.stringify(profile) !== original || password !== savedPassword));
	let ready = $derived(changed && !saving && Object.keys(errors).length === 0);

	async function reveal() {
		if (savedPassword || passwordNeeded) return;
		try {
			savedPassword = (await commands.networkProfileSecret({ path: target.path }, waitForPerson)) ?? '';
			if (!password) password = savedPassword;
		} catch (reason) {
			problem = errorText(reason);
		}
	}

	async function save() {
		if (!profile || !ready) return;
		saving = true;
		problem = '';
		try {
			await commands.networkProfileSave({ path: target.path, profile: prepare($state.snapshot(profile)), secret: password === savedPassword ? null : password }, waitForPerson);
			onclose();
		} catch (reason) {
			problem = errorText(reason);
			saving = false;
		}
	}

	async function remove() {
		if (target.kind === 'wifi') await commands.networkForget({ ssid: target.ssid }, waitForPerson);
		else await commands.networkRemove({ path: target.path }, waitForPerson);
		onclose();
	}

	onMount(() => {
		commands
			.networkProfile({ path: target.path })
			.then((loaded) => {
				original = JSON.stringify(loaded);
				customMac = macChoice(loaded.kind, loaded.mac) === 'custom';
				profile = loaded;
			})
			.catch((reason) => (problem = errorText(reason)));
	});
</script>

<SubPage {title} {onclose}>
	{#snippet actions()}
		<button type="button" class="button primary" disabled={!ready} onclick={save}>{#if saving}<Spinner />{/if}{saving ? t('settings-network-saving') : t('settings-network-save')}</button>
	{/snippet}

	{#if problem}
		<p class="-my-3 px-2 text-[13px] text-[var(--danger)]">{problem}</p>
	{/if}

	{#if live}
		<LiveHero {live} connection={target.path} />
		<LiveFacts {live} />
	{/if}

	{#if profile}
		<BehaviourTiles bind:profile />
		<Dash>
			<NetworkCard bind:profile bind:password {errors} saved={!passwordNeeded} onreveal={reveal} />
			<AddressesCard bind:profile bind:custom={customMac} {errors} />
		</Dash>
		<DangerButton
			title={target.kind === 'wifi' ? t('settings-network-forget') : target.kind === 'vpn' ? t('settings-network-remove-vpn') : t('settings-network-remove-connection')}
			icon={Trash2}
			onclick={() => (confirming = true)}
		/>
	{/if}
</SubPage>

{#if confirming}
	<ConfirmDialog
		title={target.kind === 'wifi' ? t('settings-network-forget-title', { network: title }) : t('settings-network-remove-title', { name: title })}
		description={target.kind === 'wifi' ? t('settings-network-forget-description') : t('settings-network-remove-description')}
		action={target.kind === 'wifi' ? t('settings-network-forget.button') : t('settings-network-remove-action')}
		danger
		run={remove}
		onclose={() => (confirming = false)}
	/>
{/if}
