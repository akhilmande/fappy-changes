import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { followApi } from "../../api/client";

// Follow state lives in redux (not per-component) because the same creator can
// appear on several surfaces at once — a feed card, the profile header, the
// Following page. One shared source of truth means tapping Follow anywhere
// updates every button for that creator immediately.
//
// `followingIds` is the set of creator ids the signed-in user follows, kept as
// an array so redux stays serialisable; `followerCounts` caches the counter per
// creator so a header can render before its own fetch lands.

// Load the id list once (usually on app start) so buttons render correctly.
export const fetchFollowingIds = createAsyncThunk(
  "follow/fetchIds",
  async (_, thunkAPI) => {
    const token = thunkAPI.getState().auth.token;
    if (!token) return thunkAPI.rejectWithValue("Not authenticated");
    try {
      const { data } = await followApi.followingIds(token);
      return data.data.creatorUserIds || [];
    } catch (error) {
      return thunkAPI.rejectWithValue(
        error.response?.data?.message || "Failed to load follows",
      );
    }
  },
);

// Follow / unfollow. Both server calls are idempotent, so a double tap or a
// retry can never corrupt the count — we always take the server's numbers.
export const toggleFollow = createAsyncThunk(
  "follow/toggle",
  async ({ creatorUserId, next }, thunkAPI) => {
    const token = thunkAPI.getState().auth.token;
    if (!token) return thunkAPI.rejectWithValue("Not authenticated");
    try {
      const { data } = next
        ? await followApi.follow(token, creatorUserId)
        : await followApi.unfollow(token, creatorUserId);
      return data.data; // { creatorUserId, followerCount, following }
    } catch (error) {
      return thunkAPI.rejectWithValue({
        creatorUserId,
        message: error.response?.data?.message || "Could not update follow",
      });
    }
  },
);

export const fetchFollowStatus = createAsyncThunk(
  "follow/status",
  async (creatorUserId, thunkAPI) => {
    const token = thunkAPI.getState().auth.token;
    if (!token) return thunkAPI.rejectWithValue("Not authenticated");
    try {
      const { data } = await followApi.status(token, creatorUserId);
      return data.data;
    } catch (error) {
      return thunkAPI.rejectWithValue(
        error.response?.data?.message || "Failed to load follow status",
      );
    }
  },
);

const addId = (state, id) => {
  if (!state.followingIds.includes(id)) state.followingIds.push(id);
};
const removeId = (state, id) => {
  state.followingIds = state.followingIds.filter((x) => x !== id);
};

const followSlice = createSlice({
  name: "follow",
  initialState: {
    followingIds: [],
    followerCounts: {}, // creatorUserId -> follower count
    pending: {}, // creatorUserId -> true while a toggle is in flight
    loaded: false,
    error: null,
  },
  reducers: {
    // Seed from data that arrived with something else (a post's
    // `followingCreator`, a profile's `following`) so buttons don't flicker
    // while fetchFollowingIds is still in the air.
    followStateSeeded(state, action) {
      const { creatorUserId, following, followerCount } = action.payload || {};
      if (!creatorUserId) return;
      if (following === true) addId(state, creatorUserId);
      if (following === false) removeId(state, creatorUserId);
      if (Number.isFinite(followerCount)) state.followerCounts[creatorUserId] = followerCount;
    },
    // Someone followed the signed-in creator (socket event) — bump our own count.
    followerCountSet(state, action) {
      const { creatorUserId, followerCount } = action.payload || {};
      if (creatorUserId && Number.isFinite(followerCount)) {
        state.followerCounts[creatorUserId] = followerCount;
      }
    },
    followReset(state) {
      state.followingIds = [];
      state.followerCounts = {};
      state.pending = {};
      state.loaded = false;
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchFollowingIds.fulfilled, (state, action) => {
        state.followingIds = action.payload;
        state.loaded = true;
      })
      .addCase(fetchFollowingIds.rejected, (state) => {
        state.loaded = true;
      })
      // Optimistic: flip immediately, then reconcile with the server's answer.
      .addCase(toggleFollow.pending, (state, action) => {
        const { creatorUserId, next } = action.meta.arg;
        state.pending[creatorUserId] = true;
        state.error = null;
        if (next) addId(state, creatorUserId);
        else removeId(state, creatorUserId);
      })
      .addCase(toggleFollow.fulfilled, (state, action) => {
        const { creatorUserId, following, followerCount } = action.payload;
        delete state.pending[creatorUserId];
        if (following) addId(state, creatorUserId);
        else removeId(state, creatorUserId);
        state.followerCounts[creatorUserId] = followerCount;
      })
      .addCase(toggleFollow.rejected, (state, action) => {
        const { creatorUserId, next } = action.meta.arg;
        delete state.pending[creatorUserId];
        // Roll the optimistic flip back — the server said no.
        if (next) removeId(state, creatorUserId);
        else addId(state, creatorUserId);
        state.error = action.payload?.message || "Could not update follow";
      })
      .addCase(fetchFollowStatus.fulfilled, (state, action) => {
        const { creatorUserId, following, followerCount } = action.payload || {};
        if (!creatorUserId) return;
        if (following) addId(state, creatorUserId);
        else removeId(state, creatorUserId);
        state.followerCounts[creatorUserId] = followerCount;
      });
  },
});

export const { followStateSeeded, followerCountSet, followReset } = followSlice.actions;

// Selectors — components should read through these, not poke at the shape.
export const selectIsFollowing = (creatorUserId) => (state) =>
  state.follow.followingIds.includes(creatorUserId);
export const selectFollowPending = (creatorUserId) => (state) =>
  !!state.follow.pending[creatorUserId];
export const selectFollowerCount = (creatorUserId) => (state) =>
  state.follow.followerCounts[creatorUserId];

export default followSlice.reducer;
