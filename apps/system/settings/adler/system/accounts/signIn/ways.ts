import { policy, type Policy } from "../../../commands";

type SignInWay = NonNullable<Policy["sign-in"]["ways"]>[number];

/** Whether an organization lets people sign in this way. */
export const allowedWay = (way: SignInWay) => policy()["sign-in"].ways?.includes(way) ?? true;
