import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { walletApi, paymentApi } from "../../api/client";

// Prepaid wallet balance (whole "points"). Funds 1:1 calls; the server debits
// it one minute at a time and pushes `wallet:update` over the socket, which the
// useSocket hook feeds into `balanceSet` so the badge stays live during a call.

export const fetchWallet = createAsyncThunk("wallet/fetch", async (_, thunkAPI) => {
  const token = thunkAPI.getState().auth.token;
  if (!token) return thunkAPI.rejectWithValue("Not authenticated");
  try {
    const { data } = await walletApi.get(token);
    return data.data.balance;
  } catch (error) {
    return thunkAPI.rejectWithValue(error.response?.data?.message || "Failed to load wallet");
  }
});

export const topUpWallet = createAsyncThunk("wallet/topup", async (amount, thunkAPI) => {
  const token = thunkAPI.getState().auth.token;
  if (!token) return thunkAPI.rejectWithValue("Not authenticated");
  try {
    const { data } = await walletApi.topup(token, amount);
    return data.data.balance;
  } catch (error) {
    return thunkAPI.rejectWithValue(error.response?.data?.message || "Top-up failed");
  }
});

// Start a real-money top-up: create a gateway order. Resolves to
// { paymentUrl, orderId, points, amount } — the caller redirects to paymentUrl.
export const startTopUpPayment = createAsyncThunk(
  "wallet/startPayment",
  async ({ points, mobile }, thunkAPI) => {
    const token = thunkAPI.getState().auth.token;
    if (!token) return thunkAPI.rejectWithValue("Not authenticated");
    try {
      const { data } = await paymentApi.create(token, { points, mobile });
      return data.data; // { paymentUrl, orderId, points, amount }
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Could not start payment");
    }
  },
);

// After the gateway redirect, confirm the order and (on success) get the new
// balance. Resolves to { status, credited, balance, points }.
export const verifyTopUpPayment = createAsyncThunk(
  "wallet/verifyPayment",
  async (orderId, thunkAPI) => {
    const token = thunkAPI.getState().auth.token;
    if (!token) return thunkAPI.rejectWithValue("Not authenticated");
    try {
      const { data } = await paymentApi.verify(token, orderId);
      return data.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(error.response?.data?.message || "Payment verification failed");
    }
  },
);

const walletSlice = createSlice({
  name: "wallet",
  initialState: {
    balance: 0,
    loading: false,
    lowBalance: false, // set when the server warns the next minute is unaffordable
    error: null,
  },
  reducers: {
    // Live balance push from the billing ticker (socket `wallet:update`).
    balanceSet(state, action) {
      state.balance = action.payload;
      if (action.payload > 0) state.lowBalance = false;
    },
    lowBalanceFlagged(state, action) {
      state.lowBalance = true;
      if (typeof action.payload === "number") state.balance = action.payload;
    },
    walletReset(state) {
      state.balance = 0;
      state.lowBalance = false;
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchWallet.fulfilled, (state, action) => {
        state.balance = action.payload;
      })
      .addCase(topUpWallet.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(topUpWallet.fulfilled, (state, action) => {
        state.loading = false;
        state.balance = action.payload;
        state.lowBalance = false;
      })
      .addCase(topUpWallet.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Gateway top-up confirmation — refresh the live balance when credited.
      .addCase(verifyTopUpPayment.fulfilled, (state, action) => {
        if (typeof action.payload?.balance === "number") {
          state.balance = action.payload.balance;
          state.lowBalance = false;
        }
      });
  },
});

export const { balanceSet, lowBalanceFlagged, walletReset } = walletSlice.actions;
export default walletSlice.reducer;
