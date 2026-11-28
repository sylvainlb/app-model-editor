// i18n.js — English pivot (R2.1); other languages via locale files only.
import en from './locales/en.json' with { type: 'json' };
import fr from './locales/fr.json' with { type: 'json' };

const LOCALES = { en, fr };

export function createI18n(locale = 'en') {
  const dict = LOCALES[locale] || en;
  return {
    locale,
    t(key, vars) {
      let s = dict[key] ?? en[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    }
  };
}
