import type { StarlightSidebarTopicsUserConfig } from 'starlight-sidebar-topics';

const group = (label: string, directory: string, collapsed = false) => ({
	label,
	collapsed,
	items: [{ autogenerate: { directory } }]
});

export const topics: StarlightSidebarTopicsUserConfig = [
	{
		label: 'Use Luft',
		link: '/start/what-is-luft/',
		items: [
			group('Getting started', 'start'),
			{
				label: 'Using Luft',
				items: [group('The desktop', 'desktop'), group('Windows and workspaces', 'windows'), group('Make it yours', 'personalize')]
			},
			group('Apps', 'apps', true),
			group('Files and accounts', 'files'),
			group('System', 'system'),
			group('Organizations', 'organizations')
		]
	},
	{
		label: 'Build for Luft',
		link: '/build/writing-apps/',
		items: [
			{
				label: 'Apps',
				items: ['build/writing-apps', 'build/adler', 'build/adler/command-line', 'build/adler/desktop', 'build/adler/editing', 'build/adler/packaging', 'build/kontur', 'build/conventions', 'build/glass', 'build/alerts', 'build/colours-and-motion', 'build/links', 'build/dbus']
			},
			group('Sandbox and permissions', 'build/sandbox'),
			group('Extensions', 'build/extensions'),
			group('File formats', 'build/file-formats', true),
			{
				label: 'Reference',
				items: [group('Wayland protocols', 'build/reference/protocols', true), group('D-Bus interfaces', 'build/reference/dbus', true)]
			}
		]
	},
	{
		label: 'Inside Luft',
		link: '/inside/differences/',
		items: [
			{ label: 'Overview', items: ['inside/differences', 'inside/architecture'] },
			{
				label: 'Working on Luft',
				items: ['inside/building', 'inside/contributing', 'inside/testing', 'inside/testing-vms', 'inside/translating']
			},
			group('The desktop', 'inside/desktop', true),
			group('The system', 'inside/system', true),
			group('Organizations', 'inside/organizations', true),
			group('Security', 'inside/security', true)
		]
	}
];
