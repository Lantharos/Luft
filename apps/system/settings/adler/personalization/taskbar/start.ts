import type { SearchEngine } from "../../commands";

export const WEB_SEARCH: { value: SearchEngine; label: string }[] = [
  { value: "duckduckgo", label: "DuckDuckGo" },
  { value: "google", label: "Google" },
  { value: "bing", label: "Bing" },
  { value: "brave", label: "Brave Search" },
  { value: "ecosia", label: "Ecosia" },
  { value: "startpage", label: "Startpage" },
  { value: "kagi", label: "Kagi" },
];
