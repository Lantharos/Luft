import { settings } from "../commands.ts";
import { looks } from "../editor/looks.ts";
import { tone, type TextSpan } from "@lantharos/adler";
import { colors } from "@lantharos/kontur";

/** A few lines of a program as they look with what is chosen. */
export function Preview() {
  const ink = (text: string, look?: string): TextSpan => {
    const { color = colors.text, italic } = (look && looks[look]) || {};
    return { text, color: tone(color), italic };
  };
  const indent = () => ink(" ".repeat(settings().width));
  const lines = (): TextSpan[][] => [
    [ink("fn", "keyword"), ink(" "), ink("greet", "function"), ink("(", "operator"), ink("name"), ink(": &", "operator"), ink("str", "type"), ink(") {", "operator")],
    [indent(), ink("// Said from sunrise until the last coffee of the morning is gone, whoever is at the door.", "comment")],
    [indent(), ink("println!", "function"), ink("(", "operator"), ink('"Mirëmëngjes, {name}!"', "string"), ink(");", "operator")],
    [ink("}", "operator")],
  ];
  return (
    <view class="rounded-group bg-raised shrink-0 flex-col justify-center px-5 overflow-hidden" style={{ height: 168 }}>
      {() =>
        lines().map((line) => (
          <view
            class="shrink-0"
            spans={line}
            style={{ family: "mono", fontSize: settings().textSize, lineHeight: 1.3, truncate: !settings().wrap }}
          />
        ))
      }
    </view>
  );
}
