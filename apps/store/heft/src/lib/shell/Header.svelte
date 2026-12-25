<script lang="ts">
	import Settings from '@luft/symbols/icons/settings-2';
	import { t } from '@luft/i18n';
	import { IconButton, WindowControls } from '@luft/ui';
	import SettingsDialog from '#lib/settings/SettingsDialog.svelte';
	import { closing } from '#lib/app/closing.svelte.js';
	import Tabs from './Tabs.svelte';

	let settingsOpen = $state(false);
</script>

<header class="drag-region flex h-[50px] flex-none items-center gap-3 pr-4 pl-3">
	<Tabs />
	<div class="flex-1"></div>
	<div data-no-drag>
		<IconButton icon={Settings} label={t('settings-title')} onclick={() => (settingsOpen = true)} />
	</div>
	<WindowControls onclose={() => void closing.close()} />
</header>

{#if settingsOpen}
	<SettingsDialog onclose={() => (settingsOpen = false)} />
{/if}
