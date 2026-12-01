"use client";

import { useEffect, useState } from "react";
import type { ApiSlot } from "@/lib/calendar/week";

interface State {
  baseKey: string;
  slots?: ApiSlot[];
  error?: string;
}

/*
 * One week of slots for a resource. `refresh` re-fetches without blanking
 * the grid; changing the resource or week shows the loading state.
 */
export function useAvailability(resourceId: string, from: string, refresh: number) {
  const baseKey = `${resourceId}|${from}`;
  const [state, setState] = useState<State>({ baseKey: "" });

  useEffect(() => {
    const ac = new AbortController();
    fetch(`/api/availability?resourceId=${resourceId}&from=${from}`, {
      signal: ac.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!res.ok) throw new Error(json?.message ?? "Couldn't load availability.");
        return json as { slots: ApiSlot[] };
      })
      .then((json) => setState({ baseKey, slots: json.slots }))
      .catch((e: Error) => {
        if (e.name === "AbortError") return;
        const message =
          e instanceof TypeError ? "Couldn't load availability. Check your connection." : e.message;
        setState((prev) =>
          prev.baseKey === baseKey && prev.slots ? prev : { baseKey, error: message }
        );
      });
    return () => ac.abort();
  }, [resourceId, from, refresh, baseKey]);

  const current = state.baseKey === baseKey;
  return {
    loading: !current,
    slots: current ? state.slots : undefined,
    error: current ? state.error : undefined,
  };
}
