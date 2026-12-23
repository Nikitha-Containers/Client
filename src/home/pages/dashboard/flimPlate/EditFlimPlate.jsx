import useWorkflow from "../useWorkflow";
import ProtectedImage from "../../../components/ProtectedImage";
import OrderEditor from "../OrderEditor";
import { useState, useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import {
  Grid,
  Typography,
  TextField,
  Modal,
  Button,
  Dialog,
  DialogTitle,
  IconButton,
  DialogContent,
  Select,
  MenuItem,
  DialogActions,
  ToggleButtonGroup,
  ToggleButton,
  Stack,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import VisibilityIcon from "@mui/icons-material/Visibility";
import "../../../pages/pagestyle.scss";
import server from "../../../../server/server";
import { toast } from "react-toastify";

const headers = [
  "Component",
  "L × B × T",
  "Ups",
  "Sheets",
  "Source file",
  "PM details",
  "Film available",
  "Plate number",
];

// Component Row Start Here
const ComponentRow = ({
  component,
  name,
  onViewFile,
  onViewPMDetails,
  totalQty,
  onChangeField,
}) => {
  const originalSheets =
    component.ups && totalQty
      ? Math.ceil(Number(totalQty) / Number(component.ups))
      : "";
  return (
    <div className="ne-grid ne-row" role="group" aria-label={name}>
      <div className="ne-cell" data-label={headers[0]}>
        <div className="ne-text"> {name}</div>
      </div>
      <div className="ne-cell" data-label={headers[1]}>
        <div className="ne-content">
          <TextField
            inputProps={{ "aria-label": name + " L × B × T" }}
            size="small"
            value={`${component?.length} X ${component?.breadth} X ${component?.thickness}`}
            disabled
          />
        </div>
      </div>
      <div className="ne-cell" data-label={headers[2]}>
        <div className="ne-content">
          <TextField
            inputProps={{ "aria-label": name + " Ups" }}
            size="small"
            type="number"
            value={component.ups}
            disabled
          />
        </div>
      </div>
      <div className="ne-cell" data-label={headers[3]}>
        <div className="ne-content">
          <TextField
            inputProps={{ "aria-label": name + " Sheets" }}
            size="small"
            type="number"
            label={originalSheets}
            value={component?.sheets}
            InputLabelProps={{ shrink: true }}
            sx={{
              "& .MuiInputLabel-root": {
                color: "green",
              },
              "& .MuiInputLabel-root.Mui-focused": {
                color: "green",
              },
            }}
            disabled
          />
        </div>
      </div>
      <div className="ne-cell" data-label={headers[4]}>
        <Box sx={{ display: "flex", alignItems: "center", columnGap: 2.5 }}>
          <div className="ne-content">
            <button
              className="ne-view"
              aria-label={"View Source file for " + name}
              onClick={() => onViewFile(name)}
              style={{ cursor: "pointer" }}
            >
              <VisibilityIcon /> View
            </button>
          </div>
        </Box>
      </div>
      <div className="ne-cell" data-label={headers[5]}>
        <Box sx={{ display: "flex", alignItems: "center", columnGap: 2.5 }}>
          <div className="ne-content">
            <button
              className="ne-view"
              aria-label={"View PM details for " + name}
              style={{ cursor: "pointer" }}
              onClick={() => onViewPMDetails(name)}
            >
              <VisibilityIcon /> View
            </button>
          </div>
        </Box>
      </div>
      <div className="ne-cell" data-label={headers[6]}>
        <div className="ne-content">
          <ToggleButtonGroup
            aria-label={"Film available for " + name}
            exclusive
            size="small"
            value={component?.filmAvailable || "No"}
            onChange={(e, value) => {
              onChangeField(name, "filmAvailable", value);

              if (value === "No") {
                onChangeField(name, "filmPlateNo", "");
              }
            }}
          >
            <ToggleButton
              value="Yes"
              sx={{
                "&.Mui-selected": {
                  backgroundColor: "green",
                  color: "white",
                },
                "&:hover": {
                  backgroundColor: "#008000db",
                },
                "&.Mui-selected:hover": {
                  backgroundColor: "#008000",
                },
              }}
            >
              Yes
            </ToggleButton>

            <ToggleButton
              value="No"
              sx={{
                "&.Mui-selected": {
                  backgroundColor: "red",
                  color: "white",
                },
                "&:hover": {
                  backgroundColor: "#ff0000bf",
                },
                "&.Mui-selected:hover": {
                  backgroundColor: "#ff0000",
                },
              }}
            >
              No
            </ToggleButton>
          </ToggleButtonGroup>
        </div>
      </div>
      <div className="ne-cell" data-label={headers[7]}>
        <div className="ne-content">
          <TextField
            inputProps={{ "aria-label": name + " Plate number" }}
            size="small"
            type="text"
            value={component?.filmPlateNo || ""}
            disabled={component.filmAvailable !== "Yes"}
            onChange={(e) => onChangeField(name, "filmPlateNo", e.target.value)}
          />
        </div>
      </div>
    </div>
  );
};
// Component Row End Here

// Main Component Started Here
function EditFlimPlate() {
  const navigate = useNavigate();
  const location = useLocation();
  const { design } = location?.state || {};
  const flow = useWorkflow(design, "flim_plate");

  const [formData] = useState({
    customer_name: design?.customer_name || "",
    saleorder_no: design?.saleorder_no,
    posting_date: design?.posting_date
      ? new Date(design?.posting_date).toISOString().split("T")[0]
      : "",
    item_quantity: design?.item_quantity || "",
    sales_employee: design?.sales_employee || "",
    telephone: design?.telephone || "",
    art_work: design?.art_work || "NA",
  });

  const [components, setComponents] = useState({});
  const [initialComponents, setInitialComponents] = useState({});

  const [openPMModal, setOpenPMModal] = useState(false);
  const [pmDetails, setPmDetails] = useState(null);

  // Preview Modal
  const [open, setOpen] = useState(false);
  const [currentImage, setCurrentImage] = useState("");

  // Coating & Color
  const [selectedComponent, setSelectedComponent] = useState("");

  //Pending Dialog
  const [openPending, setOpenPending] = useState(false);
  const [pendingData, setPendingData] = useState({
    reason: "",
    otherReason: "",
  });

  // Common Pending Reasons
  const pendingReasons = [
    "Flim Plate Not Available",
    "Artwork Change",
    "SO Correction",
  ];

  const initialComponentsState = useMemo(() => {
    const names = [
      "Lid",
      "Body",
      "Bottom",
      "Lid & Body",
      "Lid & Body & Bottom",
      "Body & Bottom",
    ];

    return Object.fromEntries(
      names.map((n) => [
        n,
        {
          length: "",
          breadth: "",
          thickness: "",
          ups: "",
          sheets: "",
          file: null,
          filmAvailable: "No",
          filmPlateNo: "",
        },
      ]),
    );
  }, []);

  useEffect(() => {
    if (!design?.components) return;

    const updatedComponents = { ...initialComponentsState };

    Object.entries(design?.components).forEach(([name, comp]) => {
      if (updatedComponents[name]) {
        updatedComponents[name] = {
          ...comp,
          filmAvailable: comp?.filmAvailable || "No",
          filmPlateNo: comp?.filmPlateNo || "",
        };
      }
    });

    setComponents(updatedComponents);
    setInitialComponents(updatedComponents);
  }, [design, initialComponentsState]);

  useEffect(() => {
    const reason = design?.flimplate_pending_reason?.pending_reason;
    if (!reason) return;

    setPendingData({
      reason: pendingReasons?.includes(reason) ? reason : "Others",
      otherReason: pendingReasons?.includes(reason) ? "" : reason,
    });
  }, [design]);

  // Handle View
  const handleViewFile = (componentName) => {
    const { file } = components[componentName];
    if (!file) return;

    let imageUrl;
    if (file instanceof File) {
      imageUrl = URL.createObjectURL(file);
    } else if (typeof file === "string") {
      imageUrl = file.startsWith("http")
        ? file
        : `${server?.defaults?.imageURL}/uploads/${file}`;
    }
    setCurrentImage(imageUrl);
    setOpen(true);
  };

  const handleArtworkView = () => {
    if (!design?.file_name || !design?.file_ext) return;

    const imageUrl = `${server?.defaults?.imageURL}/artworkImages/${encodeURIComponent(
      design?.file_name,
    )}.${design?.file_ext}`;

    setCurrentImage(imageUrl);
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
    if (currentImage?.startsWith("blob:")) URL.revokeObjectURL(currentImage);
    setCurrentImage("");
  };

  const handleComponentChange = (componentName, field, value) => {
    setComponents((prev) => ({
      ...prev,
      [componentName]: {
        ...prev[componentName],
        [field]: value,
      },
    }));
  };

  const handleViewPMDetails = (componentName) => {
    const component = components[componentName];

    if (!component) return;

    setPmDetails({
      name: componentName,
      coating: component?.coating || {},
      printingColor: component?.printingColor || {},
      varnish: component?.varnish || {},
    });

    setOpenPMModal(true);
  };

  const handleSubmit = async (type) => {
    const flim_plate_status = type === "PENDING" ? 1 : 2;
    const componentsPayload = {};
    const missingFilmPlate = [];

    Object.entries(components).forEach(([name, comp]) => {
      const original = design?.components?.[name];

      if (!original?.selected) return;

      if (type === "FINAL" && comp.filmAvailable === "No") {
        missingFilmPlate.push(name);
        return;
      }
      if (
        type === "FINAL" &&
        comp.filmAvailable === "Yes" &&
        !comp.filmPlateNo?.trim()
      ) {
        missingFilmPlate.push(name);
        return;
      }
      componentsPayload[name] = {
        ...original,
        filmAvailable: comp.filmAvailable || "No",
        filmPlateNo: comp.filmPlateNo || "",
      };
    });

    if (type === "FINAL" && missingFilmPlate.length) {
      toast.error(
        `Film Plate not available for: ${missingFilmPlate.join(
          ", ",
        )}. Move this to Pending.`,
      );
      return;
    }

    const payload = {
      unique_id: design.unique_id,
      ...formData,
      components: componentsPayload,
      flim_plate_status,
      flimplate_pending_reason:
        type === "PENDING"
          ? {
              pending_reason:
                pendingData.reason === "Others"
                  ? pendingData.otherReason
                  : pendingData.reason,
            }
          : design?.flimplate_pending_reason || {},
    };

    try {
      if (!(await flow.save(payload))) return;

      if (type === "PENDING") {
        toast.error("Design moved to Pending");
      } else {
        toast.success("Design saved successfully");
      }
      navigate("/flimplate_dashboard");
    } catch (error) {
      const errorMessage = error.response?.data?.error || error.message;
      toast.error(errorMessage);
    }
  };

  const handleCancel = () => {
    navigate("/flimplate_dashboard");
  };

  const modalStyle = {
    position: "absolute",
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    outline: 0,
    maxWidth: "90vw",
    maxHeight: "90vh",
    overflow: "auto",
    width: "min(900px, 90vw)",
  };

  const hasEntries = (obj) => Object.keys(obj || {}).length > 0;

  const renderFields = (data) =>
    Object.entries(data || {}).map(([key, val]) => (
      <Grid size={6} key={key}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography sx={{ minWidth: 120 }}>
            {key === "Other" ? val.name : key}
          </Typography>
          <TextField
            size="small"
            value={key === "Other" ? val.count : val}
            sx={{ width: 50 }}
            disabled
          />
        </Stack>
      </Grid>
    ));

  const insideColor = pmDetails?.coating?.insideColor || {};
  const outsideColor = pmDetails?.coating?.outsideColor || {};
  const normalColor = pmDetails?.printingColor?.normalColor || {};
  const splColor = pmDetails?.printingColor?.splColor || {};
  const varnishData = pmDetails?.varnish?.varnish || {};

  const hasCoating = hasEntries(insideColor) || hasEntries(outsideColor);
  const hasPrintingColor = hasEntries(normalColor) || hasEntries(splColor);
  const hasVarnish = hasEntries(varnishData);

  return (
    <Box>
      <Box>
        <OrderEditor
          flow={flow}
          stage="film"
          order={formData}
          headers={headers}
          onArtwork={handleArtworkView}
          onCancel={handleCancel}
          onPending={() => setOpenPending(true)}
          onSubmit={() => handleSubmit("FINAL")}
        >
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
                onChangeField={handleComponentChange}
                onViewPMDetails={handleViewPMDetails}
                totalQty={design?.item_quantity}
              />
            ))}
        </OrderEditor>

        {/* File Preview Modal */}
        <Modal open={open} onClose={handleClose}>
          <Box sx={modalStyle}>
            <ProtectedImage
              src={currentImage}
              alt="Image Not Available"
              style={{
                width: "100%",
                height: "auto",
                borderRadius: "8px",
                boxShadow: "0 4px 20px rgba(0,0,0,0.5)",
              }}
            />
          </Box>
        </Modal>

        {/* Printing Manager Modal */}
        <Dialog
          className="ne-dialog"
          open={openPMModal}
          onClose={() => setOpenPMModal(false)}
          fullWidth
          maxWidth="md"
          PaperProps={{ sx: { borderRadius: "10px" } }}
        >
          <DialogTitle
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Typography variant="h6" fontWeight="bold" color="text.primary">
              Printing Manager Details
            </Typography>

            <IconButton onClick={() => setOpenPMModal(false)}>
              <CloseIcon />
            </IconButton>
          </DialogTitle>

          <DialogContent dividers>
            <Stack spacing={2}>
              {/* COATING */}
              {hasCoating && (
                <>
                  <Typography
                    color="primary"
                    variant="subtitle1"
                    sx={{ fontSize: 18, fontWeight: "bold" }}
                  >
                    Coating
                  </Typography>

                  {hasEntries(insideColor) && (
                    <>
                      <Typography variant="body1" fontWeight="bold">
                        Inside :
                      </Typography>
                      <Grid container spacing={2}>
                        {renderFields(insideColor)}
                      </Grid>
                    </>
                  )}

                  {hasEntries(outsideColor) && (
                    <>
                      <Typography variant="body1" fontWeight="bold">
                        Outside :
                      </Typography>
                      <Grid container spacing={2}>
                        {renderFields(outsideColor)}
                      </Grid>
                    </>
                  )}
                </>
              )}

              {/* PRINTING COLOR */}
              {hasPrintingColor && (
                <>
                  <Typography
                    color="primary"
                    variant="subtitle1"
                    sx={{ fontSize: 18, fontWeight: "bold" }}
                  >
                    Printing Color
                  </Typography>

                  {hasEntries(normalColor) && (
                    <>
                      <Typography variant="body1" fontWeight="bold">
                        Normal :
                      </Typography>
                      <Grid container spacing={2}>
                        {renderFields(normalColor)}
                      </Grid>
                    </>
                  )}

                  {hasEntries(splColor) && (
                    <>
                      <Typography variant="body1" fontWeight="bold">
                        Special :
                      </Typography>
                      <Grid container spacing={2}>
                        {renderFields(splColor)}
                      </Grid>
                    </>
                  )}
                </>
              )}

              {/* VARNISH */}
              {hasVarnish && (
                <>
                  <Typography
                    color="primary"
                    variant="subtitle1"
                    sx={{ fontSize: 18, fontWeight: "bold" }}
                  >
                    Varnish
                  </Typography>
                  <Grid container spacing={2}>
                    {renderFields(varnishData)}
                  </Grid>
                </>
              )}
            </Stack>
          </DialogContent>
        </Dialog>

        {/* Pending Dialog */}
        <Dialog
          className="ne-dialog"
          open={openPending}
          onClose={() => setOpenPending(false)}
          maxWidth="sm"
          fullWidth
          PaperProps={{ sx: { borderRadius: "10px" } }}
        >
          <DialogTitle
            sx={{
              display: "flex",
              justifyContent: "space-between",
            }}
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
                    setPendingData({
                      ...pendingData,
                      reason: e.target.value,
                    })
                  }
                >
                  <MenuItem value="" disabled>
                    Select
                  </MenuItem>

                  {pendingReasons.map((reason) => (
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

          <DialogActions
            sx={{
              justifyContent: "flex-end",
              p: 2,
              gap: 2,
            }}
          >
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

export default EditFlimPlate;
