import { useSyncExternalStore } from "react";
import languages from "../../internal/uilocale/languages.json";
import { setMessages, translate } from "./message-catalog.mjs";

export { languages, translate };
export const defaultLanguage = "zh-CN";
export const systemLanguage = "system";
export const supportedLanguageIds = new Set(["zh-CN", "en"]);
export const selectableLanguages = languages.filter(({ id }) => supportedLanguageIds.has(id));

function normalizeActiveLanguage(id) {
  if (supportedLanguageIds.has(id)) return id;
  if (typeof id === "string" && id.toLowerCase().startsWith("zh")) return defaultLanguage;
  return "en";
}

const catalogs = import.meta.glob("./locales/en.json", { import: "default" });
const listeners = new Set();
let state = { language: systemLanguage, active: defaultLanguage };

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useInterfaceLanguage() {
  return useSyncExternalStore(subscribe, () => state);
}

export function activeInterfaceLanguage() {
  return state.active;
}

export async function prepareInterfaceLanguage(active) {
  const resolved = normalizeActiveLanguage(active);
  if (resolved === defaultLanguage) return {};
  const load = catalogs[`./locales/${resolved}.json`];
  if (!load) throw new Error(translate("请选择支持的界面语言。"));
  return load();
}

export async function applyInterfaceLanguage(preference, catalog) {
  const resolvedId = normalizeActiveLanguage(preference.active);
  const language = selectableLanguages.find(item => item.id === resolvedId) || languages.find(item => item.id === defaultLanguage);
  if (!language) throw new Error(translate("请选择支持的界面语言。"));
  const resolvedPref = preference.language === systemLanguage || supportedLanguageIds.has(preference.language)
    ? preference.language
    : systemLanguage;
  setMessages(catalog ?? await prepareInterfaceLanguage(language.id));
  document.documentElement.lang = language.id;
  document.documentElement.dir = "ltr";
  state = { language: resolvedPref, active: language.id };
  for (const listener of listeners) listener();
}

export function useTranslation() {
  useInterfaceLanguage();
  return translate;
}
