import { luftFonts, luftLocales, sabineTarget } from '@luft/ui/vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [luftFonts({ bundle: false }), luftLocales({ dirs: ['locales', '../../../packages/web/organization/locales'] }), sabineTarget(), tailwindcss(), svelte()],
	clearScreen: false,
	server: {
		port: 5186,
		strictPort: true,
		watch: {
			ignored: ['**/desktop/**']
		}
	}
});
