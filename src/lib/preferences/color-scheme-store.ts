"use client";

import { create } from "zustand";

import {
  COLOR_SCHEME,
  colorSchemeSchema,
  STORAGE_KEYS,
  type ColorScheme,
} from "./schema";
import { readStoredJson, writeStoredJson } from "./storage";

export type ColorSchemeState = {
  colorScheme: ColorScheme;
  isHydrated: boolean;
  hydrate: () => void;
  setColorScheme: (scheme: ColorScheme) => void;
  toggleColorScheme: () => void;
};

const applyColorSchemeToDom = (scheme: ColorScheme): void => {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.colorScheme = scheme;
  }
};

export const useColorSchemeStore = create<ColorSchemeState>((set, get) => ({
  colorScheme: COLOR_SCHEME.KR,
  isHydrated: false,
  hydrate: () => {
    const stored = readStoredJson(
      STORAGE_KEYS.COLOR_SCHEME,
      colorSchemeSchema,
      COLOR_SCHEME.KR,
    );
    applyColorSchemeToDom(stored);
    set({ colorScheme: stored, isHydrated: true });
  },
  setColorScheme: (scheme) => {
    applyColorSchemeToDom(scheme);
    writeStoredJson(STORAGE_KEYS.COLOR_SCHEME, scheme);
    set({ colorScheme: scheme });
  },
  toggleColorScheme: () => {
    const nextScheme: ColorScheme =
      get().colorScheme === COLOR_SCHEME.KR
        ? COLOR_SCHEME.GLOBAL
        : COLOR_SCHEME.KR;
    get().setColorScheme(nextScheme);
  },
}));
