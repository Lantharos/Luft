<script lang="ts">
	import { t } from '@luft/i18n';
	import { basename } from '@luft/ui';
	import NameDialog from './NameDialog.svelte';
	import { themes } from './themes.svelte';

	interface Props {
		path: string;
		onclose: () => void;
	}

	let { path, onclose }: Props = $props();

	let name = $derived(
		basename(path)
			.replace(/\.[^.]+$/, '')
			.replace(/[-_]/g, ' ')
	);
</script>

<NameDialog title={t('settings-themes-from-wallpaper')} {name} onsave={(name) => themes.fromWallpaper(path, name)} {onclose} />
