import type { z } from "zod";

export const readStoredJson = <T>(
  key: string,
  schema: z.ZodType<T>,
  fallback: T,
): T => {
  if (typeof window === "undefined") {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) {
      return fallback;
    }

    const parsedJson: unknown = JSON.parse(raw);
    const result = schema.safeParse(parsedJson);

    if (!result.success) {
      console.warn(
        `[preferences] Invalid stored value for "${key}"; using fallback.`,
        result.error.issues,
      );
      return fallback;
    }

    return result.data;
  } catch (error: unknown) {
    console.warn(
      `[preferences] Failed to read localStorage key "${key}"; using fallback.`,
      error,
    );
    return fallback;
  }
};

export const writeStoredJson = <T>(key: string, value: T): boolean => {
  if (typeof window === "undefined") {
    return false;
  }

  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error: unknown) {
    console.warn(
      `[preferences] Failed to write localStorage key "${key}".`,
      error,
    );
    return false;
  }
};
