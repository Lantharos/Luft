import { hardware } from "../sections/shared";
import type { Destination } from "../pages";
import { Inputs, Mouse } from "../sections/input";
import { NavGrid } from "./navigation";

export function Devices({ visible, open }: { visible: (id: Destination) => boolean; open: (id: Destination) => void }) {
  const devices = ["keyboard", "pen", "printers"] as const;
  return (
    <>
      {() => <NavGrid ids={devices.filter((id) => visible(id) && (id !== "pen" || hardware()?.pen !== false))} open={open} />}
      {visible("keyboard") && <Inputs />}
      {visible("mouse") && <Mouse detected />}
    </>
  );
}
