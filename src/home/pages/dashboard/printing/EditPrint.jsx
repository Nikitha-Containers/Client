import useWorkflow from "../useWorkflow";
import ProtectedImage from "../../../components/ProtectedImage";
import OrderEditor from "../OrderEditor";
import { useState, useEffect, useMemo, lazy, Suspense } from "react";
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
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import VisibilityIcon from "@mui/icons-material/Visibility";
import "../../../pages/pagestyle.scss";
import server from "../../../../server/server";
import { toast } from "react-toastify";

// Lazy Loading
const CoatingTypeModal = lazy(() =>
  import("./CoatingColorModal").then((m) => ({
    default: m.CoatingTypeModal,
  })),
);

const PrintingColorModal = lazy(() =>
  import("./CoatingColorModal").then((m) => ({
    default: m.PrintingColorModal,
  })),
);

const VarnishModal = lazy(() =>
  import("./CoatingColorModal").then((m) => ({
    default: m.VarnishModal,
  })),
);

const headers = [
  "Component",
  "Length",
  "Breadth",
  "Thickness",
  "Ups",
  "Sheets",
  "Source file",
  "Coating",
  "Print colour",
  "Varnish",
];

// Component Row Start Here
const ComponentRow = ({
  component,
  name,
  onViewFile,
  onOpenCoating,
  selectedCoating,
  onOpenColor,
  selectedColor,
  onOpenVarnish,
  selectedVarnish,
  totalQty,
  onChangeField,
  isFieldModified,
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
            inputProps={{ "aria-label": name + " Length" }}
            size="small"
            type="number"
            value={component?.length}
            onChange={(e) => onChangeField(name, "length", e.target.value)}
            sx={
              isFieldModified(name, "length")
                ? { backgroundColor: "#fff9c4" }
                : {}
            }
          />
        </div>
      </div>
      <div className="ne-cell" data-label={headers[2]}>
        <div className="ne-content">
          <TextField
            inputProps={{ "aria-label": name + " Breadth" }}
            size="small"
            type="number"
            value={component?.breadth}
            onChange={(e) => onChangeField(name, "breadth", e.target.value)}
            sx={
              isFieldModified(name, "breadth")
                ? { backgroundColor: "#fff9c4" }
                : {}
            }
          />
        </div>
      </div>
      <div className="ne-cell" data-label={headers[3]}>
        <div className="ne-content">
          <TextField
            inputProps={{ "aria-label": name + " Thickness" }}
            size="small"
            type="text"
            value={component?.thickness}
            onChange={(e) => onChangeField(name, "thickness", e.target.value)}
            sx={
              isFieldModified(name, "thickness")
                ? { backgroundColor: "#fff9c4" }
                : {}
            }
          />
        </div>
      </div>
      <div className="ne-cell" data-label={headers[4]}>
        <div className="ne-content">
          <TextField
            inputProps={{ "aria-label": name + " Ups" }}
            size="small"
            type="number"
            value={component.ups}
            onChange={(e) => onChangeField(name, "ups", e.target.value)}
            sx={
              isFieldModified(name, "ups") ? { backgroundColor: "#fff9c4" } : {}
            }
          />
        </div>
      </div>
      <div className="ne-cell" data-label={headers[5]}>
        <div className="ne-content">
          <TextField
            inputProps={{ "aria-label": name + " Sheets" }}
            size="small"
            type="number"
            label={originalSheets}
            value={component?.sheets}
            onChange={(e) => onChangeField(name, "sheets", e.target.value)}
            InputLabelProps={{ shrink: true }}
            sx={{
              "& .MuiInputLabel-root": {
                color: "green",
              },
              "& .MuiInputLabel-root.Mui-focused": {
                color: "green",
              },
              ...(isFieldModified(name, "sheets") && {
                backgroundColor: "#fff9c4",
              }),
            }}
          />
        </div>
      </div>
      <div className="ne-cell" data-label={headers[6]}>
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
      <div className="ne-cell" data-label={headers[7]}>
        <div className="ne-upload">
          <Button
            aria-label={"Coating for " + name}
            color={selectedCoating[name] ? "success" : "primary"}
            variant="outlined"
            onClick={() => onOpenCoating(name)}
          >
            {selectedCoating[name] ? "Edit" : "Select"}
          </Button>
        </div>
      </div>
      <div className="ne-cell" data-label={headers[8]}>
        <div className="ne-upload">
          <Button
            aria-label={"Print colour for " + name}
            color={selectedColor[name] ? "success" : "primary"}
            variant="outlined"
            onClick={() => onOpenColor(name)}
          >
            {selectedColor[name] ? "Edit" : "Select"}
          </Button>
        </div>
      </div>
      <div className="ne-cell" data-label={headers[9]}>
        <div className="ne-upload">
          <Button
            aria-label={"Varnish for " + name}
            color={selectedVarnish[name] ? "success" : "primary"}
            variant="outlined"
            onClick={() => onOpenVarnish(name)}
          >
            {selectedVarnish[name] ? "Edit" : "Select"}
          </Button>
        </div>
      </div>
    </div>
  );
};
// Component Row End Here

