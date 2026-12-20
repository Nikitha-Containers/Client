import { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { MaterialReactTable } from "material-react-table";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import DownloadIcon from "@mui/icons-material/Download";
import { Alert, Button, CircularProgress } from "@mui/material";
import sampleFile from "./sample.xlsx";
import server from "../../../../server/server";
import "./sheetStore.css";

function Uploadsheet() {
  const [fileName, setFileName] = useState("");
  const [loading, setLoading] = useState(true);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [uploadedData, setUploadedData] = useState([]);
  const [excelData, setExcelData] = useState([]);
  const fileInputRef = useRef(null);

  useEffect(() => {
    fetchStoreData();
  }, []);

  const fetchStoreData = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await server.get("/store/data");
      setExcelData(res.data.data);
    } catch (error) {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  const REQUIRED_COLUMNS = {
    "Doc No": "doc_no",
    "Doc Date": "doc_date",
    Size: "size",
    Location: "location",
    Quantity: "quantity",
    Price: "price",
    "Total Value": "total_value",
  };

  const validateAndTransformExcelData = (data) => {
    if (!data.length) {
      throw new Error("Excel file is empty");
    }

    const excelKeys = Object.keys(data[0]);
    const expectedKeys = Object.keys(REQUIRED_COLUMNS);

    const extraKeys = excelKeys.filter((key) => !expectedKeys.includes(key));

    if (extraKeys.length > 0) {
      throw new Error(`Invalid columns found: ${extraKeys.join(", ")}`);
    }

    const missingKeys = expectedKeys.filter((key) => !excelKeys.includes(key));

    if (missingKeys.length > 0) {
      throw new Error(`Missing required columns: ${missingKeys.join(", ")}`);
    }

    const documents = new Set();
    return data.map((row, rowIndex) => {
      const transformedRow = {};

      for (const excelKey of expectedKeys) {
        const value = row[excelKey];

        if (value === undefined || value === null || value === "") {
          throw new Error(
            `Empty value found in row ${rowIndex + 1}, column "${excelKey}"`,
          );
        }

        const normalizedKey = REQUIRED_COLUMNS[excelKey];

        transformedRow[normalizedKey] =
          excelKey === "Doc Date" ? excelDateToJSDate(value) : value;
      }

      const doc = Number(transformedRow.doc_no);
      if (!Number.isFinite(doc) || String(transformedRow.doc_no).trim() === "") {
        throw new Error("Invalid document number in Excel row " + (rowIndex + 2));
      }
      if (documents.has(doc)) throw new Error("Duplicate document number in this file: " + doc);
      documents.add(doc);
      if (!transformedRow.doc_date) throw new Error("Invalid document date in Excel row " + (rowIndex + 2));
      return transformedRow;
    });
  };

  const discard = () => {
    setFileName("");
    setUploadedData([]);
    setNotice(null);
  };

  const handleExcelUpload = async (file) => {
    if (!file || reading || saving) return;
    discard();
    setReading(true);
    fileInputRef.current.value = "";
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawData = XLSX.utils.sheet_to_json(sheet);
      const validated = validateAndTransformExcelData(rawData);
      setUploadedData(validated);
      setFileName(file.name);
    } catch (error) {
      setNotice({ severity: "error", message: error.message || "Cannot read this workbook." });
    } finally {
      setReading(false);
    }
  };

  const excelDateToJSDate = (value) => {
    let date;

    if (typeof value === "number") {
      date = new Date((value - 25569) * 86400 * 1000);
    } else {
      date = new Date(value);
    }

    if (isNaN(date.getTime())) return null;

    return date;
  };

  const downloadSample = () => {
    const link = document.createElement("a");
    link.href = sampleFile;
    link.download = "sample.xlsx";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export Excel Sheet
  const exportToExcel = () => {
    if (!excelData.length) {
      alert("No data to export");
      return;
    }

    const tableColumns = columns.map((col) => ({
      header: col.header,
      key: col.accessorKey,
    }));

    const tableData = excelData.map((row) => {
      const obj = {};
      tableColumns.forEach((col) => {
        let value = row[col.key];

        if (col.key === "doc_date" && value) {
          value = new Date(value)
            .toLocaleDateString("en-GB")
            .replaceAll("/", "-");
        }

        obj[col.header] = value ?? "";
      });
      return obj;
    });

    const worksheet = XLSX.utils.json_to_sheet(tableData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Table Data");

    const today = new Date().toLocaleDateString("en-GB").replaceAll("/", "-");

    XLSX.writeFile(workbook, `Store-Data-${today}.xlsx`);
  };

  // Handle Save Upload Files To DB
  const handleSaveDB = async () => {
    if (!uploadedData.length || saving || reading) return;
    setSaving(true);
    try {
      const res = await server.post("/store/save", { rows: uploadedData });
      discard();
      setNotice({severity:"success", message:res.data.message || "Sheets saved."});
      await fetchStoreData();
    } catch (error) {
      setNotice({severity:"error", message:error.response?.data?.message || "Could not save sheets."});
    } finally {
      setSaving(false);
    }
  };

  const formatDate = (value) => {
    if (!value) return "";
    const dateString = value?.$date || value;
    if (isNaN(new Date(dateString).getTime())) return "–";
    const [y, m, d] = new Date(dateString)
      .toISOString()
      .split("T")[0]
      .split("-");

    return `${d}/${m}/${y}`;
  };

  const columns = useMemo(
    () => [
      {
        id: 1,
        accessorKey: "doc_no",
        header: "Doc No",
        size: 30,
      },
      {
        id: 2,
        accessorKey: "doc_date",
        header: "Doc Date",
        size: 30,
        Cell: ({ cell }) => formatDate(cell.getValue()),
      },

      {
        id: 3,
        accessorKey: "size",
        header: "Size",
        size: 30,
      },
      {
        id: 4,
        accessorKey: "location",
        header: "Location",
        size: 30,
      },
      {
        id: 5,
        accessorKey: "quantity",
        header: "Quantity",
        size: 30,
      },
      {
        id: 6,
        accessorKey: "price",
        header: "Price",
        size: 30,
      },
      {
        id: 7,
        accessorKey: "total_value",
        header: "Total Value",
        size: 30,
      },
    ],
    [],
  );

  const preview = uploadedData.length > 0;
  const data = preview ? uploadedData : excelData;
  const blocked = reading || saving;

  return (
    <section className="ss-page">
      <header>
        <h1>Sheet store</h1>
        <Button startIcon={<DownloadIcon />} onClick={downloadSample}>Download sample</Button>
        <Button startIcon={<DownloadIcon />} variant="outlined" onClick={exportToExcel}
          disabled={!excelData.length || loading || blocked}>Export all saved rows</Button>
      </header>
      <div className="ss-import">
        <div>
          <b>{reading ? "Reading workbook…" : preview ? fileName : "Import Excel sheets"}</b>
          <p>{preview ? uploadedData.length + " rows ready for review. Save to add them to the store."
            : "Use the sample columns in the first worksheet of an .xls or .xlsx file."}</p>
        </div>
        <input type="file" hidden ref={fileInputRef} accept=".xls,.xlsx"
          onChange={e=>handleExcelUpload(e.target.files[0])} />
        {preview && <Button color="inherit" disabled={blocked} onClick={discard}>Discard</Button>}
        <Button variant={preview ? "outlined" : "contained"} disabled={blocked}
          startIcon={reading ? <CircularProgress size={16}/> : <CloudUploadIcon />}
          onClick={()=>fileInputRef.current.click()}>{preview ? "Replace file" : "Choose file"}</Button>
        {preview && <Button variant="contained" disabled={blocked} onClick={handleSaveDB}>
          {saving ? "Saving…" : "Save " + uploadedData.length + " rows"}
        </Button>}
      </div>
      {notice && <Alert severity={notice.severity} onClose={()=>setNotice(null)}>{notice.message}</Alert>}
      {loadError && <Alert severity="error" action={<Button onClick={fetchStoreData}>Retry</Button>}>Could not refresh saved sheets.</Alert>}
      <MaterialReactTable
        key={preview ? "preview" : "saved"} columns={columns} data={data}
        initialState={{ showGlobalFilter: true, density:"compact" }}
        state={{isLoading: !preview && loading}}
        enableStickyHeader
        mrtTheme={{baseBackgroundColor:"#fff"}}
        muiTablePaperProps={{className:"ss-table",elevation:0}}
        muiTableContainerProps={{sx:{maxHeight:"max(330px,calc(100dvh - 420px))"}}}
        muiSearchTextFieldProps={{placeholder:"Search sheets",size:"small",variant:"outlined"}}
        renderTopToolbarCustomActions={({table})=>
          <h2>{preview ? "Import preview" : "Saved sheets"} <small>{table.getFilteredRowModel().rows.length}</small></h2>}
      />
    </section>
  );
}

export default Uploadsheet;
