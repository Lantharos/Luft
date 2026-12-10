<script lang="ts">
	import RefreshCw from '@luft/symbols/icons/refresh-cw';
	import { t } from '@luft/i18n';
	import { describe, fractionOf } from '#lib/panels/system/updates/activity.js';
	import { versionLabel } from '#lib/panels/system/version.js';
	import { updates } from '#lib/state/updates.svelte.js';
	import HomeCard from '../HomeCard.svelte';

	let overview = $derived(updates.overview);
	let running = $derived(describe(updates.activity));
	let fraction = $derived(fractionOf(updates.activity));
	let waiting = $derived(Boolean(overview?.system.available || overview?.system.staged));
	let version = $derived(overview?.system.current?.version);
	let title = $derived.by(() => {
		if (running) return running;
		if (waiting) return t('settings-home-update-ready');
		return overview?.checked ? t('settings-home-up-to-date') : t('settings-home-never-checked');
	});
</script>

<HomeCard icon={RefreshCw} tint="system" link="system" {title} detail={version ? versionLabel(version) : null} level={running ? (fraction ?? 0) : null} />
