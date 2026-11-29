import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { authApi } from "../../api/client";

const TOKEN_KEY = "creator_platform_token";
const ROLE_KEY = "creator_platform_role";

const getStoredToken = () => localStorage.getItem(TOKEN_KEY);
const getStoredRole = () => localStorage.getItem(ROLE_KEY);
const normalizeRole = (role) => {
  const upper = role?.toUpperCase();
  if (upper === "CREATOR") return "creator";
  if (upper === "ADMIN") return "admin";
  return "fan";
};
const toApiRole = (role) => (role?.toLowerCase() === "creator" ? "CREATOR" : "VIEWER");

export const signupUser = createAsyncThunk(
  "auth/signup",
  async ({ name, email, password, role }, thunkAPI) => {
    try {
      const response = await authApi.signup({
        name,
        email,
        password,
        role: toApiRole(role),
      });
      const payload = response.data?.data;
      const normalizedRole = normalizeRole(payload?.user?.role ?? role);
      return { token: payload?.token, user: { ...payload?.user, role: normalizedRole } };
    } catch (error) {
      return thunkAPI.rejectWithValue(
        error.response?.data?.message || "Signup failed. Please try again."
      );
    }
  }
);

export const loginUser = createAsyncThunk(
  "auth/login",
  async ({ email, password }, thunkAPI) => {
    try {
      const response = await authApi.login({ email, password });
      const payload = response.data?.data;
      const fallbackRole = getStoredRole() || "fan";
      return {
        token: payload?.token,
        user: { ...payload?.user, role: normalizeRole(payload?.user?.role || fallbackRole) },
      };
    } catch (error) {
      return thunkAPI.rejectWithValue(
        error.response?.data?.message || "Login failed. Please check your credentials."
      );
    }
  }
);

export const fetchCurrentUser = createAsyncThunk(
  "auth/fetchCurrentUser",
  async (_, thunkAPI) => {
    const state = thunkAPI.getState();
    const token = state.auth.token || getStoredToken();
    if (!token) {
      // No token at all = genuinely not logged in. Safe to clear.
      return thunkAPI.rejectWithValue({ message: "No token found", sessionInvalid: true });
    }
    try {
      const response = await authApi.me(token);
      const payload = response.data?.data;
      const fallbackRole = getStoredRole() || "fan";
      return {
        user: { ...payload?.user, role: normalizeRole(payload?.user?.role || fallbackRole) },
      };
    } catch (error) {
      const status = error.response?.status;
      // ONLY a real auth failure (401/403) means the session is dead. A
      // transport error (mobile blip, ngrok hiccup, timeout — no response) or a
      // 5xx must NOT log the user out, or onboarding/login appears to "not
      // navigate" because the session got wiped under a transient failure.
      const sessionInvalid = status === 401 || status === 403;
      return thunkAPI.rejectWithValue({
        message:
          error.response?.data?.message ||
          (sessionInvalid
            ? "Session expired. Please log in again."
            : "Couldn't reach the server. Please try again."),
        sessionInvalid,
      });
    }
  }
);

export const updateCurrentUser = createAsyncThunk(
  "auth/updateCurrentUser",
  async (payload, thunkAPI) => {
    const state = thunkAPI.getState();
    const token = state.auth.token;
    if (!token) return thunkAPI.rejectWithValue("Not authenticated");
    try {
      const response = await authApi.updateMe(token, payload);
      const updatedUser = response.data?.data?.user;
      const role = state.auth.user?.role || "fan";
      return { user: { ...updatedUser, role } };
    } catch (error) {
      return thunkAPI.rejectWithValue(
        error.response?.data?.message || "Failed to update account."
      );
    }
  }
);

const authSlice = createSlice({
  name: "auth",
  initialState: {
    token: getStoredToken(),
    user: null,
    loading: false,
    initialized: false,
    error: null,
  },
  reducers: {
    logout(state) {
      state.token = null;
      state.user = null;
      state.error = null;
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(ROLE_KEY);
    },
    clearAuthError(state) {
      state.error = null;
    },
    // App gave up retrying a transient session check (e.g. persistent offline).
    // Flip `initialized` so the app stops showing the loading gate, but keep the
    // token/user untouched so a later reload can still recover the session.
    sessionCheckExhausted(state) {
      state.initialized = true;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(signupUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(signupUser.fulfilled, (state, action) => {
        state.loading = false;
        state.token = action.payload.token;
        state.user = action.payload.user;
        localStorage.setItem(TOKEN_KEY, action.payload.token);
        localStorage.setItem(ROLE_KEY, action.payload.user.role || "fan");
      })
      .addCase(signupUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.token = action.payload.token;
        state.user = action.payload.user;
        localStorage.setItem(TOKEN_KEY, action.payload.token);
        localStorage.setItem(ROLE_KEY, action.payload.user.role || "fan");
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchCurrentUser.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchCurrentUser.fulfilled, (state, action) => {
        state.loading = false;
        state.initialized = true;
        state.user = action.payload.user;
        localStorage.setItem(ROLE_KEY, action.payload.user.role || "fan");
      })
      .addCase(fetchCurrentUser.rejected, (state, action) => {
        state.loading = false;
        if (action.payload?.sessionInvalid) {
          // Genuine auth failure (401/403) or no token: the session is dead.
          state.initialized = true;
          state.token = null;
          state.user = null;
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(ROLE_KEY);
        }
        // Transient network/5xx failure: keep token + user AND leave
        // `initialized` false so protected routes stay on the loading gate while
        // App retries — instead of wiping the session and bouncing to landing.
        // App.jsx flips `initialized` via sessionCheckExhausted once retries run out.
      })
      .addCase(updateCurrentUser.fulfilled, (state, action) => {
        state.user = action.payload.user;
      });
  },
});

export const { logout, clearAuthError, sessionCheckExhausted } = authSlice.actions;
export default authSlice.reducer;
