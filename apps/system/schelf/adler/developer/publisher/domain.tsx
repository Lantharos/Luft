import { copyText, createSignal } from "@lantharos/adler";
import { ago, Button, showMessage, t } from "@lantharos/kontur";
import { change } from "../change.tsx";
import { Line } from "../dashboard.tsx";
import { listen, reload, send, type Query } from "../resources.ts";
import type { CustomDomainState, PublisherDomain } from "../types.ts";

const DOMAIN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.){2,}[a-z]{2,63}$/i;

function CheckAgain({ domain, query }: { domain: string; query: Query }) {
  const [busy, work] = createSignal(false);
  let request = 0;
  listen(
    () => request,
    (_, error) => {
      work(false);
      if (error) showMessage(domain, error);
      else reload((value) => value + 1);
    },
  );
  const check = () => {
    work(true);
    request = send(query);
  };
  return <Button label={t("developer-domain-check-again")} busy={busy} onClick={check} />;
}

export function DomainRecords({ domain, query }: { domain: CustomDomainState; query?: Query }) {
  const checked =
    domain.checked_at && t("developer-domain-checked", { when: ago(Date.parse(domain.checked_at) / 1000) });
  return (
    <>
      <Line title={domain.domain} detail={[domain.waiting, checked].filter(Boolean).join(" · ")}>
        {(domain.status !== "proving" || !domain.waiting) && (
          <view class="text-body text-muted">{t("developer-domain-" + domain.status)}</view>
        )}
        {query && domain.status !== "active" && <CheckAgain domain={domain.domain} query={query} />}
      </Line>
      {domain.records.map(({ type, name, value }) => (
        <Line title={t("developer-domain-record", { type, name })} detail={value}>
          <Button label={t("developer-domain-copy-value")} onClick={() => copyText(value)} />
        </Line>
      ))}
    </>
  );
}

export function Domain({ domain, id, manage }: { domain: PublisherDomain; id: string; manage: boolean }) {
  const ask = (domain: string | null): Query => ({
    view: "ask",
    action: { type: "publisher.domain", publisher: id, domain },
  });
  const choose = () =>
    change({
      title: t("developer-domain-dialog-title"),
      detail: t("developer-domain-dialog-description"),
      field: t("developer-domain-field"),
      placeholder: t("developer-domain-placeholder"),
      valid: (value) => DOMAIN.test(value),
      label: t("developer-domain-continue"),
      asks: (value) => t("developer-domain-serve", { domain: value.toLowerCase() }),
      submit: (value) => ask(value.toLowerCase()),
    });
  const stop = (domain: string) =>
    change({
      title: t("developer-domain-stop-using", { domain }),
      label: t("developer-domain-stop"),
      asks: () => t("developer-domain-stop-serving"),
      submit: () => ask(null),
    });
  return (
    <view class="flex-col bg-raised rounded-group p-1">
      {domain ? (
        <>
          <DomainRecords domain={domain} query={manage ? { view: "checkDomain", id } : undefined} />
          {manage && (
            <Line title={t("developer-domain-stop-using", { domain: domain.domain })}>
              <Button label={t("developer-domain-stop")} onClick={() => stop(domain.domain)} />
            </Line>
          )}
        </>
      ) : (
        <Line title={t("developer-domain-default")}>
          {manage && <Button label={t("developer-domain-use")} onClick={choose} />}
        </Line>
      )}
    </view>
  );
}
