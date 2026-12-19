import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  getSO: [],
  loading: true,
  error: null,
};

export const SO_Slice = createSlice({
  name: "getSO",
  initialState,
  reducers: {
    setSO: (state, { payload }) => {
      state.getSO = payload;
      state.loading = false;
      state.error = null;
    },
    patchSO: (state,{payload:{ids,rows}})=>{
      const changed=new Set(ids);
      const incoming=new Map(rows.map(row=>[row.unique_id,row]));
      state.getSO=state.getSO.flatMap(row=>{
        if(!changed.has(row.unique_id)) return [row];
        const updated=incoming.get(row.unique_id);
        incoming.delete(row.unique_id);
        return updated ? [updated] : [];
      }).concat([...incoming.values()]);
    },
    setSOError: (state, { payload }) => {
      state.loading = false;
      state.error = payload;
    },
    clearSOError: (state) => {
      state.error = null;
    },
    setSOLoading: (state) => {
      state.loading = true;
      state.error = null;
    },
  },
});

export const { patchSO, setSO, setSOError, clearSOError, setSOLoading } =
  SO_Slice.actions;

export default SO_Slice.reducer;
