import { useEffect, useState, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { setSO, setSOError, setSOLoading, patchSO } from "../slices/SO_Slice";
import server from "../server/server";
import socket from "../server/socket";
import { toast } from "react-toastify";

// Designing needs the complete active set for its existing design-status joins.
// Apply bounded deltas after the initial load. Reconnects reconcile the full set.
function useActiveOrders() {
  const dispatch = useDispatch();
  const { getSO, error, loading } = useSelector((state) => state.SO_Info);
  const [lastSync, setLastSync] = useState(null);
  const [version, setVersion] = useState(0);
  const refetch = useCallback(() => setVersion((n) => n + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer,
      full = true,
      fetching = false,
      ids = new Set(),
      ready = false;
    async function refresh() {
      if (fetching || signal.aborted) return;
      fetching = true;
      const all = full || !ready || ids.size > 200;
      const batch = Array.from(ids);
      full = false;
      ids.clear();
      try {
        if (all) dispatch(setSOLoading());
        const { data } = all
          ? await server.get("/salesorder", { signal })
          : await server.post(
              "/salesorder/changes",
              { ids: batch },
              { signal },
            );
        if (signal.aborted) return;
        if (all) dispatch(setSO(data.data));
        else dispatch(patchSO({ ids: batch, rows: data.data }));
        setLastSync(data.lastSync);
        ready = true;
      } catch (e) {
        if (!signal.aborted) {
          if (!all) full = true;
          else {
            ready = false;
            toast.error("Failed to fetch Sales Orders");
            dispatch(setSOError(e.message));
          }
        }
      } finally {
        fetching = false;
        if (!signal.aborted && (full || ids.size)) schedule();
      }
    }
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(refresh, 150);
    }
    function update(event) {
      if (!event?.ids?.length) full = true;
      else event.ids.forEach((id) => ids.add(id));
      schedule();
    }
    function subscribe() {
      socket.emit("so:subscribe");
    }
    function reconnect() {
      subscribe();
      if (ready || !fetching) update();
    }
    if (socket.connected) subscribe();
    socket.on("so:updated", update);
    socket.on("connect", reconnect);
    refresh();
    return () => {
      if (socket.connected) socket.emit("so:unsubscribe");
      controller.abort();
      clearTimeout(timer);
      socket.off("so:updated", update);
      socket.off("connect", reconnect);
    };
  }, [dispatch, version]);
  return { salesOrders: getSO || [], loading, error, refetch, lastSync };
}
export const SalesOrder = useActiveOrders;
