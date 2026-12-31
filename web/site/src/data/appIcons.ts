const icons = import.meta.glob<string>(['../../../../apps/*/*/public/favicon.svg', '../../../../apps/*/*/data/com.lantharos.*.svg'], { eager: true, query: '?no-inline', import: 'default' });

export const appIcon = (id: string) => Object.entries(icons).find(([path]) => path.endsWith(`/${id}/public/favicon.svg`) || path.endsWith(`/com.lantharos.${id}.svg`))?.[1];
