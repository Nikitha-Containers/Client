import { useEffect, useState } from "react";
import server from "../server/server";
import socket from "../server/socket";

export function usePlanningData(path) {
  const [state, setState] = useState({ loading: true });
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let timer;
    function update() {
      clearTimeout(timer);
      timer = setTimeout(() => setRefresh((i) => i + 1), 300);
    }
    socket.on("design:updated", update);
    socket.on("connect", update);
    return () => {
      clearTimeout(timer);
      socket.off("design:updated", update);
      socket.off("connect", update);
    };
  }, []);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setState((prev) => ({ ...prev, loading: true, error: false }));
    server
      .get(path, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted)
          setState({ data, path, loading: false });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setState({ path, error: true, loading: false });
      });
    return () => controller.abort();
  }, [path, refresh]);
  return {
    ...state,
    data: state.path === path ? state.data : undefined,
    retry: () => setRefresh((i) => i + 1),
    // Load now, and wait for it.
    reload: async () => {
      try {
        const { data } = await server.get(path);
        setState({ data, path, loading: false });
      } catch {
        setRefresh((i) => i + 1);
      }
    },
  };
}
