import type { Child } from "@lantharos/adler";
import { Segmented } from "../controls/segmented.tsx";
import { Select, type SelectProps } from "../controls/select.tsx";
import { Slider, type SliderProps } from "../controls/slider.tsx";
import { Stepper, type StepperProps } from "../controls/stepper.tsx";
import { TextField, type FieldProps } from "../input/field.tsx";
import { PasswordField, type PasswordProps } from "../input/password.tsx";
import { Row, ValueRow, type RowProps } from "./row.tsx";

const SIDE_BY_SIDE = 26;

/** Shows two or three short choices side by side, any others in a dropdown, and one that’s all there is as text. */
export function SelectRow<T extends string | number | boolean>(
  props: Omit<RowProps, "children" | "leading"> & SelectProps<T>,
) {
  const { label, icon, detail, problem, ...choice } = props;
  const only = choice.options.length === 1 ? choice.options[0]! : undefined;
  if (only && only[0] === choice.current())
    return <ValueRow label={label} icon={icon} detail={detail} problem={problem} value={only[1]} />;
  const letters = choice.options.reduce((sum, [, text]) => sum + text.length, 0);
  const short = choice.options.length <= 3 && letters <= SIDE_BY_SIDE;
  return (
    <Row label={label} icon={icon} detail={detail} problem={problem}>
      {short ? <Segmented label={label} {...choice} /> : <Select label={label} {...choice} />}
    </Row>
  );
}

type FieldRowProps = Omit<RowProps, "children" | "leading"> &
  Pick<FieldProps, "value" | "onChange" | "onSubmit" | "placeholder"> &
  Pick<PasswordProps, "reveal"> & { secret?: boolean };

/** One line of text in a form with other settings. */
export function FieldRow({ label, icon, detail, problem, secret, reveal, placeholder = "", ...field }: FieldRowProps) {
  return (
    <Row label={label} icon={icon} detail={detail} problem={problem}>
      <view class="shrink-0" style={{ width: 260, maxWidth: "60%" }}>
        {secret ? (
          <PasswordField label={label} placeholder={placeholder} reveal={reveal} {...field} />
        ) : (
          <TextField label={label} placeholder={placeholder} {...field} />
        )}
      </view>
    </Row>
  );
}

export function StepperRow(props: Omit<RowProps, "children"> & StepperProps) {
  const { icon, leading, detail, problem, ...stepper } = props;
  return (
    <Row label={props.label} icon={icon} leading={leading} detail={detail} problem={problem}>
      <Stepper {...stepper} />
    </Row>
  );
}

/** The amount shows beside the slider when there’s a `format` for it. */
export function SliderRow(props: Omit<RowProps, "children"> & SliderProps & { trailing?: Child }) {
  const { icon, leading, detail, problem, trailing, ...slider } = props;
  return (
    <Row label={props.label} icon={icon} leading={leading} detail={detail} problem={problem}>
      <view class="shrink-0 items-center gap-3" style={{ width: 300, maxWidth: "60%" }}>
        <Slider {...slider} />
        {props.format && (
          <view class="shrink-0 justify-end text-body text-muted tabular-nums" style={{ minWidth: 44 }}>
            {() => props.format!(props.current())}
          </view>
        )}
      </view>
      {trailing}
    </Row>
  );
}
