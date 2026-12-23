import { createTheme } from "@mui/material/styles";
import "./workspace.css";

export default createTheme({
  palette: {
    primary: { main: "#0072BC" },
    background: { default: "#F4F7FA" },
    text: { primary: "#152b42", secondary: "#54687c" },
    divider: "#dfe7ee",
  },
  shape: { borderRadius: 6 },
  typography: {
    fontFamily: "Inter, Arial, sans-serif",
    button: { textTransform: "none", fontWeight: 600 },
  },
  components: { MuiButton: { defaultProps: { disableElevation: true } } },
});
