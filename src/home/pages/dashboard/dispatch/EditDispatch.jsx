import useWorkflow from "../useWorkflow";
import ProtectedImage from "../../../components/ProtectedImage";
import { ProductionPage, FinishRow, Fact } from "../Production";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import {
  MenuItem,
  Grid,
  Typography,
  TextField,
  Select,
  Modal,
  Button,
  Dialog,
  DialogTitle,
  IconButton,
  DialogContent,
  DialogActions,
} from "@mui/material";

import CloseIcon from "@mui/icons-material/Close";

import { toast } from "react-toastify";
import "../../../pages/pagestyle.scss";
import server from "../../../../server/server";

// Constants
const PENDING_REASONS = [
  "Material Not Available",
  "Machine Breakdown - Mechanical",
  "Machine Breakdown - Electrical",
  "No Man Power",
  "Flim Plate Damage",
];

const COMPONENT_NAMES = [
  "Lid",
  "Body",
  "Bottom",
  "Lid & Body",
  "Lid & Body & Bottom",
  "Body & Bottom",
];

// Helper Functions

// Cell Component
const ComponentRow = ({ component, name, onViewFile, totalQty, design }) => {
  const designSheets = component.sheets || "";
  const calculatedSheets =
    component.ups && totalQty
      ? Math.ceil(Number(totalQty) / Number(component.ups))
      : "";

  // Printed & Rejected Sheets from fabrication (final process)
  const fabComp = design?.fabrication_work_details?.components?.[name] || {};

  return (
    <FinishRow
      name={name}
      component={component}
      onViewFile={onViewFile}
      sheets={designSheets}
      calculated={calculatedSheets}
    >
      <Fact label="Printed sheets">{fabComp.printed_sheets ?? "–"}</Fact>
      <Fact label="Rejected sheets">{fabComp.rejected_sheets ?? "–"}</Fact>
    </FinishRow>
  );
};

