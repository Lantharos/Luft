import type { SignInWay } from "../types";
import { policy } from "../../../shell/visibility";

/** Whether an organization lets people sign in this way. */
export const allowedWay = (way: SignInWay) => policy()!["sign-in"].ways?.includes(way) ?? true;
