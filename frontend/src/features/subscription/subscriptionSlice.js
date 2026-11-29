import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { subscriptionApi } from "../../api/client";

// Platform-wide subscription state. `isActive` is the single flag the UI trusts
// to unlock premium content/features. Purchase/renewal goes through the shared
// gateway flow (subscribe → redirect → /payment/verify activates on return).

export const fetchSubscription = createAsyncThunk(
  "subscription/fetch",
  async (_, thunkAPI) => {
    const token = thunkAPI.getState().auth.token;
    if (!token) return thunkAPI.rejectWithValue("Not authenticated");
    try {
      const { data } = await subscriptionApi.me(token);
      return data.data; // { isActive, status, planKey, currentPeriodEnd, ... }
    } catch (error) {
      return thunkAPI.rejectWithValue(
        error.response?.data?.message || "Failed to load subscription",
      );
    }
  },
);

export const fetchPlans = createAsyncThunk(
  "subscription/plans",
  async (_, thunkAPI) => {
    const token = thunkAPI.getState().auth.token;
    if (!token) return thunkAPI.rejectWithValue("Not authenticated");
    try {
      const { data } = await subscriptionApi.plans(token);
      return data.data.plans;
    } catch (error) {
      return thunkAPI.rejectWithValue(
        error.response?.data?.message || "Failed to load plans",
      );
    }
  },
);

// Start a subscription purchase: create a gateway order. Resolves to
// { paymentUrl, orderId, planKey, amount, periodDays } — the caller stashes the
// orderId and redirects to paymentUrl.
export const startSubscription = createAsyncThunk(
  "subscription/start",
  async ({ planKey, mobile }, thunkAPI) => {
    const token = thunkAPI.getState().auth.token;
    if (!token) return thunkAPI.rejectWithValue("Not authenticated");
    try {
      const { data } = await subscriptionApi.subscribe(token, { planKey, mobile });
      return data.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(
        error.response?.data?.message || "Could not start subscription",
      );
    }
  },
);

export const cancelSubscription = createAsyncThunk(
  "subscription/cancel",
  async (_, thunkAPI) => {
    const token = thunkAPI.getState().auth.token;
    if (!token) return thunkAPI.rejectWithValue("Not authenticated");
    try {
      const { data } = await subscriptionApi.cancel(token);
      return data.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(
        error.response?.data?.message || "Could not cancel subscription",
      );
    }
  },
);

const subscriptionSlice = createSlice({
  name: "subscription",
  initialState: {
    isActive: false,
    status: "NONE", // NONE | ACTIVE | EXPIRED | CANCELLED
    planKey: null,
    currentPeriodEnd: null,
    plans: [],
    loaded: false, // becomes true after the first fetch resolves either way
    starting: false, // a purchase is being created
    error: null,
  },
  reducers: {
    subscriptionReset(state) {
      state.isActive = false;
      state.status = "NONE";
      state.planKey = null;
      state.currentPeriodEnd = null;
      state.loaded = false;
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    const applyStatus = (state, payload) => {
      if (!payload) return;
      state.isActive = !!payload.isActive;
      state.status = payload.status ?? "NONE";
      state.planKey = payload.planKey ?? null;
      state.currentPeriodEnd = payload.currentPeriodEnd ?? null;
    };

    builder
      .addCase(fetchSubscription.fulfilled, (state, action) => {
        applyStatus(state, action.payload);
        state.loaded = true;
      })
      .addCase(fetchSubscription.rejected, (state) => {
        state.loaded = true;
      })
      .addCase(fetchPlans.fulfilled, (state, action) => {
        state.plans = action.payload || [];
      })
      .addCase(startSubscription.pending, (state) => {
        state.starting = true;
        state.error = null;
      })
      .addCase(startSubscription.fulfilled, (state) => {
        state.starting = false;
      })
      .addCase(startSubscription.rejected, (state, action) => {
        state.starting = false;
        state.error = action.payload;
      })
      .addCase(cancelSubscription.fulfilled, (state, action) => {
        applyStatus(state, action.payload);
      });
  },
});

export const { subscriptionReset } = subscriptionSlice.actions;
export default subscriptionSlice.reducer;
