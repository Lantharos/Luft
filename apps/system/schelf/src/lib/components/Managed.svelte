<script lang="ts">
	import Lock from '@luft/symbols/icons/lock';
	import { t } from '@luft/i18n';
	import { policy } from '#lib/state/policy.svelte.js';

	let { app = false }: { app?: boolean } = $props();
</script>

<p class="inline-flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]"><Lock size={13} />{t(app && policy.systemAppsOnly ? 'schelf-managed-downloaded' : 'schelf-managed')}</p>
