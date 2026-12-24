import { useState } from "react";
import OrderTracking from "./OrderTracking";
import useDepartmentPage from "./useDepartmentPage";
import { Alert, Button, Tooltip, useMediaQuery } from "@mui/material";
import ListAlt from "@mui/icons-material/ListAlt";
import Schedule from "@mui/icons-material/Schedule";
import CheckCircleOutline from "@mui/icons-material/CheckCircleOutlined";
import Refresh from "@mui/icons-material/Refresh";
import {
  MaterialReactTable,
  MRT_GlobalFilterTextField as GlobalFilterTextField,
  MRT_ToggleFiltersButton as ToggleFiltersButton,
  MRT_ShowHideColumnsButton as ShowHideColumnsButton,
  MRT_ToggleFullScreenButton as ToggleFullScreenButton,
  MRT_ToggleDensePaddingButton as ToggleDensePaddingButton,
} from "material-react-table";
import "./dashboard.css";

const filters = [
  ["all", "All orders", ListAlt],
  ["pending", "Pending", Schedule],
  ["completed", "Completed", CheckCircleOutline],
];

function dateCell({ cell }) {
  const value = cell.getValue();
  const date = new Date(value?.$date || value);
  if (!value || isNaN(date)) return "–";
  return date.toISOString().slice(0, 10).split("-").reverse().join("-");
}

function Status({ row, table }) {
  const { getStatusText, getPendingReason } = table.options.meta;
  const status = getStatusText(row.original);
  const reason = status === "PENDING" && getPendingReason(row.original);
  return (
    <Tooltip title={reason || ""} arrow>
      <span className={"nd-tag nd-" + status} tabIndex={reason ? 0 : undefined}>
        {status.toLowerCase()}
      </span>
    </Tooltip>
  );
}

const columns = [
  {
    accessorKey: "saleorder_no",
    header: "SO No",
    size: 118,
    Cell: ({ row, table, cell }) => (
      <div>
        {cell.getValue()}
        <br />
        <Button
          size="small"
          sx={{ minWidth: 0, p: 0, textTransform: "none" }}
          aria-label={
            "Track SO " + cell.getValue() + " line " + row.original.item_line_no
          }
          onClick={(e) => {
            e.stopPropagation();
            table.options.meta.track(row.original);
          }}
        >
          Track
        </Button>
      </div>
    ),
  },
  { accessorKey: "customer_name", header: "Customer", size: 210 },
  { accessorKey: "item_description", header: "Size", size: 135 },
  {
    accessorKey: "item_quantity",
    header: "Quantity",
    size: 105,
    muiTableBodyCellProps: { align: "right" },
    muiTableHeadCellProps: { align: "right" },
  },
  { accessorKey: "posting_date", header: "SO Date", Cell: dateCell, size: 125 },
  {
    id: "start",
    accessorKey: "posting_date",
    header: "Start date",
    Cell: dateCell,
    size: 125,
  },
  { accessorKey: "due_date", header: "End date", Cell: dateCell, size: 125 },
  {
    id: "status",
    header: "Status",
    Cell: Status,
    size: 116,
    enableSorting: false,
    enableColumnFilter: false,
  },
];

// Keep the order number, status and customer together on narrow screens.
const mobileColumns = [
  { ...columns[0], size: 92 },
  { ...columns[7], size: 101 },
  { ...columns[1], size: 148 },
  ...columns.slice(2, 7),
];

function Toolbar({ table }) {
  return (
    <div className="nd-toolbar">
      <strong>
        Sales orders <small aria-live="polite">{table.options.rowCount}</small>
      </strong>
      <GlobalFilterTextField table={table} />
      <div>
        <ToggleFiltersButton table={table} />
        <ShowHideColumnsButton table={table} />
        <ToggleDensePaddingButton table={table} />
        <ToggleFullScreenButton table={table} />
      </div>
    </div>
  );
}

const getStatusText = (row) =>
  ["NEW", "PENDING", "COMPLETED"][row.stageStatus] || "NEW";
const getPendingReason = (row) => row.pendingReason;

export default function DepartmentDashboard({ title, editor }) {
  const {
    page,
    selected,
    onSelect,
    onOpen,
    loading,
    error,
    reload,
    state,
    controls,
  } = useDepartmentPage(editor);
  const { rows: data, counts, total } = page;
  const [tracking, track] = useState(null);
  const mobile = useMediaQuery("(max-width:700px)");
  return (
    <section className="nd-page">
      <div className="nd-head">
        <h1>{title} dashboard</h1>
        <Button
          startIcon={<Refresh />}
          disabled={loading}
          onClick={reload}
          variant="outlined"
        >
          Refresh
        </Button>
      </div>
      {error && (
        <Alert severity="error">
          Could not refresh orders. Use Refresh to try again.
        </Alert>
      )}
      <div className="nd-summary" role="group" aria-label="Filter by status">
        {filters.map(([id, label, Icon]) => (
          <button
            key={id}
            className={"nd-card nd-" + id}
            onClick={() => onSelect(id)}
            aria-pressed={selected === id}
          >
            <span>{label}</span>
            <b>
              {(loading || error) && !counts.all
                ? "–"
                : counts[id].toLocaleString("en-IN")}
            </b>
            <Icon />
          </button>
        ))}
      </div>
      {tracking && <OrderTracking order={tracking} close={() => track(null)} />}
      <MaterialReactTable
        columns={mobile ? mobileColumns : columns}
        data={data}
        meta={{ getStatusText, getPendingReason, track }}
        manualPagination
        manualSorting
        manualFiltering
        autoResetPageIndex={false}
        enableMultiSort={false}
        rowCount={total}
        getRowId={(row) => row.unique_id}
        muiPaginationProps={{ rowsPerPageOptions: [10, 25, 50, 100] }}
        muiFilterTextFieldProps={{ inputProps: { maxLength: 120 } }}
        {...controls}
        enableStickyHeader
        initialState={{ showGlobalFilter: true, density: "compact" }}
        mrtTheme={{ baseBackgroundColor: "#ffffff" }}
        state={{
          ...state,
          isLoading: loading && !counts.all,
          showProgressBars: loading,
        }}
        renderTopToolbar={Toolbar}
        muiSearchTextFieldProps={{
          placeholder: "Search orders",
          inputProps: { maxLength: 120 },
          size: "small",
          variant: "outlined",
        }}
        muiTablePaperProps={{ elevation: 0, className: "nd-table" }}
        muiTableContainerProps={({ table }) => ({
          sx: {
            maxHeight: table.getState().isFullScreen
              ? "calc(100dvh - 150px)"
              : "max(310px, calc(100dvh - 425px))",
          },
        })}
        muiTableBodyRowProps={({ row }) => ({
          tabIndex: 0,
          onClick: () => onOpen(row),
          onKeyDown: (e) => {
            if (e.key === "Enter" && e.target === e.currentTarget) onOpen(row);
          },
        })}
        localization={{
          noRecordsToDisplay: error
            ? "Orders unavailable"
            : "No orders in this view",
          noResultsFound: "No matches. Try a different search or filter.",
        }}
      />
    </section>
  );
}
