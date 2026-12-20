import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDesign } from "../../../../API/Design_API";
import DepartmentDashboard from "../DepartmentDashboard";

const Dispatch = () => {
  const navigate = useNavigate();

  const { designs, loading, error, refetch } = useDesign();

  const [getStatus, setStatus] = useState("all");


  const getStatusText = (row) => {
    if (row.dispatch_status === 2) return "COMPLETED";
    if (row.dispatch_status === 1) return "PENDING";
    if (row.fabrication_status === 2) return "NEW";

    return "NEW";
  };

  // Filter Dispatch Team For Dashboard
  const filterDesigns = useMemo(() => {
    if (getStatus === "all") {
      return (designs || []).filter((d) => d.fabrication_status === 2);
    }

    if (getStatus === "pending") {
      return (designs || []).filter(
        (d) => d.fabrication_status === 2 && d.dispatch_status === 1,
      );
    }

    if (getStatus === "completed") {
      return (designs || []).filter(
        (d) => d.fabrication_status === 2 && d.dispatch_status === 2,
      );
    }
    return [];
  }, [getStatus, designs]);

  // Count for Cards
  const allCount = useMemo(() => {
    return (designs || []).filter((d) => d.fabrication_status === 2).length;
  }, [designs]);

  const pendingCount = useMemo(() => {
    return (designs || []).filter(
      (d) => d.fabrication_status === 2 && d.dispatch_status === 1,
    ).length;
  }, [designs]);

  const completedCount = useMemo(() => {
    return (designs || []).filter(
      (d) => d.fabrication_status === 2 && d.dispatch_status === 2,
    ).length;
  }, [designs]);

  const getPendingReason = (row) => {
    return row?.dispatch_pending_details?.pending_reason || "";
  };

  const openOrder = (row) => {
    navigate(`/edit_dispatch`, {
      state: { design: row.original },
    });
  };

  return (
    <DepartmentDashboard
      title="Dispatch"
      data={filterDesigns}
      counts={{ all: allCount, pending: pendingCount, completed: completedCount }}
      selected={getStatus} onSelect={setStatus} onOpen={openOrder}
      getStatusText={getStatusText} getPendingReason={getPendingReason}
      loading={loading} error={error} reload={refetch}
    />
  );
};

export default Dispatch;
