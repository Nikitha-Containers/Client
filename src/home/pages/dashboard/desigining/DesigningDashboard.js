import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDesign } from "../../../../API/Design_API";
import DepartmentDashboard from "../DepartmentDashboard";
import { SalesOrder } from "../../../../API/Salesorder";

const DesigningDashboard = () => {
  const navigate = useNavigate();

  const {
    salesOrders,
    loading: soLoading,
    error: soError,
    refetch: refreshOrders,
  } = SalesOrder();

  const { designs, loading, error, refetch } = useDesign();

  const [getStatus, setStatus] = useState("all");

  const designMap = useMemo(() => {
    const map = {};
    designs?.forEach((d) => {
      map[d?.unique_id] = d;
    });
    return map;
  }, [designs]);

  // Filter Design For Dashboard
  const filterStatus = useMemo(() => {
    if (getStatus === "all") return salesOrders || [];

    return (salesOrders || []).filter((so) => {
      const design = designMap[so?.unique_id];

      if (getStatus === "pending") return design?.design_status === 1;

      if (getStatus === "completed") return design?.design_status === 2;

      return false;
    });
  }, [getStatus, salesOrders, designMap]);

  // Count for Cards
  const completedCount = useMemo(() => {
    return (salesOrders || []).filter(
      (so) => designMap[so?.unique_id]?.design_status === 2,
    ).length;
  }, [salesOrders, designMap]);

  const pendingCount = useMemo(() => {
    return (salesOrders || []).filter(
      (so) => designMap[so?.unique_id]?.design_status === 1,
    ).length;
  }, [salesOrders, designMap]);

  const allCount = salesOrders?.length || 0;

  // Chip For Status
  const getStatusText = (row) => {
    const status = designMap[row?.unique_id]?.design_status;

    if (status === 1) return "PENDING";
    if (status === 2) return "COMPLETED";

    return "NEW";
  };

  const getPendingReason = (row) => {
    const design = designMap[row?.unique_id];
    return design?.design_pending_details?.pending_reason || "";
  };

  const openOrder = (row) => {
    const relatedDesign = designMap[row?.original?.unique_id] || null;

    navigate(`/edit_design`, {
      state: {
        salesOrder: row?.original,
        design: relatedDesign || null,
      },
    });
  };

  return (
    <DepartmentDashboard
      title="Designing"
      data={filterStatus}
      counts={{
        all: allCount,
        pending: pendingCount,
        completed: completedCount,
      }}
      selected={getStatus}
      onSelect={setStatus}
      onOpen={openOrder}
      getStatusText={getStatusText}
      getPendingReason={getPendingReason}
      loading={loading || soLoading}
      error={error || soError}
      reload={() => {
        refetch();
        refreshOrders();
      }}
    />
  );
};

export default DesigningDashboard;
