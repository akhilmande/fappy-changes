import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { viewerApi, callsApi, usersApi } from "../api/client";
import { getSocket } from "../services/socket";
import { fetchCurrentUser } from "../features/auth/authSlice";
import { validateAvatarFile, AVATAR_ACCEPT } from "../utils/avatarFile";
import { getCurrentLocation } from "../utils/geolocation";
import AvatarUploadPreview from "../components/AvatarUploadPreview";
const COUNTRY_NAMES = (() => {
  try {
    const display = new Intl.DisplayNames(["en"], { type: "region" });
    return Intl.supportedValuesOf("region")
      .filter((code) => /^[A-Z]{2}$/.test(code))
      .map((code) => {
        try {
          return display.of(code);
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return ["Afghanistan", "Argentina", "Australia", "Bangladesh", "Bhutan", "Brazil", "Cambodia", "Canada", "China", "Denmark", "Finland", "France", "Germany", "Greece", "Hong Kong", "Iceland", "India", "Indonesia", "Ireland", "Italy", "Japan", "Laos", "Macau", "Malaysia", "Maldives", "Mexico", "Mongolia", "Myanmar", "Nepal", "New Zealand", "Norway", "Pakistan", "Philippines", "Portugal", "Russia", "Singapore", "South Africa", "South Korea", "Spain", "Sri Lanka", "Sweden", "Taiwan", "Thailand", "United Kingdom", "United States", "Vietnam"];
  }
})();
function FanDashboard() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user, token } = useSelector((state) => state.auth);
  const [profile, setProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState({
    displayName: "",
    bio: "",
    dateOfBirth: "",
    country: "",
    genderPreference: "",
  });
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [coords, setCoords] = useState(null);
  const [locStatus, setLocStatus] = useState("");
  const [detectingLocation, setDetectingLocation] = useState(false);

  const [callHistory, setCallHistory] = useState([]);
  const activeCall = useSelector((state) => state.calls.activeCall);
  const prevActiveCallRef = useRef(null);
  const needsOnboarding = useMemo(() => !profile, [profile]);

  useEffect(() => {
    if (!avatarFile) {
      setAvatarPreview(null);
      return;
    }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  useEffect(() => {
    const loadProfile = async () => {
      if (!token) return;
      setLoadingProfile(true);
      setError("");
      setLoadError("");
      try {
        const response = await viewerApi.me(token);
        setProfile(response.data?.data || null);
      } catch (apiError) {
        if (apiError.response?.status === 404) {
          // 404 = genuinely no profile yet → onboarding is correct.
          setProfile(null);
        } else {
          // Any other failure is NOT "not onboarded" — show a retry instead of
          // wrongly dropping the user back onto the onboarding page.
          setLoadError(
            apiError.response?.data?.message ||
              "Couldn't load your profile. Check your connection and retry."
          );
        }
      } finally {
        setLoadingProfile(false);
      }
    };

    loadProfile();
  }, [token]);

  const refreshCallHistory = useCallback(async () => {
    if (!token) return;
    try {
      const { data } = await callsApi.history(token, { limit: 50 });
      setCallHistory(data.data?.calls || []);
    } catch (err) {
      console.error("Failed to load call history", err);
    }
  }, [token]);

  // Initial load once onboarded.
  useEffect(() => {
    if (!token || !profile?.isOnboarded) return;
    refreshCallHistory();
  }, [token, profile, refreshCallHistory]);

  // Live refresh #1: when a call we were in ends (activeCall goes set → null),
  // re-fetch so the new entry appears without a page reload. This covers BOTH
  // participants of an ended call (the hang-up dispatches activeCallEnded).
  useEffect(() => {
    if (prevActiveCallRef.current && !activeCall) {
      refreshCallHistory();
    }
    prevActiveCallRef.current = activeCall;
  }, [activeCall, refreshCallHistory]);

  // Live refresh #2: terminal call signals that don't go through activeCall
  // (rejected / cancelled / the peer hanging up). The server has already
  // persisted the final status before emitting these.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;
    const onCallConcluded = () => refreshCallHistory();
    socket.on("call:ended", onCallConcluded);
    socket.on("call:rejected", onCallConcluded);
    socket.on("call:cancelled", onCallConcluded);
    return () => {
      socket.off("call:ended", onCallConcluded);
      socket.off("call:rejected", onCallConcluded);
      socket.off("call:cancelled", onCallConcluded);
    };
  }, [refreshCallHistory]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleAvatarFileChange = (event) => {
    const file = event.target.files?.[0] || null;
    setAvatarFile(file);
    if (file) {
      const msg = validateAvatarFile(file);
      setError(msg || "");
    }
  };

  const handleDetectLocation = async () => {
    setDetectingLocation(true);
    setLocStatus("");
    try {
      const location = await getCurrentLocation();
      setCoords(location);
      setLocStatus("Location detected ✓ — we'll show nearby creators first.");
    } catch (err) {
      setCoords(null);
      setLocStatus(err.message);
    } finally {
      setDetectingLocation(false);
    }
  };

  const handleOnboard = async (event) => {
    event.preventDefault();
    if (!token) {
      setError("Your session has expired. Please log in again.");
      return;
    }

    // Explicit validation so a missing field shows a clear message instead of
    // the browser silently refusing to submit (easy to miss on mobile).
    if (!form.displayName || form.displayName.trim().length < 2) {
      setError("Please enter a display name.");
      return;
    }
    if (!form.dateOfBirth) {
      setError("Please enter your date of birth.");
      return;
    }
    if (!form.country || form.country.trim().length < 2) {
      setError("Please enter your country.");
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      if (avatarFile) {
        const msg = validateAvatarFile(avatarFile);
        if (msg) {
          setError(msg);
          return;
        }
        await usersApi.uploadAvatar(token, avatarFile);
        // Refresh the cached user for the new avatar URL, but DON'T await/unwrap:
        // a transient failure here must not throw into the catch or block the
        // onboarding navigation below. It's a non-critical cache refresh.
        dispatch(fetchCurrentUser());
      }

      const payload = {
        ...form,
        // Empty select = "Any" → send null so the backend skips gender filtering.
        genderPreference: form.genderPreference || null,
        dateOfBirth: new Date(form.dateOfBirth).toISOString(),
        ...(coords
          ? { latitude: coords.latitude, longitude: coords.longitude }
          : {}),
      };
      const response = await viewerApi.onboard(token, payload);
      let newProfile = response?.data?.data || null;
      // Resilience: if the onboard response didn't carry the profile for any
      // reason, re-fetch it. The ONLY thing that decides whether we leave the
      // onboarding screen is "does a profile exist now" — not the response shape.
      if (!newProfile) {
        const me = await viewerApi.me(token).catch(() => null);
        newProfile = me?.data?.data || null;
      }
      setSuccess("Profile updated successfully!");
      setProfile(newProfile);
      navigate("/fan/profile");
    } catch (apiError) {
      // The onboard call errored — but the profile may already exist (409, or a
      // client-side timeout after the server actually succeeded). Verify before
      // showing a failure: if the profile is there, just proceed.
      const me = await viewerApi.me(token).catch(() => null);
      const existing = me?.data?.data || null;
      if (existing) {
        setSuccess("Profile updated successfully!");
        setProfile(existing);
        navigate("/fan/profile");
        return;
      }
      setError(apiError.response?.data?.message || "Failed to onboard viewer profile.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingProfile) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-3 border-purple-500/20 border-t-purple-500 rounded-full animate-spin" />
          <p className="text-sm text-[var(--muted-text)] font-medium">Loading viewer profile...</p>
        </div>
      </div>
    );
  }

  // Profile fetch failed (not a 404). Don't fall through to onboarding — that
  // would wrongly imply the user isn't onboarded. Offer a retry instead.
  if (loadError) {
    return (
      <div className="max-w-md mx-auto my-12 p-6 rounded-2xl border border-red-500/30 bg-[var(--surface-card)] shadow-xl text-center">
        <h2 className="text-xl font-bold text-[var(--text-primary)] mb-2">Could Not Load Profile</h2>
        <p className="text-sm text-red-400 mb-6">{loadError}</p>
        <button
          type="button"
          className="px-5 py-2.5 rounded-xl font-semibold text-sm bg-purple-600 hover:bg-purple-500 text-white transition shadow-md shadow-purple-600/20"
          onClick={() => window.location.reload()}
        >
          Retry Connection
        </button>
      </div>
    );
  }

  if (needsOnboarding) {
    return (
      <div className="max-w-xl mx-auto my-8 p-6 sm:p-8 rounded-3xl border border-[var(--border-main)] bg-[var(--surface-card)] shadow-2xl shadow-purple-950/10">
        <div className="text-center mb-6">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-purple-500/15 border border-purple-500/30 text-purple-400 flex items-center justify-center text-xl mb-3 shadow-inner">
            👋
          </div>
          <h2 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            Welcome, {user?.name || "Fan"}!
          </h2>
          <p className="text-xs sm:text-sm text-[var(--muted-text)] mt-1 max-w-md mx-auto">
            Complete your viewer profile to personalize your creator feed, join live broadcasts, and enjoy private 1-on-1 sessions.
          </p>
        </div>

        {error && (
          <div className="p-3.5 mb-5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs sm:text-sm">
            {error}
          </div>
        )}
        {success && (
          <div className="p-3.5 mb-5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs sm:text-sm">
            {success}
          </div>
        )}

        <form onSubmit={handleOnboard} className="space-y-4" noValidate>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5">
              Display Name *
            </label>
            <input
              name="displayName"
              value={form.displayName}
              onChange={handleChange}
              minLength={2}
              maxLength={50}
              placeholder="e.g. Alex"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] focus:outline-none focus:border-purple-500 transition"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5">
              Bio <span className="text-[var(--muted-text)] font-normal">(optional)</span>
            </label>
            <textarea
              name="bio"
              value={form.bio}
              onChange={handleChange}
              maxLength={300}
              rows={3}
              placeholder="Tell creators a little about your interests..."
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] focus:outline-none focus:border-purple-500 transition"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5">
                Date of Birth *
              </label>
              <input
                name="dateOfBirth"
                type="date"
                value={form.dateOfBirth}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] focus:outline-none focus:border-purple-500 transition"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5">
                Country *
              </label>
              {/*<input
                name="country"
                value={form.country}
                onChange={handleChange}
                minLength={2}
                maxLength={50}
                placeholder="e.g. India"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] focus:outline-none focus:border-purple-500 transition"
                required
              />*/}
              <select
                name="country"
                value={form.country}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] focus:outline-none focus:border-purple-500 transition"
              >
                <option value="">Select Country</option>
                {COUNTRY_NAMES.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5">
              Preferred Creator Gender
            </label>
            <select
              name="genderPreference"
              value={form.genderPreference}
              onChange={handleChange}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] focus:outline-none focus:border-purple-500 transition"
            >
              <option value="">Any gender (All creators)</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div className="p-4 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-[var(--text-primary)] block">
                  Location Discovery
                </span>
                <span className="text-[11px] text-[var(--muted-text)]">
                  Optional — prioritizes nearby creators
                </span>
              </div>
              <button
                type="button"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--surface-card)] hover:bg-[var(--surface-input)] border border-[var(--border-main)] text-[var(--text-primary)] transition disabled:opacity-50"
                onClick={handleDetectLocation}
                disabled={detectingLocation}
              >
                {detectingLocation ? "Detecting…" : coords ? "Updated ✓" : "Use GPS"}
              </button>
            </div>
            {locStatus && <span className="text-[11px] text-purple-400">{locStatus}</span>}
          </div>

          <button
            type="submit"
            className="w-full py-3 px-4 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-lg shadow-purple-600/25 transition-all mt-4 cursor-pointer disabled:opacity-50"
            disabled={submitting}
          >
            {submitting ? "Saving Profile..." : "Complete Profile & Explore"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="w-full py-2">
      <Outlet context={{ profile, setProfile, stats: { callHistory } }} />
    </div>
  );
}

export default FanDashboard;
