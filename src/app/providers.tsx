"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";

import { TooltipProvider } from "@/components/ui/tooltip";
import { useAlertsStore } from "@/lib/alerts/alerts-store";
import { useColorSchemeStore } from "@/lib/preferences/color-scheme-store";
import { useWatchlistStore } from "@/lib/preferences/watchlist-store";

export type ProvidersProps = {
  children: ReactNode;
};

export function Providers({ children }: ProvidersProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  useEffect(() => {
    useColorSchemeStore.getState().hydrate();
    useWatchlistStore.getState().hydrate();
    useAlertsStore.getState().hydrate();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
    </QueryClientProvider>
  );
}
