import { createSlice, nanoid } from "@reduxjs/toolkit";

// Lightweight, dependency-free toast queue. Any code can surface a transient
// notification by dispatching `toastShown({ type, message })`; the <Toaster />
// component renders the queue and auto-dismisses each entry.

const toastSlice = createSlice({
  name: "toast",
  initialState: { items: [] },
  reducers: {
    toastShown: {
      reducer(state, action) {
        // Collapse exact duplicates already on screen so a repeated error
        // (e.g. retrying a call) doesn't stack identical toasts.
        const exists = state.items.some(
          (t) => t.message === action.payload.message && t.type === action.payload.type
        );
        if (!exists) state.items.push(action.payload);
      },
      prepare({ type = "info", message }) {
        return { payload: { id: nanoid(), type, message } };
      },
    },
    toastDismissed(state, action) {
      state.items = state.items.filter((t) => t.id !== action.payload);
    },
  },
});

export const { toastShown, toastDismissed } = toastSlice.actions;
export default toastSlice.reducer;
