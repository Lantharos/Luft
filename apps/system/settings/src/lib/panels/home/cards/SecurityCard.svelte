<script lang="ts">
	import ShieldAlert from '@luft/symbols/icons/shield-alert';
	import ShieldCheck from '@luft/symbols/icons/shield-check';
	import { t } from '@luft/i18n';
	import type { SecurityState } from '#lib/panels/protection/security/state.svelte.js';
	import { summarize } from '#lib/panels/protection/security/summary.js';
	import HomeCard from '../HomeCard.svelte';

	let { security }: { security: SecurityState } = $props();

	let trust = $derived(security.trust!);
	let safe = $derived(summarize(trust, security.firmwareUpdates)?.safe ?? true);
</script>

<HomeCard
	icon={safe ? ShieldCheck : ShieldAlert}
	tint="protection"
	link="privacy"
	title={safe ? t('settings-home-protected') : t('settings-home-could-be-safer')}
	detail={trust.disk.encrypted ? t('settings-home-encrypted') : t('settings-home-not-encrypted')}
/>
