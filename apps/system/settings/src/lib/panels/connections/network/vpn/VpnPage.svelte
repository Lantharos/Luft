<script lang="ts">
	import FileUp from '@luft/symbols/icons/file-up';
	import KeyRound from '@luft/symbols/icons/key-round';
	import { t } from '@luft/i18n';
	import { errorText, Spinner } from '@luft/ui';
	import Card from '#lib/components/cards/Card.svelte';
	import Dash from '#lib/components/cards/Dash.svelte';
	import Group from '#lib/components/cards/Group.svelte';
	import SubPage from '#lib/components/shell/SubPage.svelte';
	import { waitForPerson, type Vpn } from '@luft/network';
	import { commands } from '#lib/bindings.js';
	import type { Target } from '../../../../../../adler/connections/network/mac';
	import type { NetworkState } from '../state.svelte';
	import VpnCard from './VpnCard.svelte';
	import WireGuardDialog from './WireGuardDialog.svelte';

	interface Props {
		connections: NetworkState;
		vpns: Vpn[];
		onconfigure: (target: Target, title: string) => void;
		onclose: () => void;
	}

	let { connections, vpns, onconfigure, onclose }: Props = $props();

	let importing = $state(false);
	let importProblem = $state('');
	let creating = $state(false);

	async function importFile() {
		importing = true;
		importProblem = '';
		try {
			await commands.networkVpnImport(waitForPerson);
		} catch (reason) {
			importProblem = errorText(reason);
		} finally {
			importing = false;
		}
	}
</script>

<SubPage title={t('settings-page-vpn')} {onclose}>
	{#if vpns.length}
		<Dash>
			{#each vpns as vpn (vpn.connection)}
				<VpnCard
					{vpn}
					summary={connections.vpnSummary(vpn)}
					onconfigure={() => onconfigure({ kind: 'vpn', path: vpn.connection }, vpn.name)}
					ontoggle={(on) => connections.toggleVpn(vpn, on)}
				/>
			{/each}
		</Dash>
	{/if}

	<Group title={t('settings-network-vpn-add')}>
		<Dash>
			<Card title={t('settings-network-vpn-import')} icon={FileUp} onclick={importing ? undefined : importFile}>
				{#snippet action()}{#if importing}<Spinner />{/if}{/snippet}
				<span class="text-[14px]">{importing ? t('settings-network-vpn-importing') : t('settings-network-vpn-import.description')}</span>
			</Card>
			<Card title={t('settings-network-wireguard')} icon={KeyRound} onclick={() => (creating = true)}>
				<span class="text-[14px]">{t('settings-network-wireguard.description')}</span>
			</Card>
		</Dash>
		{#if importProblem}
			<p class="px-2 text-[12.5px] text-[var(--danger)]">{importProblem}</p>
		{/if}
	</Group>
</SubPage>

{#if creating}
	<WireGuardDialog onclose={() => (creating = false)} />
{/if}
