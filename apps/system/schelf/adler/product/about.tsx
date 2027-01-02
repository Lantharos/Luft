import { copyText, createMemo, createSignal, open, textScale, tw, type Accessor, type Child } from "@lantharos/adler";
import { app } from "@lantharos/adler/shell";
import {
  Button,
  bytes,
  colors,
  Dialog,
  FigureTile,
  formats,
  Icon,
  IconButton,
  NavTile,
  openDialog,
  type PlainMessageId,
  Selectable,
  t,
  Tiles,
} from "@lantharos/kontur";
import { categories, type Section } from "../catalog.ts";
import type { Block } from "../commands.ts";
import { AccessDialog } from "../permissions/abilities.tsx";
import { permissions } from "../store/access.ts";
import { day } from "../store/data.ts";
import { channelTitle, chooseChannel } from "./channel.tsx";
import { Formatted, intro } from "./formatted.tsx";
import type { Product } from "./model.ts";

const SIDE_BY_SIDE = 640;
const INTRO = 260;
const EMPTY: Block[] = [];
/** The most kinds of access to show as symbols on a tile. */
const SHOWN = 3;

const read = (title: string, blocks: Block[]) =>
  openDialog((close) => (
    <Dialog title={title} size="large" onClose={close}>
      <Formatted blocks={blocks} />
    </Dialog>
  ));

const license = (value: string) =>
  /proprietary/i.test(value) ? t("app-license-proprietary") : value.replace(/LicenseRef-/g, "");

function Description({ product }: { product: Product }) {
  return () => {
    const blocks = product.description();
    const start = intro(blocks, INTRO);
    return (
      <view class="flex-col items-start gap-3.5 pl-1">
        <Formatted blocks={start} />
        {start !== blocks && <Button label={t("store-more")} onClick={() => read(product.item().name, blocks)} />}
      </view>
    );
  };
}

function Figures({ product }: { product: Product }) {
  return () => {
    const { page, record, version } = product;
    const offered = page();
    const installed = record();
    const disk = installed ? installed.size : offered?.disk;
    const download = installed ? undefined : offered?.size;
    const current = version();
    const released = offered?.published && offered.version === current ? day(offered.published) : undefined;
    return (
      <Tiles columns={2} narrowest={130} fill>
        {[
          !!(download || disk) && (
            <FigureTile
              label={t(download ? "app-download-size" : "app-size")}
              value={bytes(download || disk!)}
              detail={download && disk ? t("app-size-on-disk", { size: bytes(disk) }) : undefined}
            />
          ),
          current && <FigureTile label={t("app-version")} value={current} detail={released} />,
        ]}
      </Tiles>
    );
  };
}

function Permissions({ product }: { product: Product }) {
  return () => {
    const record = product.record();
    const access = product.access();
    const managed = record?.source === "flatpak" || record?.source === "appImage";
    if (!product.page() || managed || !(access.access || access.extension || access.fullAccess)) return null;
    const rows = permissions(access);
    const names = rows.slice(0, SHOWN).map((row) => row.title);
    const icons = [...new Set(rows.map((row) => row.icon))].slice(0, SHOWN);
    return (
      <NavTile
        label={t("store-permissions")}
        value={
          access.fullAccess ? t("app-full-access") : new Intl.ListFormat(formats(), { type: "unit" }).format(names)
        }
        trailing={
          <view class="shrink-0 items-center gap-2.5">
            {icons.map((icon) => (
              <Icon name={icon} size={18} color={colors.soft} />
            ))}
            <Icon name="chevron-right" size={14} color={colors.muted} />
          </view>
        }
        onClick={() => openDialog((close) => <AccessDialog access={access} close={close} />)}
      />
    );
  };
}

function Origin({ product, close }: { product: Product; close: () => void }) {
  const { origin, repository, run, commit } = product.page()!.provenance!;
  const built = origin === "github-actions";
  const detail = !built
    ? t("app-provenance-uploaded-description")
    : !repository
      ? t("app-provenance-built-description")
      : commit
        ? t("app-provenance-built-commit", { repository, commit: commit.slice(0, 7) })
        : t("app-provenance-built-repository", { repository });
  const visit = (label: string, url: string) => <Button label={label} onClick={() => open(url)} />;
  return (
    <Dialog
      title={t(built ? "app-provenance-built" : "app-provenance-uploaded")}
      onClose={close}
      actions={
        <>
          {built && run?.startsWith("https://") && visit(t("app-provenance-run"), run)}
          {repository && visit(t("app-provenance-source"), "https://github.com/" + repository)}
        </>
      }
    >
      <Selectable style={tw("text-body text-muted")}>{detail}</Selectable>
    </Dialog>
  );
}

