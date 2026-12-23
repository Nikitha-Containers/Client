import useWorkflow from "../useWorkflow";
import ProtectedImage from "../../../components/ProtectedImage";
import {
  ProductionPage,
  FinishRow,
  OutputFields,
  Completion,
} from "../Production";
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
const ComponentRow = ({
  component,
  name,
  onViewFile,
  totalQty,
  statusMap,
  setStatusMap,
  outputMap,
  setOutputMap,
  outputErrors,
  setOutputErrors,
  design,
}) => {
  const handleStatusChange = (newValue) => {
    if (newValue !== null) {
      setStatusMap((prev) => ({ ...prev, [name]: newValue }));
    }
  };

  // No of Sheets = varnish printed sheets (after varnish)
  const varnishPrintedSheets =
    design?.varnish_work_details?.components?.[name]?.printed_sheets || "";

  const originalSheets =
    component.ups && totalQty
      ? Math.ceil(Number(totalQty) / Number(component.ups))
      : "";

  const status = statusMap[name] || "No";

  return (
    <FinishRow
      name={name}
      component={component}
      onViewFile={onViewFile}
      sheets={varnishPrintedSheets}
      calculated={originalSheets}
    >
      <OutputFields
        {...{ name, outputMap, outputErrors, setOutputMap, setOutputErrors }}
      />
      <Completion value={status} onChange={handleStatusChange} />
    </FinishRow>
  );
};

// Main Component
function EditFabrication() {
  const navigate = useNavigate();
  const location = useLocation();
  const { design } = location?.state || {};
  const flow = useWorkflow(design, "fabrication");

  const [units, setUnits] = useState(
    design?.fabrication_work_details?.units ?? "",
  );
  const draftKey = `fabrication_draft_${design?.unique_id}_v${flow.version}`;

  // State
  const [open, setOpen] = useState(false);
  const [currentImage, setCurrentImage] = useState("");
  const [components, setComponents] = useState({});
  const [statusMap, setStatusMap] = useState({});
  const [outputMap, setOutputMap] = useState({});
  const [openPending, setOpenPending] = useState(false);
  const [pendingData, setPendingData] = useState({
    reason: "",
    otherReason: "",
  });

  // Validation Error State
  const [outputErrors, setOutputErrors] = useState({});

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
      navigate("/fabrication_dashboard", { replace: true });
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

  // Load output map from existing fabrication work details
  useEffect(() => {
    if (!design?.components) return;
    const cwd = design?.fabrication_work_details?.components || {};
    const map = {};
    Object.keys(design.components).forEach((name) => {
      map[name] = {
        printed: cwd[name]?.printed_sheets || "",
        rejected: cwd[name]?.rejected_sheets || "",
      };
    });
    setOutputMap(map);
  }, [design]);

  // Load status map
  useEffect(() => {
    if (!design?.components) return;
    const cwd = design?.fabrication_work_details?.components || {};
    const map = {};
    Object.keys(design.components).forEach((name) => {
      map[name] = cwd[name]?.status === 1 ? "Yes" : "No";
    });
    setStatusMap(map);
  }, [design]);

  // Load pending reason
  useEffect(() => {
    const reason = design?.fabrication_pending_details?.pending_reason;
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
        setStatusMap(parsed?.statusMap || {});
      } catch (error) {
        console.error("Session restore failed", error);
      }
    }
  }, [design]);

  // Save session draft
  useEffect(() => {
    if (!design?.unique_id) return;
    const saveData = { units, outputMap, statusMap };
    sessionStorage.setItem(draftKey, JSON.stringify(saveData));
  }, [units, outputMap, statusMap, design]);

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

  // Validation
  const validateComponentOutput = () => {
    let hasError = false;
    const newOutputErrors = {};

    Object.keys(design?.components || {}).forEach((name) => {
      const printed = outputMap[name]?.printed;
      const rejected = outputMap[name]?.rejected;

      if (printed === "" || printed === undefined || printed === null) {
        newOutputErrors[`${name}_printed`] = true;
        hasError = true;
      }
      if (rejected === "" || rejected === undefined || rejected === null) {
        newOutputErrors[`${name}_rejected`] = true;
        hasError = true;
      }
    });

    setOutputErrors(newOutputErrors);
    return !hasError;
  };

  const validateFabrication = (type) => {
    if (type === "PENDING") return true;
    for (const compName of Object.keys(design?.components || {})) {
      if (statusMap[compName] !== "Yes") return false;
    }
    return true;
  };

  const handleSubmit = async (type) => {
    if (
      units !== "" &&
      (!/^\d+$/.test(String(units)) || !Number.isSafeInteger(Number(units)))
    )
      return toast.error("Enter whole units or leave blank.");
    try {
      const outputValid = validateComponentOutput();

      if (!outputValid) {
        toast.warning("Please fill all required fields");
        return;
      }

      if (!validateFabrication(type)) {
        toast.warning("Complete all Fabrication processes before submitting");
        return;
      }

      // Build fabrication_work_details.components
      const cwdComponents = {};
      Object.keys(design?.components || {}).forEach((compName) => {
        cwdComponents[compName] = {
          printed_sheets: outputMap[compName]?.printed || "",
          rejected_sheets: outputMap[compName]?.rejected || "",
          status: statusMap[compName] === "Yes" ? 1 : 0,
        };
      });

      const payload = {
        unique_id: design.unique_id,
        saleorder_no: design.saleorder_no,
        item_line_no: design.item_line_no,
        fabrication_status: type === "PENDING" ? 1 : 2,
        fabrication_pending_details: JSON.stringify(
          type === "PENDING"
            ? {
                pending_reason:
                  pendingData.reason === "Others"
                    ? pendingData.otherReason
                    : pendingData.reason,
              }
            : design?.fabrication_pending_details || {},
        ),
        fabrication_work_details: JSON.stringify({
          units: units === "" ? null : Number(units),
          components: cwdComponents,
        }),
      };

      if (!(await flow.save(payload))) return;
      sessionStorage.removeItem(draftKey);
      toast[type === "PENDING" ? "info" : "success"](
        type === "PENDING"
          ? "Moved to Pending"
          : "Fabrication Saved Successfully",
      );
      navigate("/fabrication_dashboard");
    } catch (error) {
      console.error(error);
      toast.error(
        error.response?.data?.message || "Failed to Save Fabrication",
      );
    }
  };

  const handleCancel = () => {
    sessionStorage.removeItem(draftKey);
    navigate("/fabrication_dashboard");
  };

  if (!design) return null;

  return (
    <Box>
      <Box>
        <ProductionPage
          flow={flow}
          title="Fabrication"
          dashboard="/fabrication_dashboard"
          order={formData}
          artwork={design?.art_work}
          onView={handleArtworkView}
          onCancel={handleCancel}
          onPending={() => setOpenPending(true)}
          onSubmit={() => handleSubmit("FINAL")}
        >
          <section className="pr-panel">
            <label style={{ display: "block", padding: 16 }}>
              Finished units · cumulative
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
              <h2>Component output</h2>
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
                    statusMap={statusMap}
                    setStatusMap={setStatusMap}
                    outputMap={outputMap}
                    setOutputMap={setOutputMap}
                    outputErrors={outputErrors}
                    setOutputErrors={setOutputErrors}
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

export default EditFabrication;
