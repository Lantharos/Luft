<script lang="ts">
	import { appearance } from '@luft/ui';

	let { size }: { size: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 52 52" fill="#a3adb8" aria-hidden="true">
	<path d="M40.54 11.74C46.46 9.1 48.35-1.81 50.99 4.12C53.63 10.04 50.96 16.98 45.04 19.62C39.11 22.26 32.17 19.59 29.53 13.67C26.89 7.74 34.61 14.37 40.54 11.74Z" />
	<rect y="29" width="23" height="23" rx="7.5" />
	<g fill={appearance.scheme === 'dark' ? '#fff' : '#5f6a78'}>
		<rect width="23" height="23" rx="7.5" />
		<rect x="29" y="29" width="23" height="23" rx="7.5" />
	</g>
</svg>
