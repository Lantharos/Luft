<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '@luft/i18n';
	import { errorText, Row, Section, Spinner } from '@luft/ui';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { waitForPerson, type Network, type Profile } from '@luft/network';
	import { commands } from '#lib/bindings.js';
	import AdvancedSection from './AdvancedSection.svelte';
	import DetailsSection from './DetailsSection.svelte';
	import GeneralSection from './GeneralSection.svelte';
	import IpSection from './IpSection.svelte';
	import SecuritySection from './SecuritySection.svelte';
	import { macChoice, prepare, type Target } from './profile';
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

	async function forgetNetwork(ssid: string) {
		await commands.networkForget({ ssid });
		onclose();
	}

	async function removeConnection() {
		problem = '';
		try {
			await commands.networkRemove({ path: target.path }, waitForPerson);
			onclose();
		} catch (reason) {
			problem = errorText(reason);
		}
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

	<DetailsSection {target} {network} />

	{#if profile}
		<GeneralSection bind:profile {errors} />
		{#if profile.wireless}
			<SecuritySection bind:wireless={profile.wireless} bind:password {errors} saved={!passwordNeeded} onreveal={reveal} />
		{/if}
		<IpSection family="ipv4" bind:ip={profile.ipv4} {errors} />
		<IpSection family="ipv6" bind:ip={profile.ipv6} {errors} />
		{#if profile.kind === 'wired' || profile.kind === 'wifi'}
			<AdvancedSection bind:profile bind:custom={customMac} {errors} />
		{/if}
		{#if target.kind === 'wifi'}
			{@const ssid = target.ssid}
			<Section>
				<Row title={t('settings-network-forget')} description={t('settings-network-forget.description')}>
					<button type="button" class="button danger" onclick={() => forgetNetwork(ssid)}>{t('settings-network-forget.button')}</button>
				</Row>
			</Section>
		{:else}
			<Section>
				<Row
					title={target.kind === 'vpn' ? t('settings-network-remove-vpn') : t('settings-network-remove-connection')}
					description={t('settings-network-remove-description')}
				>
					<button type="button" class="button danger" onclick={removeConnection}>{t('settings-network-remove')}</button>
				</Row>
			</Section>
		{/if}
	{/if}
</SubPage>
