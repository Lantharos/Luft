import type { SignInWay } from "../../shared/types";
import { policy } from "../../shell/visibility";

/** Whether an organization lets people sign in this way. */
export const allowedWay = (way: SignInWay) => policy()!["sign-in"].ways?.includes(way) ?? true;
