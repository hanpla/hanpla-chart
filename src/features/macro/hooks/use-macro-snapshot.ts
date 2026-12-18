"use client";

import { useQuery } from "@tanstack/react-query";

import { macroSnapshotSchema } from "../schema";
import type { MacroSnapshot } from "../schema";

export const MACRO_SNAPSHOT_QUERY_KEY = ["macro", "snapshot"] as const;

const MACRO_STALE_TIME_MS = 30_000;
const MACRO_REFETCH_INTERVAL_MS = 60_000;

const fetchMacroSnapshotClient = async (): Promise<MacroSnapshot> => {
  const response = await fetch("/api/macro", {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Failed to load macro indicators (${response.status}).`);
  }

  const rawJson: unknown = await response.json();
  return macroSnapshotSchema.parse(rawJson);
};

export const useMacroSnapshot = () => {
  return useQuery({
    queryKey: MACRO_SNAPSHOT_QUERY_KEY,
    queryFn: fetchMacroSnapshotClient,
    staleTime: MACRO_STALE_TIME_MS,
    refetchInterval: MACRO_REFETCH_INTERVAL_MS,
    refetchIntervalInBackground: false,
  });
};
