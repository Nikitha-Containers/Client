import { useState, useEffect, useCallback, useRef } from "react";
import { toast } from "react-toastify";
import socket from "../server/socket";
import server from "../server/server";

const empty = { total: 0, active: 0, cancelled: 0, totalQty: 0 };

export default function useOrderPage(
  endpoint = "/sap/orders",
  initial = {},
) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState({
    page: 1,
    size: 25,
    status: "all",
    q: "",
    ...initial,
  });
  const [result, setResult] = useState({ data: [], stats: empty, count: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isSyncing, setSyncing] = useState(false);
  const [version, setVersion] = useState(0);
  const running = useRef(false);
  const timer = useRef();
  const refetch = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setVersion((n) => n + 1), 120);
  }, []);
  useEffect(() => {
    const t = setTimeout(
      () =>
        setQuery((prev) =>
          prev.q === search.trim()
            ? prev
            : { ...prev, q: search.trim(), page: 1 },
        ),
      300,
    );
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    server
      .get(endpoint, { params: query, signal })
      .then(({ data }) => {
        if (signal.aborted) return;
        if (!Array.isArray(data?.data) || !Number.isInteger(data.page))
          throw Error("Invalid order response");
        if (data.page !== query.page) {
          setQuery((prev) => ({ ...prev, page: data.page }));
          return;
        }
        setResult(data);
        setError("");
      })
      .catch((e) => {
        if (!signal.aborted)
          setError(e.response?.data?.message || "Could not load orders");
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [query, version, endpoint]);
  useEffect(() => {
    const update = () => {
      if (!running.current) refetch();
    };
    socket.on("so:updated", update);
    socket.on("connect", update);
    socket.on("design:updated", update);
    socket.on("sap:review", update);
    return () => {
      socket.off("design:updated", update);
      socket.off("sap:review", update);
      socket.off("so:updated", update);
      socket.off("connect", update);
      clearTimeout(timer.current);
    };
  }, [refetch]);
  const sync = async (range = {}) => {
    if (running.current) return;
    running.current = true;
    setSyncing(true);
    try {
      const { data } = await server.post("/sap/sapSync", range);
      toast.success(
        `SAP received ${data.received} | Inserted ${data.inserted} | Updated ${data.updated} | Unchanged ${data.unchanged}`,
      );
    } catch (e) {
      const message = e.response?.data?.message || "SAP sync failed";
      if (e.response?.status === 409) toast.info(message);
      else toast.error(message);
    } finally {
      running.current = false;
      setSyncing(false);
      refetch();
    }
  };
  return {
    query,
    update: (changes) => setQuery((p) => ({ ...p, ...changes, page: 1 })),
    snapshot: result,
    view: query.view || "customers",
    stage: query.stage || "",
    selectView: (view) =>
      setQuery((p) => ({
        ...p,
        view,
        flat: view === "customers" ? "0" : "1",
        status: "all",
        stage: "",
        page: 1,
      })),
    setStage: (stage) => setQuery((p) => ({ ...p, stage, page: 1 })),
    filtered: result.data,
    stats: result.stats,
    lastSync: result.lastSync,
    matched: result.count,
    search,
    setSearch,
    filterStatus: query.status,
    setFilterStatus: (status) => setQuery((p) => ({ ...p, status, page: 1 })),
    page: query.page,
    size: query.size,
    setPage: (page) => setQuery((p) => ({ ...p, page })),
    setSize: (size) => setQuery((p) => ({ ...p, size, page: 1 })),
    isSyncing,
    sync,
    refetch,
    loading,
    error,
  };
}
