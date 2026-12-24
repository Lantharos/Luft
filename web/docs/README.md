# Luft docs

The documentation site at [docs.luft.computer](https://docs.luft.computer), built with [Starlight](https://starlight.astro.build) and served from Cloudflare Workers. It shares its colours, fonts and logo with the website through [`web/shared`](../shared).

| Path | Holds |
| --- | --- |
| `src/content/docs` | The pages: Use Luft in the top folders, Build for Luft in `build`, Inside Luft in `inside` |
| `src/reference` | Writes the Wayland protocol and D-Bus reference into `build/reference` before every build, from Kestrel’s protocol XML and `packages/dbus/introspection` |
| `src/sidebar.ts` | The three areas and their sidebars |
| `src/assets/shots` | Screenshots, with a `-light` twin where there is one |
| `src/asks` | The `asks` frontmatter of user pages, how search indexes it, and its check |
| `src/components` | The screenshot component, the home page's index and Starlight overrides |
| `src/styles` | Luft's palette mapped onto Starlight |

## Develop

```sh
bun install                # once, from the repository root
bun run dev                # http://localhost:4321
bun run build              # into dist, failing on any broken link
bun run preview            # the build, served by wrangler as Cloudflare will
```

The build reads Wayland protocols from a sibling `kestrel` checkout when present. Otherwise it downloads the Kestrel revision pinned in `desktop/versions.env` and reads the protocols from that archive.

Screenshots come from `kestrel/tools/session.sh capture`. Put them in `src/assets/shots` as WebP; the build makes AVIF and WebP in every size the page needs. `<Shot name="gust-panel" />` shows `gust-panel.webp`, and `gust-panel-light.webp` in the light style.

## Deploy

```sh
bunx wrangler login
bun run deploy             # builds and deploys the luft-docs Worker on docs.luft.computer
```
