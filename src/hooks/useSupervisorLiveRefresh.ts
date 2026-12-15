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
  shifts?: boolean;
  orders?: boolean;
  onShiftUpdate?: (update: DriverShiftUpdate) => void;
  onOrderUpdate?: (update: DriverOrderUpdate) => void;
  debounceMs?: number;
}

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
    };
  }, [shifts, orders, debounceMs]);
}
