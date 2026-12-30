import { createSignal } from "@lantharos/adler";

export const search = Symbol("search");
export const [focused, focus] = createSignal<symbol | null>(null);
export const searchFocused = () => focused() === search;
export const textFocused = () => focused() !== null;
export const focusSearch = (value: boolean) => focus(value ? search : null);
export const [fieldSubmits, setFieldSubmits] = createSignal(false);
export const [sidebarOpen, showSidebar] = createSignal(false);
