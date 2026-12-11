import { luftFonts, luftLocales, sabineTarget } from '@luft/ui/vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { settingsRows } from './rows';

export default defineConfig({
	plugins: [luftFonts({ bundle: false }), luftLocales({ dirs: ['locales', '../../../packages/web/settings-pages/locales', '../../../packages/web/organization/locales'] }), sabineTarget(), settingsRows(), tailwindcss(), svelte()],
	clearScreen: false,
	server: {
		port: 5174,
		strictPort: true,
		watch: {
			ignored: ['**/desktop/**']
		}
	}
});