function sourceTile(product: Product) {
  const { page, record, item, developer } = product;
  const from = product.source();
  if (!from) return null;
  const installed = record();
  const provenance = page()?.provenance;
  const store = installed ? !!installed.listing : !item().origin || item().origin === "schelf";
  const label = store
    ? t("installed-kind-store")
    : installed
      ? from
      : page()?.added
        ? from
        : t(item().origin === "flathub" ? "app-from-flathub" : "app-from-fedora");
  const maker = developer();
  const { verified, verifiedAs } = page() ?? {};
  const art = store && app("com.lantharos.schelf").icon;
  return (
    <NavTile
      label={label}
      value={maker && t("app-made-by", { developer: maker })}
      icon={store ? "shopping-bag" : installed?.source === "system" ? "layers" : "package"}
      leading={art ? <image class="size-[32px] shrink-0" src={art} fit="contain" /> : undefined}
      trailing={
        <view class="shrink-0 items-center gap-2.5">
          {maker && verified && (
            <view
              accessibility={{
                role: "image",
                label: verifiedAs ? t("verified-as", { name: verifiedAs }) : t("store-verified"),
              }}
            >
              <Icon name="badge-check" size={18} color={colors.accent} />
            </view>
          )}
          {provenance && <Icon name="chevron-right" size={14} color={colors.muted} />}
        </view>
      }
      onClick={
        provenance ? () => openDialog((close) => <Origin product={product} close={close} />) : undefined
      }
    />
  );
}

function Facts({ product, close }: { product: Product; close: () => void }) {
  const item = product.item();
  const record = product.record();
  const page = product.page();
  const runsOn = page?.luft && !record && t("app-runs-on-luft", { version: page.luft });
  const facts: [title: PlainMessageId, value?: string | null][] = [
    ["app-version", [product.version(), runsOn].filter(Boolean).join(" · ")],
    ["app-license", page?.license && license(page.license)],
    [
      "app-source",
      record?.source === "flatpak" && record.installation
        ? t(record.installation === "user" ? "app-source-for-you" : "app-source-for-everyone", {
            source: product.source()!,
          })
        : product.source(),
    ],
    ["store-app-id", item.package ?? item.id],
    ["store-install-location", record?.path],
    ["app-commands", record?.commands.join(", ")],
  ];
  return (
    <Dialog title={t("app-details")} size="medium" onClose={close}>
      <Selectable style={tw("gap-3.5")}>
        {facts.map(
          ([title, value]) =>
            value && (
              <view class="items-center gap-3">
                <view class="flex-col grow min-w-0 gap-0.5">
                  <view class="text-body text-muted">{t(title)}</view>
                  <view class="text-label">{value}</view>
                </view>
                {title === "store-install-location" && (
                  <IconButton icon="copy" label={t("store-copy-path")} onClick={() => copyText(value)} />
                )}
              </view>
            ),
        )}
      </Selectable>
    </Dialog>
  );
}

interface AboutProps {
  product: Product;
  go: (section: Section) => void;
}

function More({ product, go, source }: AboutProps & { source: Accessor<boolean> }) {
  return () => {
    const page = product.page();
    const notes = page?.notes ?? EMPTY;
    const website = page?.homepage?.startsWith("https://") ? page.homepage : undefined;
    const news = page?.version && notes.length ? t("app-whats-new", { version: page.version }) : undefined;
    const group = product
      .item()
      .categories?.map((key) => key.toLowerCase())
      .find((key): key is keyof typeof categories => Object.hasOwn(categories, key));
    return (
      <Tiles columns={4} narrowest={190} fill>
        {[
          source() && sourceTile(product),
          news && <NavTile icon="sparkles" label={news} onClick={() => read(news, notes)} />,
          page && product.channels() && !product.unreleased() && (
            <NavTile
              icon="git-branch"
              label={t("app-channel")}
              value={channelTitle(page.choice!)}
              onClick={() => chooseChannel(product, page)}
            />
          ),
          website && (
            <NavTile
              icon="globe"
              label={t("app-website")}
              value={website.split("/")[2]!.replace(/^www\./, "")}
              onClick={() => open(website)}
            />
          ),
          group && <NavTile icon={categories[group]} label={t(`category-${group}`)} onClick={() => go(group)} />,
          <NavTile
            icon="info"
            label={t("app-details")}
            onClick={() => openDialog((close) => <Facts product={product} close={close} />)}
          />,
        ]}
      </Tiles>
    );
  };
}

function Column({ children }: { children: Child }) {
  return <view class="flex-col gap-2">{children}</view>;
}

/** What an app is, beside the facts that help decide about it. */
export function About({ product, go }: AboutProps) {
  const [width, resize] = createSignal(0);
  const told = createMemo(() => !!product.description().length);
  const beside = createMemo(() => told() && width() >= SIDE_BY_SIDE * textScale());
  const known = createMemo(() => told() || !!product.version() || !!product.record()?.size);
  const facts = () => (
    <Column>
      <Figures product={product} />
      <Permissions product={product} />
      {() => told() && sourceTile(product)}
    </Column>
  );
  return (
    <view class="flex-col gap-5" onLayout={(span) => resize(span)}>
      {() =>
        known() &&
        (beside() ? (
          <view class="gap-7">
            <view class="grow w-0 flex-col">
              <Description product={product} />
            </view>
            <view class="flex-col shrink-0" style={() => ({ width: Math.round(width() * 0.39) })}>
              {facts()}
            </view>
          </view>
        ) : (
          <view class="flex-col gap-5">
            {told() && <Description product={product} />}
            {facts()}
          </view>
        ))
      }
      <More product={product} go={go} source={() => !told()} />
    </view>
  );
}
