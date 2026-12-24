import { configureStore } from "@reduxjs/toolkit";
import EmployeeReducer from "../slices/Employee_Slice";

const store = configureStore({
  reducer: {
    EmployeeInfo: EmployeeReducer,
  },
});

export default store;
