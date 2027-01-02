import { t, type MessageId } from "@lantharos/kontur";

type Region = Exclude<MessageId & `draft-encoding-${string}`, `draft-encoding-${"save" | "reopen"}`>;

/** What text can be written in, with what each is called and where it is from. */
const ENCODINGS: [name: string, code: string, region?: Region][] = [
  ["utf-8", "UTF-8"],
  ["utf-8-bom", "UTF-8 BOM"],
  ["utf-16le", "UTF-16 LE"],
  ["utf-16be", "UTF-16 BE"],
  ["windows-1252", "Windows 1252", "draft-encoding-western"],
  ["iso-8859-15", "ISO 8859-15", "draft-encoding-western"],
  ["windows-1250", "Windows 1250", "draft-encoding-central-european"],
  ["iso-8859-2", "ISO 8859-2", "draft-encoding-central-european"],
  ["windows-1251", "Windows 1251", "draft-encoding-cyrillic"],
  ["koi8-r", "KOI8-R", "draft-encoding-cyrillic"],
  ["windows-1253", "Windows 1253", "draft-encoding-greek"],
  ["windows-1254", "Windows 1254", "draft-encoding-turkish"],
  ["windows-1255", "Windows 1255", "draft-encoding-hebrew"],
  ["windows-1256", "Windows 1256", "draft-encoding-arabic"],
  ["windows-1257", "Windows 1257", "draft-encoding-baltic"],
  ["windows-1258", "Windows 1258", "draft-encoding-vietnamese"],
  ["shift_jis", "Shift JIS", "draft-encoding-japanese"],
  ["euc-jp", "EUC-JP", "draft-encoding-japanese"],
  ["gbk", "GBK", "draft-encoding-chinese-simplified"],
  ["gb18030", "GB 18030", "draft-encoding-chinese-simplified"],
  ["big5", "Big5", "draft-encoding-chinese-traditional"],
  ["euc-kr", "EUC-KR", "draft-encoding-korean"],
];

export const encodingName = (name: string) =>
  ENCODINGS.find(([known]) => known === name)?.[1] ?? name.toUpperCase();

export const encodingChoices = () =>
  ENCODINGS.map(([name, code, region]) => [name, region ? t(region, { code }) : code] as const);
