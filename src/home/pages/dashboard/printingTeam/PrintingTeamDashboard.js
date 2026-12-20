import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDesign } from "../../../../API/Design_API";
import DepartmentDashboard from "../DepartmentDashboard";

const PrintingTeamDashboard = () => {
  const navigate = useNavigate();

  const { designs, loading, error, refetch } = useDesign();

  const [getStatus, setStatus] = useState("all");


  const getStatusText = (row) => {
    if (row.printingteam_status === 2) return "COMPLETED";
    if (row.printingteam_status === 1) return "PENDING";
    if (row.coating_status === 2) return "NEW";

    return "NEW";
  };

  // Filter Printing Team For Dashboard
  const filterDesigns = useMemo(() => {
    if (getStatus === "all") {
      return (designs || []).filter((d) => d.coating_status === 2);
    }

    if (getStatus === "pending") {
      return (designs || []).filter(
        (d) => d.coating_status === 2 && d.printingteam_status === 1,
      );
    }

    if (getStatus === "completed") {
      return (designs || []).filter(
        (d) => d.coating_status === 2 && d.printingteam_status === 2,
      );
    }
    return [];
  }, [getStatus, designs]);

  // Count for Cards
  const allCount = useMemo(() => {
    return (designs || []).filter((d) => d.coating_status === 2).length;
  }, [designs]);

  const pendingCount = useMemo(() => {
    return (designs || []).filter(
      (d) => d.coating_status === 2 && d.printingteam_status === 1,
    ).length;
  }, [designs]);

  const completedCount = useMemo(() => {
    return (designs || []).filter(
      (d) => d.coating_status === 2 && d.printingteam_status === 2,
    ).length;
  }, [designs]);

  const getPendingReason = (row) => {
    return row?.printingteam_pending_details?.pending_reason || "";
  };

  const openOrder = (row) => {
    navigate(`/edit_printingteam`, {
      state: { design: row.original },
    });
  };

  return (
    <DepartmentDashboard
      title="Printing"
      data={filterDesigns}
      counts={{ all: allCount, pending: pendingCount, completed: completedCount }}
      selected={getStatus} onSelect={setStatus} onOpen={openOrder}
      getStatusText={getStatusText} getPendingReason={getPendingReason}
      loading={loading} error={error} reload={refetch}
    />
  );
};

export default PrintingTeamDashboard;
