import { Button } from "@mui/material";
import Add from "@mui/icons-material/Add";
import { MaterialReactTable } from "material-react-table";
import "./admin.css";

export default function AdminList({
  title,
  entity,
  onAdd,
  rows,
  columns,
  loading,
  children,
  view,
}) {
  return (
    <section className="na-page">
      <header>
        <h1>{title}</h1>
        <Button variant="contained" onClick={onAdd} startIcon={<Add />}>
          Add {entity}
        </Button>
      </header>
      {children}
      <MaterialReactTable
        key={view}
        columns={columns}
        data={rows}
        state={{ isLoading: !!loading }}
        enableStickyHeader
        initialState={{ showGlobalFilter: true, density: "compact" }}
        mrtTheme={{ baseBackgroundColor: "#fff" }}
        muiTableBodyCellProps={({ column }) => ({
          "data-label": column.columnDef.header,
        })}
        muiTablePaperProps={{ className: "na-list", elevation: 0 }}
        muiTableContainerProps={{
          sx: { maxHeight: "max(330px,calc(100dvh - 365px))" },
        }}
        muiSearchTextFieldProps={{
          placeholder: "Search " + entity + "s",
          size: "small",
          variant: "outlined",
        }}
        renderTopToolbarCustomActions={({ table }) => (
          <h2>
            {view || "All"} {entity}s{" "}
            <small>{table.getFilteredRowModel().rows.length}</small>
          </h2>
        )}
      />
    </section>
  );
}
