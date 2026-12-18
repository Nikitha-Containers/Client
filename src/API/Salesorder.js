import { useEffect, useState, useCallback, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { setSO, setSOError, setSOLoading } from "../slices/SO_Slice";
import server from "../server/server";
import socket from "../server/socket"; // NEW
import { toast } from "react-toastify";

function useSalesOrders(endpoint) {
  const syncing = useRef(false);
  const dispatch = useDispatch();
  const { getSO, error, loading } = useSelector((state) => state.SO_Info);

  const [lastSync, setLastSync] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const fetchSO = useCallback(async () => {
    try {
      dispatch(setSOLoading());

      const response = await server.get(endpoint);

      const data = response?.data?.data;
      dispatch(setSO(data));
      setLastSync(response?.data?.lastSync);
    } catch (error) {
      toast.error("Failed to fetch Sales Orders");
      dispatch(setSOError(error.message));
    }
  }, [dispatch, endpoint]);

  const sapSync = async (range = {}) => {
    if (syncing.current) return;
    syncing.current = true;
    try {
      setIsSyncing(true);
      const response = await server.post("/sap/sapSync", range);

      if (response.data.success) {
        toast.success(
          `SAP received ${response.data.received} | Inserted ${response.data.inserted} | Updated ${response.data.updated} | Unchanged ${response.data.unchanged}`,
        );
      }

      await fetchSO();
    } catch (error) {
      const message = error.response?.data?.message || "SAP sync failed";
      if (error.response?.status === 409) toast.info(message);
      else toast.error(message);
      setIsSyncing(false);
    } finally {
      syncing.current = false;
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    fetchSO();

    const handleSOUpdate = () => {
      if (!syncing.current) fetchSO();
    };

    socket.on("so:updated", handleSOUpdate);

    return () => {
      socket.off("so:updated", handleSOUpdate);
    };
  }, [fetchSO]);

  return {
    salesOrders: getSO || [],
    loading,
    error,
    refetch: fetchSO,
    sync: sapSync,
    lastSync,
    isSyncing,
  };
}

export const SalesOrder = () => useSalesOrders("/salesorder");

export const SalesOrderAll = () => useSalesOrders("/salesorder/all");
