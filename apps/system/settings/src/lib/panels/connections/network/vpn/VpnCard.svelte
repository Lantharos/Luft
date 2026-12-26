<script lang="ts">
	import Settings from '@luft/symbols/icons/settings';
	import Shield from '@luft/symbols/icons/shield';
	import { t } from '@luft/i18n';
	import { IconButton, Switch } from '@luft/ui';
	import type { Vpn } from '@luft/network';

	interface Props {
		vpn: Vpn;
		summary: string;
		onconfigure: () => void;
		ontoggle: (on: boolean) => void;
	}

	let { vpn, summary, onconfigure, ontoggle }: Props = $props();

	let on = $derived(vpn.state !== 'disconnected');
</script>

<div class="vpn">
	<span class={['glyph', { on }]}><Shield size={20} /></span>
	<span class="flex min-w-0 flex-1 flex-col gap-0.5">
		<span class="truncate text-[15px] font-semibold">{vpn.name}</span>
		<span class="truncate text-[13px] text-[var(--text-muted)]">{summary}</span>
	</span>
	{#if !vpn.managed}
		<IconButton icon={Settings} label={t('settings-network-connection-settings')} onclick={onconfigure} />
	{/if}
	<Switch label={vpn.name} checked={on} onchange={ontoggle} />
</div>

<style>
	.vpn {
		--span: 3;
		display: flex;
		min-width: 0;
		align-items: center;
		gap: 14px;
		padding: 16px 16px 16px 18px;
		border-radius: 22px;
		background: var(--card);
	}

	.glyph {
		display: grid;
		width: 44px;
		height: 44px;
		flex: none;
		place-items: center;
		border-radius: 14px;
		background: var(--control);
		color: var(--text-soft);
		transition:
			background-color var(--motion-standard) var(--ease-decelerate),
			color var(--motion-standard) var(--ease-decelerate);
	}

	.glyph.on {
		background: var(--tint-connections);
		color: #fff;
	}
</style>
