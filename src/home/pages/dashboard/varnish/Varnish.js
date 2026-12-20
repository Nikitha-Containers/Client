import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDesign } from "../../../../API/Design_API";
import DepartmentDashboard from "../DepartmentDashboard";

const Varnish = () => {
  const navigate = useNavigate();

  const { designs, loading, error, refetch } = useDesign();

  const [getStatus, setStatus] = useState("all");


  const getStatusText = (row) => {
    if (row.varnish_status === 2) return "COMPLETED";
    if (row.varnish_status === 1) return "PENDING";
    if (row.printingteam_status === 2) return "NEW";

    return "NEW";
  };

  // Filter Varnish Team For Dashboard
  const filterDesigns = useMemo(() => {
    if (getStatus === "all") {
      return (designs || []).filter((d) => d.printingteam_status === 2);
    }

    if (getStatus === "pending") {
      return (designs || []).filter(
        (d) => d.printingteam_status === 2 && d.varnish_status === 1,
      );
    }

    if (getStatus === "completed") {
      return (designs || []).filter(
        (d) => d.printingteam_status === 2 && d.varnish_status === 2,
      );
    }
    return [];
  }, [getStatus, designs]);

  // Count for Cards
  const allCount = useMemo(() => {
    return (designs || []).filter((d) => d.printingteam_status === 2).length;
  }, [designs]);

  const pendingCount = useMemo(() => {
    return (designs || []).filter(
      (d) => d.printingteam_status === 2 && d.varnish_status === 1,
    ).length;
  }, [designs]);

  const completedCount = useMemo(() => {
    return (designs || []).filter(
      (d) => d.printingteam_status === 2 && d.varnish_status === 2,
    ).length;
  }, [designs]);

  const getPendingReason = (row) => {
    return row?.varnish_pending_details?.pending_reason || "";
  };

  const openOrder = (row) => {
    navigate(`/edit_varnish`, {
      state: { design: row.original },
    });
  };

  return (
    <DepartmentDashboard
      title="Varnish"
      data={filterDesigns}
      counts={{ all: allCount, pending: pendingCount, completed: completedCount }}
      selected={getStatus} onSelect={setStatus} onOpen={openOrder}
      getStatusText={getStatusText} getPendingReason={getPendingReason}
      loading={loading} error={error} reload={refetch}
    />
  );
};

export default Varnish;
