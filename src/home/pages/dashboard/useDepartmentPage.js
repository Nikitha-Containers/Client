import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import server from "../../../server/server";
import socket from "../../../server/socket";

const empty = {
  rows: [],
  total: 0,
  counts: { all: 0, pending: 0, completed: 0 },
};
const resolve = (action, prev) =>
  typeof action === "function" ? action(prev) : action;

export default function useDepartmentPage(editor) {
  const navigate = useNavigate();
  const [page, setPage] = useState(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [opening, setOpening] = useState(false);
  const [selected, select] = useState("all");
  const [pagination, setPagination] = useState({ pageSize: 25, pageIndex: 0 });
  const [globalFilter, setGlobal] = useState("");
  const [columnFilters, setColumns] = useState([]);
  const [sorting, setSorting] = useState([]);
  const [refresh, bump] = useState(0);
  const manual = useRef(false);
  const openingRequest = useRef(null);
  const latest = useRef(0);
  const first = () =>
    setPagination((p) => (p.pageIndex ? { ...p, pageIndex: 0 } : p));
  const change = (set) => (action) => {
    set(action);
    first();
  };
  const reload = () => {
    manual.current = true;
    bump((x) => x + 1);
  };
  const filterKey = JSON.stringify({
    q: globalFilter || "",
    filters: columnFilters.map(({ id, value }) => ({
      id,
      value: String(value ?? ""),
    })),
  });
  const previous = useRef(filterKey);
  useEffect(() => {
    const request = ++latest.current;
    const controller = new AbortController();
    const delay = previous.current === filterKey ? 0 : 280;
    previous.current = filterKey;
    setLoading(true);
    const timer = setTimeout(async () => {
      const { q, filters } = JSON.parse(filterKey);
      const params = {
        page: pagination.pageIndex + 1,
        size: pagination.pageSize,
        q,
        status: selected,
        filters: JSON.stringify(filters),
        sort: sorting[0]?.id || "saleorder_no",
        direction: sorting[0] && !sorting[0].desc ? "asc" : "desc",
      };
      if (manual.current) {
        params.refresh = 1;
        manual.current = false;
      }
      try {
        const { data } = await server.get("/design/dashboard", {
          params,
          signal: controller.signal,
        });
        if (controller.signal.aborted || request !== latest.current) return;
        setError(false);
        setPage(data);
        if (data.page !== params.page)
          setPagination((p) => ({ ...p, pageIndex: data.page - 1 }));
      } catch {
        if (!controller.signal.aborted) {
          setPage(empty);
          setError(true);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [pagination, filterKey, selected, sorting, refresh]);
  useEffect(() => {
    let timer;
    function queue() {
      if (!timer)
        timer = setTimeout(() => {
          timer = null;
          bump((x) => x + 1);
        }, 300);
    }
    const names = ["design:updated", "connect"];
    if (editor === "/edit_design") names.push("so:updated");
    names.forEach((name) => socket.on(name, queue));
    return () => {
      names.forEach((name) => socket.off(name, queue));
      clearTimeout(timer);
      openingRequest.current?.abort();
    };
  }, [editor]);
  async function onOpen(row) {
    if (openingRequest.current || loading) return;
    const controller = new AbortController();
    openingRequest.current = controller;
    setOpening(true);
    const id = row.original.unique_id;
    try {
      const { data } = await server.get(
        "/design/detail/" + encodeURIComponent(id),
        { signal: controller.signal },
      );
      if (!controller.signal.aborted)
        navigate(editor, { state: { ...data, unique_id: id } });
    } catch (err) {
      if (!controller.signal.aborted) {
        toast.error(
          err.response?.data?.message || "Unable to open order. Try again.",
        );
        if (err.response?.status === 404) reload();
      }
    } finally {
      openingRequest.current = null;
      if (!controller.signal.aborted) setOpening(false);
    }
  }
  return {
    page,
    selected,
    onSelect: change(select),
    reload,
    error,
    loading: loading || opening,
    onOpen,
    state: { pagination, globalFilter, columnFilters, sorting },
    controls: {
      onPaginationChange: (action) =>
        setPagination((p) => {
          const next = resolve(action, p);
          return p.pageSize === next.pageSize
            ? next
            : { ...next, pageIndex: 0 };
        }),
      onGlobalFilterChange: change(setGlobal),
      onColumnFiltersChange: change(setColumns),
      onSortingChange: change(setSorting),
    },
  };
}
