import { useEffect, useRef } from "react";

import {
  connectSocket,
  onDriverOrderUpdate,
  onDriverShiftUpdate,
  onSocketConnect,
  type DriverOrderUpdate,
  type DriverShiftUpdate,
} from "../socket/socket";

interface Options {
  /* Refresh on shift start / end (default true). */
  shifts?: boolean;

  /* Refresh on order pickup / delivery / cancel (default true). */
  orders?: boolean;

  /* Called immediately for each shift event, before the debounced refresh. */
  onShiftUpdate?: (update: DriverShiftUpdate) => void;

  /* Called immediately for each order event, before the debounced refresh. */
  onOrderUpdate?: (update: DriverOrderUpdate) => void;

  debounceMs?: number;
}

/*
 * SUPERVISOR: keep a page in sync in real time.
 *
 * Listens on the shared socket for driver shift / order
 * events and calls `refresh` (debounced, so bursts such as
 * the midnight auto-close trigger one reload). Also resyncs
 * after reconnecting, since events may have been missed.
 */
export function useSupervisorLiveRefresh(
  refresh: () => unknown,
  {
    shifts = true,
    orders = true,
    onShiftUpdate,
    onOrderUpdate,
    debounceMs = 800,
  }: Options = {},
) {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  const onShiftRef = useRef(onShiftUpdate);
  onShiftRef.current = onShiftUpdate;

  const onOrderRef = useRef(onOrderUpdate);
  onOrderRef.current = onOrderUpdate;

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const schedule = (delay = debounceMs) => {
      if (timer) clearTimeout(timer);

      timer = setTimeout(() => {
        timer = null;
        if (active) void refreshRef.current();
      }, delay);
    };

    const removeShift = shifts
      ? onDriverShiftUpdate((update) => {
          if (!active) return;
          onShiftRef.current?.(update);
          schedule();
        })
      : () => undefined;

    const removeOrder = orders
      ? onDriverOrderUpdate((update) => {
          if (!active) return;
          onOrderRef.current?.(update);
          schedule();
        })
      : () => undefined;

    const removeConnect = onSocketConnect(() => {
      if (active) schedule(0);
    });

    void connectSocket().catch((err) => {
      console.warn("[LiveRefresh] Socket connection failed:", err);
    });

    return () => {
      active = false;
      if (timer) clearTimeout(timer);

      removeShift();
      removeOrder();
      removeConnect();

      // Shared socket: do not disconnect here.
    };
  }, [shifts, orders, debounceMs]);
}
