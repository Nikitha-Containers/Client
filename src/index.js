import { ThemeProvider } from "@mui/material/styles";
import theme from "./home/theme";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import Mainlayouts from "./home/Mainlayouts";
import { Provider } from "react-redux";
import store from "./app/store";
import "react-toastify/dist/ReactToastify.css";

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <Provider store={store}>
    <BrowserRouter>
      <ThemeProvider theme={theme}>
        <Mainlayouts />
      </ThemeProvider>
    </BrowserRouter>
  </Provider>,
);
