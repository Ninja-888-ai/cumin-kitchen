import i18n from "i18next"
import { initReactI18next } from "react-i18next"

import en from "./en.json"
import de from "./de.json"

// Registered before init so the initial language is applied too.
i18n.on("languageChanged", () => {
  document.documentElement.lang = i18n.resolvedLanguage ?? i18n.language
})

// Cumin Kitchen shows English only: no language picker or browser detection.
// The German copy stays as dormant data so the upstream tests keep running.
void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, de: { translation: de } },
  lng: "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
})

// `{{slot, lowercase}}`: slot names are lower case mid-phrase ("Sun dinner").
i18n.services.formatter?.add("lowercase", (value, lng) =>
  String(value).toLocaleLowerCase(lng)
)

export default i18n
