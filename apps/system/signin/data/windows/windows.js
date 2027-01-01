const open = window.open;

window.open = (url, name, features) => open(url, name, features || 'popup');

window.addEventListener('click', (event) => {
  const link = event.composedPath().find((node) => node instanceof HTMLAnchorElement && node.target === '_blank');
  if (!link?.href || event.defaultPrevented) return;
  event.preventDefault();
  open(link.href, '', 'popup,noopener');
});
