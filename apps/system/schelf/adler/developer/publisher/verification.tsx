import { open } from "@lantharos/adler";
import { Button, Icon, Tiles, colors, t } from "@lantharos/kontur";
import type { Namespace, Publisher, Verification as VerificationState } from "../../commands.ts";
import { day } from "../../store/data.ts";
import { Heading, Line } from "../dashboard.tsx";

const PAGE = "https://schelf.store/dashboard/settings/verification";
const GIVES = [
  ["mark", "badge-check"],
  ["short", "square-terminal"],
  ["extensions", "puzzle"],
  ["domain", "globe"],
] as const;

export function Verification({
  state,
  publisher,
  openNamespaces,
}: {
  state: VerificationState;
  publisher: Publisher;
  openNamespaces: () => void;
}) {
  const { verified, current } = state;
  const status = current && t(`developer-verification-${current.status}`);
  const step = verified ? "open" : current ? "continue" : "start";
  return (
    <>
      <view class="flex-col bg-raised rounded-group p-1">
        <Line
          title={t(verified ? "developer-verification-verified" : "developer-verification-unverified", {
            publisher: publisher.name,
          })}
          detail={
            current?.decided_at
              ? t("developer-verification-decided", { status: status!, date: day(current.decided_at) })
              : (status ?? undefined)
          }
          leading={verified && <Icon name="badge-check" size={20} />}
        >
          {publisher.role === "owner" && (
            <Button label={t(`developer-verification-${step}-browser`)} onClick={() => open(PAGE)} />
          )}
        </Line>
        {current?.reason && <Line title={t("developer-verification-reason")} detail={current.reason} />}
        {current?.legal_name && (
          <Line title={t("developer-verification-legal-name")}>
            <view class="text-body text-muted">{current.legal_name}</view>
          </Line>
        )}
        {current?.domains.map(({ name, proof }) => (
          <Line
            title={name}
            detail={proof ? t("developer-verification-proven-by", { proof }) : t("developer-not-proven")}
          />
        ))}
        <Line title={t("developer-verification-namespaces")} onClick={openNamespaces} />
      </view>
      <Heading title={t(verified ? "developer-verification-gives" : "developer-verification-would-give")} />
      <Tiles>
        {GIVES.map(([id, icon]) => (
          <view class="grow rounded-group bg-raised items-center gap-3 px-4 py-3.5">
            <Icon name={icon} size={20} color={colors.muted} />
            <view class="grow min-w-0 text-body font-medium">{t(`developer-verification-gives-${id}`)}</view>
          </view>
        ))}
      </Tiles>
    </>
  );
}

export function NamespaceList({ namespaces }: { namespaces: Namespace[] }) {
  if (!namespaces.length) return <view class="text-muted px-3 py-4">{t("developer-nothing-yet")}</view>;
  return (
    <view class="flex-col bg-raised rounded-group p-1">
      {namespaces.map(({ prefix, verified, verified_at }) => (
        <Line
          title={prefix}
          detail={
            verified_at
              ? t("developer-verification-proven-on", { date: day(verified_at) })
              : t(verified ? "developer-verification-proven" : "developer-not-proven")
          }
        />
      ))}
    </view>
  );
}