// Main Component Started Here
function EditPrint() {
  const navigate = useNavigate();
  const location = useLocation();
  const { design } = location?.state || {};
  const flow = useWorkflow(design, "printingmanager");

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

  // Preview Modal
  const [open, setOpen] = useState(false);
  const [currentImage, setCurrentImage] = useState("");

  // Coating & Color
  const [selectedComponent, setSelectedComponent] = useState("");

  const [selectedCoating, setSelectedCoating] = useState({});
  const [coatingModal, setCoatingModal] = useState(false);

  const [selectedColor, setSelectedColor] = useState({});
  const [colorModal, setColorModal] = useState(false);

  const [selectedVarnish, setSelectedVarnish] = useState({});
  const [varnishModal, setVarnishModal] = useState(false);

  //Pending Dialog
  const [openPending, setOpenPending] = useState(false);
  const [pendingData, setPendingData] = useState({
    reason: "",
    otherReason: "",
  });

  // Common Pending Reasons
  const pendingReasons = [
    "Printer Colors Not Available",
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
        },
      ]),
    );
  }, []);

  useEffect(() => {
    if (!design?.components) return;

    const updatedComponents = { ...initialComponentsState };

    Object.entries(design?.components).forEach(([name, comp]) => {
      if (updatedComponents[name]) updatedComponents[name] = { ...comp };
    });

    setComponents(updatedComponents);
    setInitialComponents(updatedComponents);
  }, [design, initialComponentsState]);

  // Initial State For Coating Type & Printing Values
  useEffect(() => {
    if (!design?.components) return;

    const coatingInit = {};
    const colorInit = {};
    const varnishInit = {};

    Object.entries(design.components).forEach(([name, comp]) => {
      if (comp.coating) {
        coatingInit[name] = {
          insideColor: comp.coating.insideColor || {},
          outsideColor: comp.coating.outsideColor || {},
        };
      }

      if (comp.printingColor) {
        colorInit[name] = {
          normalColor: comp.printingColor.normalColor || {},
          splColor: comp.printingColor.splColor || {},
        };
      }

      if (comp.varnish) {
        varnishInit[name] = {
          varnish: comp.varnish.varnish || {},
        };
      }
    });

    setSelectedCoating(coatingInit);
    setSelectedColor(colorInit);
    setSelectedVarnish(varnishInit);
  }, [design]);

  // Pending Reason
  useEffect(() => {
    const reason = design?.printingmanager_pending_details?.pending_reason;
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

  // Handle Coating Modal
  const handleCoatingModal = (name) => {
    setSelectedComponent(name);
    setCoatingModal(true);
  };

  const handleCloseCoating = () => setCoatingModal(false);

  const handleSaveCoating = (value) => {
    setSelectedCoating((prev) => ({
      ...prev,
      [selectedComponent]: value,
    }));
    setCoatingModal(false);
  };

  // Handle Printing Color
  const handleColorModal = (name) => {
    setSelectedComponent(name);
    setColorModal(true);
  };

  const handleCloseColor = () => setColorModal(false);

  const handleSaveColor = (value) => {
    setSelectedColor((prev) => ({
      ...prev,
      [selectedComponent]: value,
    }));
    setColorModal(false);
  };

  // Handle Varnish Modal

  const handleVarnishModal = (name) => {
    setSelectedComponent(name);
    setVarnishModal(true);
  };

  const handleCloseVarnish = () => setVarnishModal(false);

  const handleSaveVarnish = (value) => {
    setSelectedVarnish((prev) => ({
      ...prev,
      [selectedComponent]: value,
    }));
    setVarnishModal(false);
  };

  const handleSubmit = async (type) => {
    const printingmanager_status = type === "PENDING" ? 1 : 2;

    const componentsPayload = {};
    const missingComponents = [];

    Object.entries(components).forEach(([name, data]) => {
      const original = design?.components?.[name];
      if (!original?.selected) return;

      const coating = selectedCoating[name];
      const printing = selectedColor[name];
      const varnish = selectedVarnish[name];

      if (type === "FINAL") {
        const isCoatingEmpty =
          !coating ||
          (Object.keys(coating.insideColor || {}).length === 0 &&
            Object.keys(coating.outsideColor || {}).length === 0);

        const isPrintingEmpty =
          !printing ||
          (Object.keys(printing.normalColor || {}).length === 0 &&
            Object.keys(printing.splColor || {}).length === 0);

        const isVarnishEmpty =
          !varnish || Object.keys(varnish.varnish || {}).length === 0;

        if (isCoatingEmpty && isPrintingEmpty && isVarnishEmpty) {
          missingComponents.push(name);
          return;
        }
      }

      componentsPayload[name] = {
        selected: true,
        length: data.length,
        breadth: data.breadth,
        thickness: data.thickness,
        ups: data.ups,
        sheets: data.sheets,
        coating: coating || {},
        printingColor: printing || {},
        varnish: varnish || {},
      };
    });

    if (type === "FINAL" && missingComponents.length) {
      toast.error(
        `Select coating & printing color for: ${missingComponents.join(", ")}`,
      );
      return;
    }

    const payload = {
      unique_id: design.unique_id,
      ...formData,
      components: componentsPayload,
      printingmanager_status,
      printingmanager_pending_details:
        type === "PENDING"
          ? {
              pending_reason:
                pendingData.reason === "Others"
                  ? pendingData.otherReason
                  : pendingData.reason,
            }
          : design?.printingmanager_pending_details || {},
    };

    try {
      if (!(await flow.save(payload))) return;

      if (type === "PENDING") {
        toast.error("Design moved to Pending");
      } else {
        toast.success("Design saved successfully");
      }
      navigate("/printingmanager_dashboard");
    } catch (error) {
      const errorMessage = error.response?.data?.error || error.message;
      toast.error(errorMessage);
    }
  };

  const handleCancel = () => {
    navigate("/printingmanager_dashboard");
  };

  const isFieldModified = (name, field) => {
    return initialComponents?.[name]?.[field] !== components?.[name]?.[field];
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

  return (
    <Box>
      <Box>
        <OrderEditor
          flow={flow}
          stage="print"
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
                onOpenCoating={handleCoatingModal}
                selectedCoating={selectedCoating}
                onOpenColor={handleColorModal}
                selectedColor={selectedColor}
                onOpenVarnish={handleVarnishModal}
                selectedVarnish={selectedVarnish}
                onChangeField={handleComponentChange}
                totalQty={design?.item_quantity}
                isFieldModified={isFieldModified}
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

        {/* Pending Dialouge */}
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

        {/* Coating Type & Printing Color Modal */}
        <Suspense fallback={null}>
          {coatingModal && (
            <CoatingTypeModal
              open={coatingModal}
              onClose={handleCloseCoating}
              selectedComponent={selectedComponent}
              onSubmit={handleSaveCoating}
              value={selectedCoating[selectedComponent]}
            />
          )}

          {colorModal && (
            <PrintingColorModal
              open={colorModal}
              onClose={handleCloseColor}
              selectedComponent={selectedComponent}
              onSubmit={handleSaveColor}
              value={selectedColor[selectedComponent]}
            />
          )}

          {varnishModal && (
            <VarnishModal
              open={varnishModal}
              onClose={handleCloseVarnish}
              selectedComponent={selectedComponent}
              onSubmit={handleSaveVarnish}
              value={selectedVarnish[selectedComponent]}
            />
          )}
        </Suspense>
      </Box>
    </Box>
  );
}

export default EditPrint;