// Main Component
function EditDispatch() {
  const navigate = useNavigate();
  const location = useLocation();
  const { design } = location?.state || {};
  const flow = useWorkflow(design, "dispatch");

  const [units, setUnits] = useState(
    design?.dispatch_work_details?.units ?? "",
  );
  const draftKey = `dispatch_draft_${design?.unique_id}_v${flow.version}`;

  // State
  const [open, setOpen] = useState(false);
  const [currentImage, setCurrentImage] = useState("");
  const [components, setComponents] = useState({});
  const [outputMap, setOutputMap] = useState({});
  const [openPending, setOpenPending] = useState(false);
  const [pendingData, setPendingData] = useState({
    reason: "",
    otherReason: "",
  });

  // Validation Error State

  // Static derived data
  const formData = {
    customer_name: design?.customer_name || "",
    saleorder_no: design?.saleorder_no || "",
    posting_date: design?.posting_date
      ? new Date(design.posting_date).toISOString().split("T")[0]
      : "",
    item_quantity: design?.item_quantity || "",
    sales_employee: design?.sales_employee || "",
    telephone: design?.telephone || "",
    art_work: design?.art_work || "NA",
  };

  // Initial component structure
  const initialComponentsState = useMemo(() => {
    const obj = {};
    COMPONENT_NAMES.forEach((name) => {
      obj[name] = {
        length: "",
        breadth: "",
        thickness: "",
        ups: "",
        sheets: "",
        file: null,
      };
    });
    return obj;
  }, []);

  // Effects

  // Redirect if no design
  useEffect(() => {
    if (!design) {
      toast.error("No design selected. Redirecting to dashboard.");
      navigate("/dispatch_dashboard", { replace: true });
    }
  }, [design, navigate]);

  // Load components
  useEffect(() => {
    if (!design?.components) return;
    const updatedComponents = { ...initialComponentsState };
    Object.entries(design.components).forEach(([name, comp]) => {
      if (updatedComponents[name] !== undefined) {
        updatedComponents[name] = { ...comp };
      }
    });
    setComponents(updatedComponents);
  }, [design, initialComponentsState]);

  // Load output map from existing dispatch work details
  useEffect(() => {
    if (!design?.components) return;
    const cwd = design?.dispatch_work_details?.components || {};
    const map = {};
    Object.keys(design.components).forEach((name) => {
      map[name] = {
        printed: cwd[name]?.printed_sheets || "",
        rejected: cwd[name]?.rejected_sheets || "",
      };
    });
    setOutputMap(map);
  }, [design]);

  // Load pending reason
  useEffect(() => {
    const reason = design?.dispatch_pending_details?.pending_reason;
    if (!reason) return;
    setPendingData({
      reason: PENDING_REASONS.includes(reason) ? reason : "Others",
      otherReason: PENDING_REASONS.includes(reason) ? "" : reason,
    });
  }, [design]);

  // Restore session draft
  useEffect(() => {
    if (!design?.unique_id) return;
    const savedDraft = sessionStorage.getItem(draftKey);
    if (savedDraft) {
      try {
        const parsed = JSON.parse(savedDraft);
        if (parsed.units != null) setUnits(parsed.units);
        setOutputMap(parsed?.outputMap || {});
      } catch (error) {
        console.error("Session restore failed", error);
      }
    }
  }, [design]);

  // Save session draft
  useEffect(() => {
    if (!design?.unique_id) return;
    const saveData = { units, outputMap };
    sessionStorage.setItem(draftKey, JSON.stringify(saveData));
  }, [units, outputMap, design]);

  // Cleanup blob URL
  useEffect(() => {
    return () => {
      if (currentImage?.startsWith("blob:")) URL.revokeObjectURL(currentImage);
    };
  }, [currentImage]);

  // Handler Functions
  const handleViewFile = (componentName) => {
    const comp = components[componentName];
    if (!comp?.file) return;
    const { file } = comp;
    const imageUrl =
      file instanceof File
        ? URL.createObjectURL(file)
        : file.startsWith("http")
          ? file
          : `${server?.defaults?.imageURL}/uploads/${file}`;
    setCurrentImage(imageUrl);
    setOpen(true);
  };

  const handleArtworkView = () => {
    if (!design?.file_name || !design?.file_ext) return;
    const imageUrl = `${server?.defaults?.imageURL}/artworkImages/${encodeURIComponent(
      design.file_name,
    )}.${design.file_ext}`;
    setCurrentImage(imageUrl);
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
    if (currentImage?.startsWith("blob:")) URL.revokeObjectURL(currentImage);
    setCurrentImage("");
  };

  const handleSubmit = async (type) => {
    if (
      units !== "" &&
      (!/^\d+$/.test(String(units)) || !Number.isSafeInteger(Number(units)))
    )
      return toast.error("Enter whole units or leave blank.");
    try {
      const fabComponents = design?.fabrication_work_details?.components || {};
      const cwdComponents = {};
      Object.keys(design?.components || {}).forEach((compName) => {
        cwdComponents[compName] = {
          printed_sheets: fabComponents[compName]?.printed_sheets || "",
          rejected_sheets: fabComponents[compName]?.rejected_sheets || "",
        };
      });

      const payload = {
        unique_id: design.unique_id,
        saleorder_no: design.saleorder_no,
        item_line_no: design.item_line_no,
        dispatch_status: type === "PENDING" ? 1 : 2,
        dispatch_pending_details: JSON.stringify(
          type === "PENDING"
            ? {
                pending_reason:
                  pendingData.reason === "Others"
                    ? pendingData.otherReason
                    : pendingData.reason,
              }
            : design?.dispatch_pending_details || {},
        ),
        dispatch_work_details: JSON.stringify({
          units: units === "" ? null : Number(units),
          components: cwdComponents,
        }),
      };

      if (!(await flow.save(payload))) return;
      sessionStorage.removeItem(draftKey);
      toast[type === "PENDING" ? "info" : "success"](
        type === "PENDING" ? "Moved to Pending" : "Dispatch Saved Successfully",
      );
      navigate("/dispatch_dashboard");
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Failed to Save Dispatch");
    }
  };

  const handleCancel = () => {
    sessionStorage.removeItem(draftKey);
    navigate("/dispatch_dashboard");
  };

  if (!design) return null;

  return (
    <Box>
      <Box>
        <ProductionPage
          flow={flow}
          title="Dispatch"
          dashboard="/dispatch_dashboard"
          order={formData}
          artwork={design?.art_work}
          onView={handleArtworkView}
          onCancel={handleCancel}
          onPending={() => setOpenPending(true)}
          onSubmit={() => handleSubmit("FINAL")}
        >
          <section className="pr-panel">
            <label style={{ display: "block", padding: 16 }}>
              Dispatched units · cumulative
              <input
                style={{ marginLeft: 12, padding: 9, maxWidth: "95%" }}
                inputMode="numeric"
                value={units}
                onChange={(e) => setUnits(e.target.value)}
                placeholder="Leave blank if unknown"
              />
            </label>
          </section>
          <section className="pr-panel">
            <div className="pr-title">
              <h2>Fabrication output</h2>
            </div>
            <div className="pr-list">
              {Object.entries(components)
                .filter(([key]) =>
                  Object.keys(design?.components || {}).includes(key),
                )
                .map(([key, component]) => (
                  <ComponentRow
                    key={key}
                    component={component}
                    name={key}
                    onViewFile={handleViewFile}
                    totalQty={design?.item_quantity}
                    design={design}
                  />
                ))}
            </div>
          </section>
        </ProductionPage>

        {/* File Preview Modal */}
        <Modal open={open} onClose={handleClose}>
          <Box
            sx={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              outline: 0,
              maxWidth: "90vw",
              maxHeight: "90vh",
              overflow: "auto",
              width: "min(900px, 90vw)",
            }}
          >
            <ProtectedImage
              src={currentImage}
              alt="preview"
              style={{
                width: "100%",
                height: "auto",
                borderRadius: "8px",
                boxShadow: "0 4px 20px rgba(0,0,0,0.5)",
              }}
            />
          </Box>
        </Modal>

        {/* Pending Dialog */}
        <Dialog
          className="pr-dialog"
          open={openPending}
          onClose={() => setOpenPending(false)}
          maxWidth="sm"
          fullWidth
          PaperProps={{ sx: { borderRadius: "10px" } }}
        >
          <DialogTitle
            sx={{ display: "flex", justifyContent: "space-between" }}
          >
            <Typography variant="h6" fontWeight="bold" color="text.primary">
              Pending
            </Typography>
            <IconButton
              aria-label="Close"
              onClick={() => setOpenPending(false)}
              sx={{ color: "#3b3b3b" }}
            >
              <CloseIcon />
            </IconButton>
          </DialogTitle>

          <DialogContent dividers>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 5 }}>
                <Typography>Reason for Pending</Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 7 }}>
                <Select
                  inputProps={{ "aria-label": "Pending reason" }}
                  fullWidth
                  size="small"
                  value={pendingData?.reason ?? ""}
                  displayEmpty
                  onChange={(e) =>
                    setPendingData({ ...pendingData, reason: e.target.value })
                  }
                >
                  <MenuItem value="" disabled>
                    Select
                  </MenuItem>
                  {PENDING_REASONS.map((reason) => (
                    <MenuItem key={reason} value={reason}>
                      {reason}
                    </MenuItem>
                  ))}
                  <MenuItem value="Others">Others</MenuItem>
                </Select>
              </Grid>

              {pendingData.reason === "Others" && (
                <>
                  <Grid size={{ xs: 12, sm: 5 }}>
                    <Typography>Enter Reason</Typography>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 7 }}>
                    <TextField
                      autoFocus
                      fullWidth
                      size="small"
                      multiline
                      rows={3}
                      placeholder="Enter Pending Reason"
                      value={pendingData?.otherReason}
                      onChange={(e) =>
                        setPendingData({
                          ...pendingData,
                          otherReason: e.target.value,
                        })
                      }
                    />
                  </Grid>
                </>
              )}
            </Grid>
          </DialogContent>

          <DialogActions sx={{ justifyContent: "flex-end", p: 2, gap: 2 }}>
            <Button
              variant="outlined"
              color="inherit"
              onClick={() => setOpenPending(false)}
              sx={{ minWidth: 100 }}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              color="primary"
              onClick={() => {
                if (!pendingData?.reason) {
                  toast.error("Please Select Pending Reason");
                  return;
                }
                if (
                  pendingData.reason === "Others" &&
                  !pendingData.otherReason.trim()
                ) {
                  toast.error("Please Enter Pending Reason");
                  return;
                }
                setOpenPending(false);
                handleSubmit("PENDING");
              }}
            >
              Save
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Box>
  );
}

export default EditDispatch;
