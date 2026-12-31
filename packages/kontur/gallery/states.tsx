import { createSignal } from "@lantharos/adler";
import { Button, Empty, Failure, Loading, Segmented } from "../index.ts";

export function States() {
  const [state, setState] = createSignal("empty");
  return (
    <view class="grow flex-col items-center">
      <Segmented
        label="State"
        current={state}
        options={[
          ["empty", "Empty"],
          ["loading", "Loading"],
          ["failure", "Failure"],
        ]}
        choose={setState}
      />
      {() =>
        state() === "empty" ? (
          <Empty icon="folder" title="This folder is empty" action={<Button label="New folder" onClick={() => {}} />} />
        ) : state() === "loading" ? (
          <Loading label="Loading" />
        ) : (
          <Failure
            title="Couldn’t load your printers"
            reason="cups: connection refused"
            retry={() => setState("loading")}
          />
        )
      }
    </view>
  );
}
