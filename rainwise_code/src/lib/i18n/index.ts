import { en } from './en';
import { hi } from './hi';
import { kn } from './kn';
import type { SupportedLanguage, TranslationDict } from './types';

export { LANGUAGE_OPTIONS, type LanguageOption, type SupportedLanguage, type TranslationDict } from './types';

export const TRANSLATIONS: Record<SupportedLanguage, TranslationDict> = {
  en,
  kn,
  hi,
};

export function isSupportedLanguage(val: string | null | undefined): val is SupportedLanguage {
  return val === 'en' || val === 'kn' || val === 'hi';
}
