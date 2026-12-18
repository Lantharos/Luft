<script lang="ts">
	import { fileUrl } from '@lantharos/sabine';
	import { commands } from '#lib/bindings.js';
	import { uriToPath } from './api';

	let { uri, class: className = '', alt = '' }: { uri: string; class?: string; alt?: string } = $props();
	let source = $state<string>();

	$effect(() => {
		const path = uriToPath(uri);
		source = undefined;
		if (!path) return;
		let current = true;
		void commands.appearanceThumbnail({ path }).then((thumbnail) => {
			if (current) source = fileUrl(thumbnail);
		});
		return () => { current = false; };
	});
</script>

{#if source}
	<img src={source} class={['size-full object-cover', className]} {alt} draggable="false" />
{/if}
