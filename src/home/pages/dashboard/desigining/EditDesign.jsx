import useWorkflow from "../useWorkflow";
import ProtectedImage from "../../../components/ProtectedImage";
import OrderEditor from "../OrderEditor";
import { useState, useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import {
  MenuItem,
  Grid,
  Typography,
  TextField,
  Select,
  Checkbox,
  Modal,
  Dialog,
  DialogTitle,
  IconButton,
  DialogContent,
  DialogActions,
} from "@mui/material";
import Button from "@mui/material/Button";
import SvgIcon from "@mui/material/SvgIcon";
import { styled } from "@mui/material/styles";
import VisibilityIcon from "@mui/icons-material/Visibility";
import "../../../pages/pagestyle.scss";
import server from "../../../../server/server";
import { toast } from "react-toastify";
import CloseIcon from "@mui/icons-material/Close";

const headers = [
  "Select",
  "Component",
  "Length",
  "Breadth",
  "Thickness",
  "Ups",
  "Sheets",
  "Source file",
];

const VisuallyHiddenInput = styled("input")({
  clip: "rect(0 0 0 0)",
  clipPath: "inset(50%)",
  height: 1,
  overflow: "hidden",
  position: "absolute",
  bottom: 0,
  left: 0,
  whiteSpace: "nowrap",
  width: 1,
});

// Component Row Start Here
const ComponentRow = ({
  component,
  name,
  onDataChange,
  onFileUpload,
  onViewFile,
  totalQty,
  isSubmitted,
  resetSubmitState,
}) => {
  const originalSheets =
    component.ups && totalQty
      ? Math.ceil(Number(totalQty) / Number(component.ups))
      : "";

  const lengthRef = useRef(null);

  const isFieldError = (value) =>
    component.selected && isSubmitted && (value === "" || value === null);

  const isFileError =
    component.selected && isSubmitted && !component.file && !component.fileObj;

  return (
    <div className="ne-grid ne-row" role="group" aria-label={name}>
      <div className="ne-cell" data-label={headers[0]}>
        <div className="ne-checkbox">
          <Checkbox
            checked={component?.selected}
            onChange={(e) => {
              onDataChange(name, "selected", e.target.checked);
              resetSubmitState();
              if (e.target.checked) {
                setTimeout(() => {
                  lengthRef.current?.focus();
                }, 300);
              }
            }}
            inputProps={{ "aria-label": "Select " + name }}
          />
        </div>
      </div>
      <div className="ne-cell" data-label={headers[1]}>
        <div className="ne-text">{name}</div>
      </div>
      <div className="ne-cell" data-label={headers[2]}>
        <div className="ne-content">
          <TextField
            inputProps={{ "aria-label": name + " Length" }}
            inputRef={lengthRef}
            size="small"
            type="number"
            value={component?.length}
            onChange={(e) => onDataChange(name, "length", e.target.value)}
            disabled={!component.selected}
            error={isFieldError(component?.length)}
            helperText={isFieldError(component?.length) ? "Required" : ""}
          />
        </div>
      </div>
      <div className="ne-cell" data-label={headers[3]}>
        <div className="ne-content">
          <TextField
            inputProps={{ "aria-label": name + " Breadth" }}
            size="small"
            type="number"
            value={component?.breadth}
            onChange={(e) => onDataChange(name, "breadth", e.target.value)}
            disabled={!component.selected}
            error={isFieldError(component?.breadth)}
            helperText={isFieldError(component?.breadth) ? "Required" : ""}
          />
        </div>
      </div>
      <div className="ne-cell" data-label={headers[4]}>
        <div className="ne-content">
          <TextField
            inputProps={{ "aria-label": name + " Thickness" }}
            size="small"
            type="text"
            value={component.thickness}
            onChange={(e) => onDataChange(name, "thickness", e.target.value)}
            disabled={!component.selected}
            error={isFieldError(component.thickness)}
            helperText={isFieldError(component.thickness) ? "Required" : ""}
          />
        </div>
      </div>
      <div className="ne-cell" data-label={headers[5]}>
        <div className="ne-content">
          <TextField
            inputProps={{ "aria-label": name + " Ups" }}
            size="small"
            type="number"
            value={component.ups}
            onChange={(e) => onDataChange(name, "ups", e.target.value)}
            disabled={!component.selected}
            error={isFieldError(component.ups)}
            helperText={isFieldError(component.ups) ? "Required" : ""}
          />
        </div>
      </div>
      <div className="ne-cell" data-label={headers[6]}>
        <div className="ne-content">
          <TextField
            inputProps={{ "aria-label": name + " Sheets" }}
            size="small"
            type="number"
            label={originalSheets}
            value={component?.sheets}
            onChange={(e) => onDataChange(name, "sheets", e.target.value)}
            disabled={!component.selected}
            error={isFieldError(component.sheets)}
            helperText={isFieldError(component.sheets) ? "Required" : ""}
            InputLabelProps={{ shrink: true }}
            sx={{
              "& .MuiInputLabel-root": {
                color: "green",
              },
              "& .MuiInputLabel-root.Mui-focused": {
                color: "green",
              },
            }}
          />
        </div>
      </div>
      <div className="ne-cell" data-label={headers[7]}>
        <FileUpload
          onFileUpload={onFileUpload}
          onViewFile={onViewFile}
          componentName={name}
          file={component.fileObj || component.file}
          disabled={!component.selected}
          error={isFileError}
        />
      </div>
    </div>
  );
};

// Component Row End Here

// File Upload Component
const FileUpload = ({
  onFileUpload,
  onViewFile,
  componentName,
  file,
  disabled,
  error,
}) => (
  <Box
    className="ne-upload"
    sx={{ display: "flex", alignItems: "center", columnGap: 2.5 }}
  >
    <Button
      component="label"
      variant="outlined"
      color={error ? "error" : "inherit"}
      disabled={disabled}
      startIcon={
        <SvgIcon>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 16.5V9.75m0 0l3 3m-3-3l-3 3M6.75 19.5a4.5 4.5 0 01-1.41-8.775 5.25 5.25 0 0110.233-2.33 3 3 0 013.758 3.848A3.752 3.752 0 0118 19.5H6.75z"
            />
          </svg>
        </SvgIcon>
      }
    >
      {file ? "Change" : "Upload"}
      <VisuallyHiddenInput
        type="file"
        accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,.tif,.tiff,.pdf"
        onChange={(e) => onFileUpload(componentName, e.target.files[0])}
      />
    </Button>

    {file && (
      <button
        className="ne-view"
        onClick={() => onViewFile(componentName)}
        style={{ cursor: "pointer" }}
      >
        <VisibilityIcon /> View
      </button>
    )}
    {error && (
      <Typography sx={{ color: "#d32f2f", fontSize: "12px" }}>
        File required *
      </Typography>
    )}
  </Box>
);

// Main Component Started Here

function EditDesign() {
  const navigate = useNavigate();
  const location = useLocation();
  const { salesOrder, design } = location.state || {};
  const flow = useWorkflow(design, "design");

  const initialComp = {
    unique_id: salesOrder?.unique_id || "",
    saleorder_no: salesOrder?.saleorder_no || "",
    item_line_no: salesOrder?.item_line_no ?? "",
    posting_date: salesOrder?.posting_date
      ? new Date(salesOrder?.posting_date).toISOString().split("T")[0]
      : "",
    item_quantity: flow.quantity ?? salesOrder?.item_quantity ?? "",
    art_work: design?.art_work || salesOrder?.art_work || "NA",
    item_description:
      design?.item_description || salesOrder?.item_description || "",
    customer_name: design?.customer_name || salesOrder?.customer_name || "",
    due_date: design?.due_date || salesOrder?.due_date || "",
    sales_employee: design?.sales_employee || salesOrder?.sales_employee || "",
    telephone: design?.telephone || salesOrder?.telephone || "",
  };

  const formData = initialComp;

  const createComponent = () => ({
    selected: false,
    length: "",
    breadth: "",
    thickness: salesOrder?.thickness || "",
    ups: "",
    sheets: "",
    file: null,
  });

  const initialComponentsState = useMemo(
    () => ({
      Lid: createComponent(),
      Body: createComponent(),
      Bottom: createComponent(),
      "Lid & Body": createComponent(),
      "Body & Bottom": createComponent(),
      "Lid & Body & Bottom": createComponent(),
    }),
    [salesOrder?.thickness],
  );

  // Pending Dialog
  const [openPending, setOpenPending] = useState(false);
  const [pendingData, setPendingData] = useState({
    reason: "",
    otherReason: "",
  });

  // Common Pending Reasons
  const pendingReasons = [
    "Artwork Change",
    "Sheets Not Available",
    "SO Correction",
  ];

  const [open, setOpen] = useState(false);
  const [currentImage, setCurrentImage] = useState("");
  const [components, setComponents] = useState(initialComponentsState);
  const [isSubmitted, setIsSubmitted] = useState(false);

  useEffect(() => {
    if (!design?.components) return;

    const updatedComponents = { ...initialComponentsState };

    Object.entries(design?.components).forEach(([name, comp]) => {
      if (updatedComponents[name]) {
        updatedComponents[name] = {
          ...updatedComponents[name],
          selected: comp?.selected ?? true,
          length: comp?.length || "",
          breadth: comp?.breadth || "",
          thickness: comp?.thickness || salesOrder?.thickness || "",
          ups: comp?.ups || "",
          sheets: comp?.sheets || "",
          file: comp?.file || null,
          fileObj: null,
        };
      }
    });

    setComponents(updatedComponents);
  }, [design, salesOrder, initialComponentsState]);

  useEffect(() => {
    const reason = design?.design_pending_details?.pending_reason;
    if (!reason) return;

    setPendingData({
      reason: pendingReasons?.includes(reason) ? reason : "Others",
      otherReason: pendingReasons?.includes(reason) ? "" : reason,
    });
  }, [design]);

  useEffect(() => {
    return () => {
      if (currentImage?.startsWith("blob:")) URL.revokeObjectURL(currentImage);
    };
  }, [currentImage]);

  const handleOpen = () => setOpen(true);

  const handleClose = () => {
    setOpen(false);
    if (currentImage) {
      URL.revokeObjectURL(currentImage);
      setCurrentImage("");
    }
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

  const handleFileUpload = (componentName, file) => {
    if (!file) return;
    if (
      !/\.(png|jpe?g|gif|webp|bmp|tiff?|pdf)$/i.test(file.name) ||
      file.size > 20 * 1024 * 1024
    ) {
      toast.error("Select an image or PDF up to 20 MB.");
      return;
    }

    setComponents((prev) => ({
      ...prev,
      [componentName]: {
        ...prev[componentName],
        fileObj: file,
      },
    }));
  };

  const handleViewFile = (componentName) => {
    const { file, fileObj } = components[componentName];
    const fileToView = fileObj || file;

    if (!fileToView) return;

    let imageUrl;
    if (fileToView instanceof File) {
      imageUrl = URL.createObjectURL(fileToView);
    } else if (typeof fileToView === "string") {
      if (fileToView.startsWith("http")) {
        imageUrl = fileToView;
      } else if (fileToView.startsWith("/")) {
        imageUrl = `${server?.defaults?.imageURL}${fileToView}`;
      } else {
        imageUrl = `${server?.defaults?.imageURL}/uploads/${fileToView}`;
      }
    }
    setCurrentImage(imageUrl);
    setOpen(true);
  };

  const handleArtworkView = () => {
    if (!salesOrder?.file_name || !salesOrder?.file_ext) return;

    const imageUrl = `${server.defaults.imageURL}/artworkImages/${encodeURIComponent(
      salesOrder.file_name,
    )}.${salesOrder.file_ext}`;

    setCurrentImage(imageUrl);
    setOpen(true);
  };

  const handleSubmit = async (type) => {
    if (type === "FINAL") {
      setIsSubmitted(true);
    } else {
      setIsSubmitted(false);
    }

    const design_status = type === "PENDING" ? 1 : 2;
    const formDataToSend = new FormData();
    const fullComponents = {};

    if (type === "FINAL") {
      for (const [name, data] of Object.entries(components)) {
        if (data.selected) {
          if (
            !data.length ||
            !data.breadth ||
            !data.thickness ||
            !data.ups ||
            !data.sheets ||
            (!data.file && !data.fileObj)
          ) {
            toast.error(
              `Please complete all fields and upload file for ${name}`,
            );
            return;
          }
        }
      }
    }

    Object.entries(components).forEach(([name, data]) => {
      if (data.selected) {
        fullComponents[name] = {
          selected: data?.selected,
          length: data?.length,
          breadth: data?.breadth,
          thickness: data?.thickness,
          ups: data?.ups,
          sheets: data?.sheets,
          file: data?.fileObj instanceof File ? undefined : data?.file,
        };
        if (data?.fileObj instanceof File) {
          formDataToSend.append(name, data?.fileObj);
        } else if (data.file && typeof data?.file === "string") {
          fullComponents[name].file = data?.file;
        }
      }
    });

    if (type === "FINAL" && Object.keys(fullComponents).length === 0) {
      toast.info("Please select a component");
      return;
    }

    formDataToSend.append("unique_id", salesOrder?.unique_id);
    formDataToSend.append("saleorder_no", formData?.saleorder_no);
    formDataToSend.append("item_line_no", salesOrder?.item_line_no);
    formDataToSend.append("posting_date", formData?.posting_date);
    formDataToSend.append("item_quantity", formData?.item_quantity);
    formDataToSend.append("sales_employee", formData?.sales_employee);
    formDataToSend.append("telephone", formData?.telephone);

    formDataToSend.append("components", JSON.stringify(fullComponents));
    formDataToSend.append(
      "art_work",
      formData?.art_work || salesOrder?.art_work || "NA",
    );
    formDataToSend.append(
      "item_description",
      formData?.item_description || salesOrder?.item_description || "",
    );
    formDataToSend.append(
      "customer_name",
      formData?.customer_name || salesOrder?.customer_name || "",
    );
    formDataToSend.append(
      "due_date",
      formData?.due_date || salesOrder?.due_date || "",
    );
    formDataToSend.append("design_status", design_status);
    formDataToSend.append("file_name", salesOrder?.file_name || "");
    formDataToSend.append("file_ext", salesOrder?.file_ext || "");
    formDataToSend.append("thickness", salesOrder?.thickness || "");

    formDataToSend.append(
      "design_pending_details",
      JSON.stringify({
        pending_reason:
          type === "PENDING"
            ? pendingData.reason === "Others"
              ? pendingData.otherReason
              : pendingData.reason
            : design?.design_pending_details?.pending_reason || "",
      }),
    );

    try {
      if (!(await flow.save(formDataToSend))) return;

      if (type === "PENDING") {
        toast.error("Design moved to Pending");
      } else {
        toast.success("Design saved successfully");
      }

      navigate("/designing_dashboard");
    } catch (error) {
      const errorMessage = error.response?.data?.error || error.message;
      toast.error(errorMessage);
    }
  };

  const resetSubmitState = () => {
    setIsSubmitted(false);
  };

  const handleCancel = () => {
    navigate("/designing_dashboard");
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
          stage="design"
          order={formData}
          headers={headers}
          onArtwork={handleArtworkView}
          onCancel={handleCancel}
          onPending={() => setOpenPending(true)}
          onSubmit={() => handleSubmit("FINAL")}
        >
          {Object.entries(components).map(([key, component]) => (
            <ComponentRow
              key={key}
              component={component}
              name={key}
              onDataChange={handleComponentChange}
              onFileUpload={handleFileUpload}
              onViewFile={handleViewFile}
              totalQty={formData?.item_quantity}
              isSubmitted={isSubmitted}
              resetSubmitState={resetSubmitState}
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
      </Box>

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

              if (pendingData.reason === "Others" && !pendingData.otherReason) {
                toast.error("Please enter pending reason");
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
  );
}

// Main Component End Here

export default EditDesign;
