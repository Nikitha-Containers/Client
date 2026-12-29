import React, { useMemo, useState, useEffect } from "react";
import AdminList from "../admin/AdminList";
import server from "../../../server/server";
import Box from "@mui/material/Box";
import {
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Typography,
  Snackbar,
  Alert,
  IconButton,
  Tab,
  Tabs,
  MenuItem,
  Select,
  InputAdornment,
} from "@mui/material";
import "../../pages/pagestyle.scss";
import Checkbox from "@mui/material/Checkbox";
import EditIcon from "@mui/icons-material/Edit";
import CloseIcon from "@mui/icons-material/Close";
import PersonOffOutlined from "@mui/icons-material/PersonOffOutlined";
import DeleteIcon from "@mui/icons-material/Delete";
import Visibility from "@mui/icons-material/Visibility";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import VisibilityOff from "@mui/icons-material/VisibilityOff";

const UserDialog = React.memo(
  ({
    pages,
    isEdit,
    openDialog,
    handleSave,
    formValues,
    handleClose,
    handleChange,
    showPassword,
    setFormValues,
    toggleShowPassword,
  }) => {
    return (
      <Dialog className="na-dialog"
        open={openDialog}
        onClose={handleClose}
        fullWidth
        maxWidth="sm"
        PaperProps={{ sx: { borderRadius: "10px" } }}
      >
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <Typography variant="h6" fontWeight="bold" color="text.primary">
            {isEdit ? "Edit User" : "Add New User"}
          </Typography>
          <IconButton aria-label="Close" onClick={handleClose} sx={{ color: "#3b3b3b" }}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers>
          <div className="na-fields">
            <TextField label="Employee ID"
                size="small"
                fullWidth
                name="empID"
                value={formValues.empID || ""}
                onChange={handleChange}
              />
            <TextField label="Employee Name"
                size="small"
                fullWidth
                name="empName"
                value={formValues.empName || ""}
                onChange={handleChange}
              />
            <TextField label="IP address"
                size="small"
                fullWidth
                name="ipAddress"
                value={formValues.ipAddress || ""}
                onChange={handleChange}
              />
            <TextField label="Email"
                size="small"
                type="email"
                fullWidth
                name="email"
                value={formValues.email || ""}
                onChange={handleChange}
              />
            <TextField label="Password"
                size="small"
                fullWidth
                type={showPassword ? "text" : "password"}
                name="password"
                value={formValues.password || ""}
                onChange={handleChange}
                helperText={
                  isEdit ? "Leave blank to keep current password" : ""
                }
                required={!isEdit}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton aria-label={showPassword ? "Hide password" : "Show password"} onClick={toggleShowPassword}>
                        {showPassword ? <VisibilityOff /> : <Visibility />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
            <div className="na-dept"><small>Department</small>
              <Select inputProps={{"aria-label":"Department"}}
                size="small"
                fullWidth
                name="department"
                value={formValues.department || ""}
                displayEmpty
                onChange={(e) => {
                  setFormValues((prev) => ({
                    ...prev,
                    department: e.target.value,
                    pages: [],
                  }));
                }}
              >
                <MenuItem value="" disabled>
                  Select department
                </MenuItem>
                <MenuItem value={"Designing"}>Designing</MenuItem>
                <MenuItem value={"Printing Manager"}>Printing Manager</MenuItem>
                <MenuItem value={"Flim Plate"}>Film Plate</MenuItem>
                <MenuItem value={"Planning"}>Planning</MenuItem>
                <MenuItem value={"Coating"}>Coating</MenuItem>
                <MenuItem value={"Printing"}>Printing</MenuItem>
                <MenuItem value={"Varnish"}>Varnish</MenuItem>
                <MenuItem value={"Fabrication"}>Fabrication</MenuItem>
                <MenuItem value={"Dispatch"}>Dispatch</MenuItem>
                <MenuItem value={"Stores"}>Stores</MenuItem>
              </Select>
            </div>
            <fieldset className="na-pages">
              <legend>Page access</legend>
              {!formValues.department && <small>Select a department to see its pages.</small>}
              {(pages[formValues.department] || []).map(val => (
                <label key={val}>
                  <Checkbox size="small" checked={formValues.pages.includes(val)}
                    onChange={e=>{
                      const checked = e.target.checked;
                      setFormValues(prev=>({...prev,pages:checked ? [...prev.pages,val] : prev.pages.filter(v=>v!==val)}));
                    }} />
                  {val === "Sheet Taken" ? "Sheet Store" : val}
                </label>
              ))}
            </fieldset>
          </div>
        </DialogContent>

        <DialogActions
          sx={{
            padding: "10px 18px 10px 10px",
            display: "flex",
            alignItems: "center",
            justifyContent: "end",
            columnGap: "15px",
          }}
        >
          <Button
            onClick={handleClose}
            variant="outlined"
            color="inherit"
            sx={{
              borderRadius: "8px",
            }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            variant="contained"
            color="primary"
            sx={{
              borderRadius: "8px",
            }}
          >
            {isEdit ? "Update" : "Save"}
          </Button>
        </DialogActions>
      </Dialog>
    );
  },
);

// Delete Confirmation Dialog
const DeleteConfirmationDialog = ({ open, onClose, onConfirm, user }) => {
  return (
    <Dialog className="na-dialog"
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{ sx: { borderRadius: "10px" } }}
    >
      <DialogTitle>
        <Typography sx={{ fontWeight: "bold", color: "#d32f2f" }}>
          Confirm Permanent Delete
        </Typography>
      </DialogTitle>
      <DialogContent>
        <Typography>
          Permanently delete the account for{" "}
          <strong>{user?.empName}</strong>?
        </Typography>
      </DialogContent>
      <DialogActions
        sx={{
          padding: "10px 18px 10px 10px",
          display: "flex",
          alignItems: "center",
          justifyContent: "end",
          columnGap: "15px",
        }}
      >
        <Button
          variant="outlined"
          color="inherit"
          onClick={onClose}
          sx={{
            borderRadius: "8px",
          }}
        >
          Cancel
        </Button>
        <Button
          onClick={onConfirm}
          variant="contained"
          color="error"
          sx={{
            borderRadius: "8px",
          }}
        >
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const pageConfig = {
  Designing: ["Dashboard", "Sheet Taken", "Sync With SO"],
  "Printing Manager": ["Dashboard", "Sheet Taken"],
  "Flim Plate": ["Dashboard", "Sheet Taken"],
  Planning: ["Dashboard", "Sync With SO", "Sheet Taken", "Machine Calendar", "Artwork"],
  Coating: ["Dashboard", "Sheet Taken"],
  Printing: ["Dashboard", "Sheet Taken"],
  Varnish: ["Dashboard", "Sheet Taken"],
  Fabrication: ["Dashboard", "Sheet Taken"],
  Dispatch: ["Dashboard", "Sheet Taken"],
  Stores: ["Dashboard", "Sheet Taken"],
};

// CreateUser Component
function CreateUser() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openDialog, setOpenDialog] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [activeTab, setActiveTab] = useState(0);

  const [deleteDialog, setDeleteDialog] = useState({
    open: false,
    user: null,
  });

  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success",
  });

  const [formValues, setFormValues] = useState({
    empID: "",
    empName: "",
    email: "",
    password: "",
    department: "",
    ipAddress: "",
    pages: [],
  });



  useEffect(() => {
    fetchUsers();
  }, []);

  // Separate users by status
  const activeUsers = useMemo(
    () => users.filter((user) => user.status === 1),
    [users],
  );

  const inactiveUsers = useMemo(
    () => users.filter((user) => user.status === 0),
    [users],
  );

  // Helper functions
  const showSnackbar = (message, severity = "success") => {
    setSnackbar({ open: true, message, severity });
  };

  // API functions
  const fetchUsers = async () => {
    setLoading(true);
    try {
      const response = await server.get("/user/all");
      setUsers(response.data.allUsers);
    } catch (error) {
      showSnackbar("Failed to fetch users", "error");
    } finally {
      setLoading(false);
    }
  };

  // Password visibility
  const toggleShowPassword = () => {
    setShowPassword(!showPassword);
  };

  // Tab change handler
  const handleTabChange = (event, newValue) => {
    setActiveTab(newValue);
  };

  // Dialog handlers
  const handleOpen = () => {
    setIsEdit(false);
    setFormValues({
      empID: "",
      empName: "",
      email: "",
      password: "",
      department: "",
      ipAddress: "",
      pages: [],
    });
    setShowPassword(false);
    setOpenDialog(true);
  };

  const handleClose = () => {
    setFormValues({
      empID: "",
      empName: "",
      email: "",
      password: "",
      department: "",
      ipAddress: "",
      pages: [],
    });
    setOpenDialog(false);
    setIsEdit(false);
    setShowPassword(false);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormValues((prev) => ({ ...prev, [name]: value }));
  };

  // Validation
  const validateForm = () => {
    if (formValues?.empID?.trim() === "") {
      showSnackbar("Employee ID is required", "error");
      return false;
    }

    if (formValues.empName?.trim() === "") {
      showSnackbar("Employee Name is required", "error");
      return false;
    }

    if (formValues.ipAddress?.trim() === "") {
      showSnackbar("Ip Address is required", "error");
      return false;
    }
    if (formValues?.email?.trim() === "") {
      showSnackbar("Email is required", "error");
      return false;
    }

    if (!isEdit && !formValues?.password) {
      showSnackbar("Password is required", "error");
      return false;
    }

    if (formValues?.department?.trim() === "") {
      showSnackbar("Department is required", "error");
      return false;
    }

    if (formValues?.pages?.length === 0) {
      showSnackbar("Pages is required", "error");
      return false;
    }

    return true;
  };

  // Save handler
  const handleSave = async () => {
    if (!validateForm()) return;

    try {
      if (isEdit) {
        const updateData = { ...formValues };
        if (!updateData.password) {
          delete updateData.password;
        }

        await server.put(`/user/${formValues?.userID}`, { updateData });
        showSnackbar("User updated successfully");
      } else {
        await server.post("/user/register", formValues);
        showSnackbar("User created successfully");
      }

      fetchUsers();
      handleClose();
    } catch (error) {
      console.error("Error saving user:", error);
      const errorMessage =
        error.response?.data?.message || "Failed to save user";
      showSnackbar(errorMessage, "error");
    }
  };

  // User actions
  const handleEdit = (user) => {
    setIsEdit(true);
    setFormValues({
      userID: user.userID,
      empID: user.empID || "",
      empName: user.empName || "",
      email: user.email || "",
      ipAddress: user.ipAddress || "",
      password: "",
      department: user.department || "",
      pages: user?.sidemenus?.split(",") || [],
    });
    setShowPassword(false);
    setOpenDialog(true);
  };

  // Direct status change handler
  const handleStatusChange = async (user, actionType) => {
    try {
      const endpoint =
        actionType === "activate"
          ? `/user/${user.userID}/activate`
          : `/user/${user.userID}/deactivate`;

      await server.put(endpoint);

      showSnackbar(
        `User ${
          actionType === "activate" ? "activated" : "deactivated"
        } successfully`,
      );
      fetchUsers();
    } catch (error) {
      console.error("Error changing user status:", error);
      showSnackbar("Failed to change user status", "error");
    }
  };

  // Delete handlers
  const handleDeleteClick = (user) => {
    setDeleteDialog({
      open: true,
      user,
    });
  };

  const handleDeleteConfirm = async () => {
    setDeleteDialog((prev) => ({ ...prev }));

    try {
      await server.delete(`/user/${deleteDialog.user.userID}`);
      showSnackbar("User deleted permanently");
      fetchUsers();
      handleDeleteClose();
    } catch (error) {
      console.error("Error deleting user:", error);
      showSnackbar("Failed to delete user", "error");
      setDeleteDialog((prev) => ({ ...prev }));
    }
  };

  const handleDeleteClose = () => {
    setDeleteDialog({
      open: false,
      user: null,
    });
  };

  // Active & Inactive Table Coloumns

  const getColumns = (userType) => [
    {
      id: 1,
      accessorKey: "empID",
      header: "Employee ID",
      size: 30,
    },
    {
      id: 2,
      accessorKey: "empName",
      header: "Name",
      size: 30,
    },
    {
      id: 3,
      accessorKey: "email",
      header: "Email",
      size: 30,
    },
    {
      id: 4,
      accessorKey: "department",
      header: "Department",
      size: 30,
    },
    {
      id: 5,
      accessorKey: "sidemenus",
      header: "Pages",
      Cell: ({cell}) => <div className="na-tags">{String(cell.getValue() || "").split(",").filter(Boolean).map(page=>
        <span key={page}>{page === "Sheet Taken" ? "Sheet Store" : page}</span>)}</div>,
      size: 30,
    },
    {
      id: 6,
      accessorKey: "actions",
      header: "Actions",
      enableSorting:false, enableColumnFilter:false, enableColumnActions:false,
      size: 30,
      Header: () => (
        <Box sx={{ textAlign: "center", width: "100%" }}>Actions</Box>
      ),
      Cell: ({ row }) => (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            columnGap: "10px",
          }}
        >
          <IconButton
            onClick={() => handleEdit(row.original)}
            color="primary"
            title="Edit User"
            size="small"
          >
            <EditIcon />
          </IconButton>

          {userType === "active" ? (
            <IconButton
              onClick={() => handleStatusChange(row.original, "deactivate")}
              color="warning"
              title="Deactivate User"
              size="small"
            >
              <PersonOffOutlined />
            </IconButton>
          ) : (
            <>
              <IconButton
                onClick={() => handleStatusChange(row.original, "activate")}
                color="success"
                title="Activate User"
                size="small"
              >
                <CheckCircleIcon />
              </IconButton>
              <IconButton
                onClick={() => handleDeleteClick(row.original)}
                color="error"
                title="Delete User Permanently"
                size="small"
              >
                <DeleteIcon />
              </IconButton>
            </>
          )}
        </Box>
      ),
    },
  ];

  // Snackbar close handler
  const handleSnackbarClose = () => {
    setSnackbar({ ...snackbar, open: false });
  };

  return (
    <Box>
      <AdminList title="User management" entity="user" onAdd={handleOpen}
        view={activeTab === 0 ? "Active" : "Inactive"} loading={loading}
        columns={getColumns(activeTab === 0 ? "active" : "inactive")}
        rows={activeTab === 0 ? activeUsers : inactiveUsers}>
        <Tabs value={activeTab} onChange={handleTabChange} aria-label="Account status">
          <Tab label={"Active (" + activeUsers.length + ")"} />
          <Tab label={"Inactive (" + inactiveUsers.length + ")"} />
        </Tabs>
      </AdminList>

      {/* User Dialog */}
      <UserDialog
        pages={pageConfig}
        isEdit={isEdit}
        handleSave={handleSave}
        formValues={formValues}
        openDialog={openDialog}
        handleClose={handleClose}
        showPassword={showPassword}
        handleChange={handleChange}
        setFormValues={setFormValues}
        toggleShowPassword={toggleShowPassword}
      />

      {/* Delete Confirmation Dialog */}
      <DeleteConfirmationDialog
        open={deleteDialog.open}
        onClose={handleDeleteClose}
        onConfirm={handleDeleteConfirm}
        user={deleteDialog.user}
      />

      {/* Snackbar for notifications */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={handleSnackbarClose}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert
          onClose={handleSnackbarClose}
          severity={snackbar.severity}
          sx={{ width: "100%" }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}

export default CreateUser;
