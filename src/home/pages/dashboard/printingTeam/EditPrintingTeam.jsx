import useWorkflow from "../useWorkflow";
import ProtectedImage from "../../../components/ProtectedImage";
import { ProductionPage, Crew, Process, OutputFields } from "../Production";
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
import { useEmployee } from "../../../../API/Employee_API";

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

const extractKeysWithSequence = (obj) => {
  if (!obj || typeof obj !== "object") return [];
  return Object.entries(obj).flatMap(([key, value]) => {
    if (key === "Other" && value?.name) {
      return Array.from(
        { length: value.count || 1 },
        (_, i) => `${value.name} - ${i + 1}`,
      );
    }
    if (typeof value === "number") {
      return Array.from({ length: value }, (_, i) => `${key} - ${i + 1}`);
    }
    return [];
  });
};

const getPrintingList = (comp) => {
  const normal = extractKeysWithSequence(comp?.printingColor?.normalColor).map(
    (label) => `Normal - ${label}`,
  );
  const special = extractKeysWithSequence(comp?.printingColor?.splColor).map(
    (label) => `Special - ${label}`,
  );
  return [...normal, ...special];
};

const getPlanningDetails = (design, compName, process, planKey) => {
  const bookings = design?.planning_work_details?.[planKey]?.bookings || [];
  const match = bookings.find(
    (b) =>
      b.component === compName &&
      process.includes(b.process.replace(" - 1", "")),
  );
  if (!match) return { machine: "", plan: "" };

  const formattedDate = new Date(match.shift_from_dt)
    .toLocaleDateString("en-GB")
    .replace(/\//g, "-");

  const shiftMap = {
    General: "G",
    "Shift 1": "S1",
    "Shift 2": "S2",
    "Shift 3": "S3",
  };

  return {
    machine: match.machine || "",
    plan: `${formattedDate} - ${shiftMap[match.shift] || match.shift}`,
  };
};

const getPlanningDatesWithShifts = (design) => {
  const bookings =
    design?.planning_work_details?.printing_machine_plan?.bookings || [];
  const map = {};
  bookings.forEach((b) => {
    const date = new Date(b.shift_from_dt)
      .toLocaleDateString("en-GB")
      .replace(/\//g, "-");
    if (!map[date]) map[date] = new Set();
    map[date].add(b.shift);
  });
  return Object.entries(map).map(([date, shifts]) => ({
    date,
    shifts: Array.from(shifts),
  }));
};

// Cell Component
const ComponentRow = ({
  component,
  name,
  onViewFile,
  totalQty,
  timers,
  statusMap,
  setTimers,
  setStatusMap,
  design,
}) => {
  const initTimer = () => ({
    status: "IDLE",
    startTime: null,
    endTime: null,
    currentTime: null,
    coRunning: false,
    coStart: null,
    coTotalMs: 0,
  });

  // Live clock tick
  useEffect(() => {
    const interval = setInterval(() => {
      setTimers((prev) => {
        const updated = {};
        Object.keys(prev).forEach((key) => {
          const t = prev[key];
          updated[key] =
            t.status === "RUNNING" ? { ...t, currentTime: Date.now() } : t;
        });
        return updated;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [setTimers]);

  // Handler Functions
  const handleStart = (index) => {
    const now = Date.now();
    setTimers((prev) => ({
      ...prev,
      [index]: {
        ...initTimer(),
        status: "RUNNING",
        startTime: now,
        currentTime: now,
      },
    }));
  };

  const handleStop = (index) => {
    const now = Date.now();
    setTimers((prev) => {
      const t = prev[index];
      if (!t) return prev;
      const extraCoMs = t.coRunning ? now - t.coStart : 0;
      return {
        ...prev,
        [index]: {
          ...t,
          status: "STOPPED",
          endTime: now,
          currentTime: t.startTime,
          coRunning: false,
          coStart: null,
          coTotalMs: t.coTotalMs + extraCoMs,
        },
      };
    });
  };

  const handleCoToggle = (index) => {
    setTimers((prev) => {
      const t = prev[index];
      if (!t) return prev;
      const now = Date.now();
      if (!t.coRunning) {
        return { ...prev, [index]: { ...t, coRunning: true, coStart: now } };
      }
      return {
        ...prev,
        [index]: {
          ...t,
          coRunning: false,
          coTotalMs: t.coTotalMs + (now - t.coStart),
          coStart: null,
        },
      };
    });
  };

  const handleStatusChange = (index, newValue) => {
    if (newValue !== null) {
      setStatusMap((prev) => ({ ...prev, [index]: newValue }));
    }
  };

  // Utils
  const format12Hr = (ms) =>
    new Date(ms).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });

  const msToHMS = (ms) => {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(
      2,
      "0",
    )}:${String(seconds).padStart(2, "0")}`;
  };

  const listOfPrinting = getPrintingList(component);

  const originalSheets =
    component.ups && totalQty
      ? Math.ceil(Number(totalQty) / Number(component.ups))
      : "";

  const coatingPrintedSheets =
    design?.coating_work_details?.components?.[name]?.printed_sheets || "";

  return (
    <>
      {listOfPrinting.map((process, index) => {
        const timer = timers[index] ?? initTimer();
        const status = statusMap[index] || "No";

        const labelStartTime = timer.startTime
          ? format12Hr(timer.startTime)
          : "Start Time";
        const insideLiveTime =
          timer.status === "RUNNING" && timer.currentTime
            ? format12Hr(timer.currentTime)
            : timer.startTime
              ? format12Hr(timer.startTime)
              : "";
        const endTimeText = timer.endTime ? format12Hr(timer.endTime) : "";
        const totalTimeText =
          timer.startTime && timer.endTime
            ? msToHMS(timer.endTime - timer.startTime - timer.coTotalMs)
            : "";
        const liveCoMs =
          timer.coRunning && timer.coStart
            ? timer.coTotalMs + (timer.currentTime - timer.coStart)
            : timer.coTotalMs;

        return (
          <Process
            key={index}
            name={name}
            component={component}
            process={process}
            sheets={coatingPrintedSheets}
            calculated={originalSheets}
            onViewFile={onViewFile}
            plan={getPlanningDetails(
              design,
              name,
              process,
              "printing_machine_plan",
            )}
            timer={timer}
            status={status}
            start={() => handleStart(index)}
            stop={() => handleStop(index)}
            toggle={() => handleCoToggle(index)}
            complete={(value) => handleStatusChange(index, value)}
            startTime={timer.startTime ? labelStartTime : ""}
            clock={insideLiveTime}
            end={endTimeText}
            idle={msToHMS(liveCoMs)}
            total={totalTimeText}
          />
        );
      })}
    </>
  );
};

// Main Component Started Here
function EditPrintingTeam() {
  const navigate = useNavigate();
  const location = useLocation();
  const { design } = location?.state || {};
  const flow = useWorkflow(design, "printingteam");
  const { getByType } = useEmployee();

  const printingInstructors = getByType("instructor", "printing");
  const printingOperators = getByType("operator", "printing");

  const draftKey = `printing_draft_${design?.unique_id}_v${flow.version}`;

  // State
  const [instructorName, setInstructorName] = useState("");
  const [operatorMap, setOperatorMap] = useState({});
  const [outputMap, setOutputMap] = useState({});
  const [open, setOpen] = useState(false);
  const [currentImage, setCurrentImage] = useState("");
  const [components, setComponents] = useState({});
  const [printingState, setPrintingState] = useState({});
  const [openPending, setOpenPending] = useState(false);
  const [pendingData, setPendingData] = useState({
    reason: "",
    otherReason: "",
  });

  // Validation Error State
  const [instructorError, setInstructorError] = useState(false);
  const [operatorErrors, setOperatorErrors] = useState({});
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
  const planningData = getPlanningDatesWithShifts(design);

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

  // Build timer/statusMap from saved DB data
  const buildStateFromDB = (comp, cwdComp) => {
    if (!cwdComp?.printingteam_process) return {};
    const timers = {};
    const statusMap = {};
    getPrintingList(comp).forEach((processName, index) => {
      const p = cwdComp.printingteam_process[processName];
      if (!p) return;
      const start = new Date(p.start_time).getTime();
      const end = new Date(p.end_time).getTime();
      timers[index] = {
        status: "STOPPED",
        startTime: start,
        endTime: end,
        currentTime: start,
        coRunning: false,
        coStart: null,
        coTotalMs: (p.co_time || 0) * 1000,
      };
      statusMap[index] = p.status === 1 ? "Yes" : "No";
    });
    return { timers, statusMap };
  };

  // Effects

  // Redirect if no design
  useEffect(() => {
    if (!design) {
      toast.error("No design selected. Redirecting to dashboard.");
      navigate("/printingteam_dashboard", { replace: true });
    }
  }, [design, navigate]);

  // Load components + printing timers
  useEffect(() => {
    if (!design?.components) return;
    const updatedComponents = { ...initialComponentsState };
    const newPrintingState = {};
    const cwdComponents = design?.printingteam_work_details?.components || {};

    Object.entries(design.components).forEach(([name, comp]) => {
      if (updatedComponents[name] !== undefined) {
        updatedComponents[name] = { ...comp };
        newPrintingState[name] = buildStateFromDB(comp, cwdComponents[name]);
      }
    });

    setComponents(updatedComponents);
    setPrintingState(newPrintingState);
  }, [design]);

  // Load instructor + operator map
  // FIX
  useEffect(() => {
    if (!design?.printingteam_work_details) return;
    const cwd = design.printingteam_work_details;
    setInstructorName(cwd?.instructor_name || "");
    setOperatorMap(cwd?.operator_map || {});
  }, [design]);

  // Load printed/rejected per component
  useEffect(() => {
    if (!design?.components) return;
    // FIX
    const cwd = design?.printingteam_work_details?.components || {};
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
    const reason = design?.printingteam_pending_details?.pending_reason;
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
        setInstructorName(parsed?.instructorName || "");
        setOperatorMap(parsed?.operatorMap || {});
        setOutputMap(parsed?.outputMap || {});
        setPrintingState(parsed?.printingState || {});
      } catch (error) {
        console.error("Session restore failed", error);
      }
    }
  }, [design]);

  // Save session draft
  useEffect(() => {
    if (!design?.unique_id) return;
    const saveData = {
      instructorName,
      operatorMap,
      outputMap,
      printingState,
    };
    sessionStorage.setItem(draftKey, JSON.stringify(saveData));
  }, [instructorName, operatorMap, outputMap, printingState, design]);

  // Cleanup blob URL
  useEffect(() => {
    return () => {
      if (currentImage?.startsWith("blob:")) URL.revokeObjectURL(currentImage);
    };
  }, [currentImage]);

  // Handler Functions
  const handleViewFile = (componentName) => {
    const { file } = components[componentName];
    if (!file) return;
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
  const validateAssignOperator = () => {
    let hasError = false;

    if (!instructorName) {
      setInstructorError(true);
      hasError = true;
    } else {
      setInstructorError(false);
    }

    const newOperatorErrors = {};
    planningData.forEach(({ date, shifts }) => {
      shifts.forEach((shift) => {
        const key = `${date}_${shift}`;
        if (!operatorMap[key]) {
          newOperatorErrors[key] = true;
          hasError = true;
        }
      });
    });
    setOperatorErrors(newOperatorErrors);

    return !hasError;
  };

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

  const validatePrinting = (type) => {
    if (type === "PENDING") return true;
    for (const compName of Object.keys(design?.components || {})) {
      const { timers = {}, statusMap = {} } = printingState[compName] || {};
      if (Object.keys(timers).length === 0) return false;
      for (const index of Object.keys(timers)) {
        const t = timers[index];
        if (!t?.startTime) return false;
        if (!t?.endTime || t.status !== "STOPPED") return false;
        if (statusMap[index] !== "Yes") return false;
      }
    }
    return true;
  };

  const handleSubmit = async (type) => {
    try {
      const operatorValid = validateAssignOperator();
      const outputValid = validateComponentOutput();

      if (!operatorValid || !outputValid) {
        toast.warning("Please fill all required fields");
        return;
      }

      if (!validatePrinting(type)) {
        toast.warning("Complete all printing processes before submitting");
        return;
      }

      // Build printting_work_details.components
      const cwdComponents = {};
      Object.entries(components)
        .filter(([compName]) => design?.components?.[compName])
        .forEach(([compName, comp]) => {
          const { timers = {}, statusMap = {} } = printingState[compName] || {};
          const printingteam_process = {};

          getPrintingList(comp).forEach((processName, index) => {
            const t = timers[index];
            if (!t || !t.startTime || !t.endTime) return;
            printingteam_process[processName] = {
              start_time: new Date(t.startTime),
              end_time: new Date(t.endTime),
              co_time: Math.floor((t.coTotalMs || 0) / 1000),
              total_time: Math.floor(
                (t.endTime - t.startTime - (t.coTotalMs || 0)) / 1000,
              ),
              status: statusMap[index] === "Yes" ? 1 : 0,
            };
          });

          cwdComponents[compName] = {
            printingteam_process,
            printed_sheets: outputMap[compName]?.printed || "",
            rejected_sheets: outputMap[compName]?.rejected || "",
          };
        });

      const payload = {
        unique_id: design.unique_id,
        saleorder_no: design.saleorder_no,
        item_line_no: design.item_line_no,
        printingteam_status: type === "PENDING" ? 1 : 2,
        printingteam_pending_details: JSON.stringify(
          type === "PENDING"
            ? {
                pending_reason:
                  pendingData.reason === "Others"
                    ? pendingData.otherReason
                    : pendingData.reason,
              }
            : design?.printingteam_pending_details || {},
        ),
        printingteam_work_details: JSON.stringify({
          instructor_name: instructorName,
          operator_map: operatorMap,
          components: cwdComponents,
        }),
      };

      if (!(await flow.save(payload))) return;
      sessionStorage.removeItem(draftKey);
      toast[type === "PENDING" ? "info" : "success"](
        type === "PENDING" ? "Moved to Pending" : "Printing Saved Successfully",
      );
      navigate("/printingteam_dashboard");
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Failed to Save Printing");
    }
  };

  const handleCancel = () => {
    sessionStorage.removeItem(draftKey);
    navigate("/printingteam_dashboard");
  };

  if (!design) return null;

  return (
    <Box>
      <Box>
        <ProductionPage
          flow={flow}
          title="Printing team"
          dashboard="/printingteam_dashboard"
          order={formData}
          artwork={design?.art_work}
          onView={handleArtworkView}
          onCancel={handleCancel}
          onPending={() => setOpenPending(true)}
          onSubmit={() => handleSubmit("FINAL")}
        >
          <Crew
            instructors={printingInstructors}
            operators={printingOperators}
            {...{
              planningData,
              instructorName,
              instructorError,
              setInstructorName,
              setInstructorError,
              operatorMap,
              operatorErrors,
              setOperatorMap,
              setOperatorErrors,
            }}
          />
          <section className="pr-panel">
            <div className="pr-title">
              <h2>Production runs</h2>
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
                    timers={printingState[key]?.timers || {}}
                    statusMap={printingState[key]?.statusMap || {}}
                    setTimers={(val) =>
                      setPrintingState((prev) => ({
                        ...prev,
                        [key]: {
                          ...prev[key],
                          timers:
                            typeof val === "function"
                              ? val(prev[key]?.timers || {})
                              : val,
                        },
                      }))
                    }
                    setStatusMap={(val) =>
                      setPrintingState((prev) => ({
                        ...prev,
                        [key]: {
                          ...prev[key],
                          statusMap:
                            typeof val === "function"
                              ? val(prev[key]?.statusMap || {})
                              : val,
                        },
                      }))
                    }
                  />
                ))}
            </div>
          </section>
          <section className="pr-panel">
            <div className="pr-title">
              <h2>Component output</h2>
            </div>
            {Object.keys(design?.components || {}).map((name) => (
              <div className="pr-output" key={name}>
                <strong>{name}</strong>
                <OutputFields
                  {...{
                    name,
                    outputMap,
                    outputErrors,
                    setOutputMap,
                    setOutputErrors,
                  }}
                />
              </div>
            ))}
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

export default EditPrintingTeam;
