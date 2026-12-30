<script lang="ts">
	import { paths } from './paths';

	let { size = 20 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={paths.nextcloud} /></svg>
