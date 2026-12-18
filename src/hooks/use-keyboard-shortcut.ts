"use client";

import { useEffect, useRef } from "react";

export type KeyboardShortcutConfig = {
  key: string;
  isCtrlOrMeta?: boolean;
  isShift?: boolean;
  isAlt?: boolean;
  shouldIgnoreInputs?: boolean;
  shouldPreventDefault?: boolean;
};

const isEditableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  const tagName = target.tagName;
  return (
    tagName === "INPUT" ||
    tagName === "TEXTAREA" ||
    tagName === "SELECT" ||
    target.isContentEditable
  );
};

const matchesShortcut = (
  event: KeyboardEvent,
  shortcut: KeyboardShortcutConfig,
): boolean => {
  if (event.key.toLowerCase() !== shortcut.key.toLowerCase()) {
    return false;
  }

  if (shortcut.isCtrlOrMeta !== undefined) {
    const hasCtrlOrMeta = event.ctrlKey || event.metaKey;
    if (hasCtrlOrMeta !== shortcut.isCtrlOrMeta) {
      return false;
    }
  }

  if (shortcut.isShift !== undefined && event.shiftKey !== shortcut.isShift) {
    return false;
  }

  if (shortcut.isAlt !== undefined && event.altKey !== shortcut.isAlt) {
    return false;
  }

  return true;
};

/**
 * Registers a global window `keydown` shortcut listener with input-element awareness.
 */
export const useKeyboardShortcut = (
  shortcuts: KeyboardShortcutConfig | readonly KeyboardShortcutConfig[],
  onTrigger: (event: KeyboardEvent) => void,
  isEnabled = true,
): void => {
  const onTriggerRef = useRef(onTrigger);
  const shortcutsRef = useRef(shortcuts);

  useEffect(() => {
    onTriggerRef.current = onTrigger;
  }, [onTrigger]);

  useEffect(() => {
    shortcutsRef.current = shortcuts;
  }, [shortcuts]);

  useEffect(() => {
    if (!isEnabled || typeof window === "undefined") {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.repeat) {
        return;
      }

      const list = Array.isArray(shortcutsRef.current)
        ? shortcutsRef.current
        : [shortcutsRef.current];

      for (const shortcut of list) {
        if (!matchesShortcut(event, shortcut)) {
          continue;
        }

        const shouldIgnore = shortcut.shouldIgnoreInputs ?? true;
        if (
          shouldIgnore &&
          (isEditableTarget(event.target) ||
            isEditableTarget(document.activeElement))
        ) {
          continue;
        }

        if (shortcut.shouldPreventDefault ?? true) {
          event.preventDefault();
        }

        onTriggerRef.current(event);
        return;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isEnabled]);
};
