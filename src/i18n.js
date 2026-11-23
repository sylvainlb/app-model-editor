// i18n.js — English pivot (R2.1); other languages via locale files only.
import en from './locales/en.json' with { type: 'json' };
import fr from './locales/fr.json' with { type: 'json' };

const LOCALES = { en, fr };

export function createI18n(locale = 'en') {
  const dict = LOCALES[locale] || en;
  return {
    locale,
    t(key) {
      return dict[key] ?? en[key] ?? key;
    }
  };
}
