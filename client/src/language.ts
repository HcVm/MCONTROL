import { useSyncExternalStore } from 'react';
import { spanish } from './spanish';

export type Language = 'en' | 'es';
const key = 'mcontrol.language';
function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(key);
    if (saved === 'en' || saved === 'es') return saved;
  } catch { /* Third-party frames may block local storage. */ }
  return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
}

let language = initialLanguage();
document.documentElement.lang = language;
document.title = "MCONTROL · " + tr("Workspace");
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useLanguage() {
  return useSyncExternalStore(subscribe, () => language);
}

export function setLanguage(next: Language) {
  language = next;
  document.documentElement.lang = language;
  document.title = 'MCONTROL · ' + tr('Workspace');
  try { localStorage.setItem(key, next); } catch { /* Keep this session active. */ }
  listeners.forEach(listener => listener());
}

export function tr(text: string) {
  if (language === 'en') return text;
  const key = text.trim();
  return Object.hasOwn(spanish, key) ? text.replace(key, () => spanish[key]) : text;
}

export function matchesText(text: string, query: string) {
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return normalize(text).includes(normalize(query.trim()));
}
