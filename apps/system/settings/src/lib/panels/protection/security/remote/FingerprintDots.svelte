<script lang="ts">
	const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
	const CELLS = 32;

	let { fingerprint }: { fingerprint: string } = $props();

	let levels = $derived.by(() => {
		const digits = [...fingerprint.slice(fingerprint.indexOf(':') + 1)].map((char) => Math.max(ALPHABET.indexOf(char), 0));
		return Array.from({ length: CELLS }, (_, index) => digits[index % digits.length] / 63);
	});
</script>

<span class="dots" aria-hidden="true">
	{#each levels as level, index (index)}
		<i style:opacity={level < 0.35 ? 0.16 : 0.35 + level * 0.65}></i>
	{/each}
</span>

<style>
	.dots {
		display: grid;
		width: 76px;
		grid-template-columns: repeat(8, 1fr);
		gap: 3px;
	}

	i {
		aspect-ratio: 1;
		border-radius: 2px;
		background: var(--accent);
	}
</style>
