import {ThemeId, ThemeMode} from '../types/portal';

export interface ThemeOption {
  id: ThemeId;
  mode: ThemeMode;
  label: string;
  shortLabel: string;
  previewBg: string;
  previewMenu1: string;
  previewAccent: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'claro-gelo',
    mode: 'light',
    label: 'Gelo Corporativo',
    shortLabel: 'Claro · Gelo',
    previewBg: '#f8fafc',
    previewMenu1: '#ffffff',
    previewAccent: '#0f2b5b',
  },
  {
    id: 'claro-marfim',
    mode: 'light',
    label: 'Marfim Suave',
    shortLabel: 'Claro · Marfim',
    previewBg: '#f6f3ec',
    previewMenu1: '#fffdf8',
    previewAccent: '#163669',
  },
  {
    id: 'claro-azulado',
    mode: 'light',
    label: 'Cinza Azulado',
    shortLabel: 'Claro · Azulado',
    previewBg: '#eaf0f6',
    previewMenu1: '#f8fafd',
    previewAccent: '#0d2854',
  },
  {
    id: 'escuro-grafite',
    mode: 'dark',
    label: 'Grafite Azulado',
    shortLabel: 'Escuro · Grafite',
    previewBg: '#1f2530',
    previewMenu1: '#272f3d',
    previewAccent: '#2563eb',
  },
  {
    id: 'escuro-noite',
    mode: 'dark',
    label: 'Azul Crepúsculo',
    shortLabel: 'Escuro · Noite',
    previewBg: '#162236',
    previewMenu1: '#1d2c45',
    previewAccent: '#1d4ed8',
  },
  {
    id: 'escuro-carbono',
    mode: 'dark',
    label: 'Ardósia Petróleo',
    shortLabel: 'Escuro · Petróleo',
    previewBg: '#18262b',
    previewMenu1: '#203138',
    previewAccent: '#0369a1',
  },
];

const THEME_STORAGE_KEY = 'portal_bi_theme_v1';

export function loadSavedTheme(): ThemeId {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY) as ThemeId | null;
    if (raw && THEME_OPTIONS.some((t) => t.id === raw)) {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'claro-gelo';
}

export function saveTheme(themeId: ThemeId): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // ignore
  }
}

export function getThemeOption(themeId: ThemeId): ThemeOption {
  return THEME_OPTIONS.find((t) => t.id === themeId) || THEME_OPTIONS[0];
}
