import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate, Outlet, NavLink } from "react-router-dom";
import { creatorApi, availabilityApi, callsApi, usersApi } from "../api/client";
import { getSocket } from "../services/socket";
import { logout, fetchCurrentUser } from "../features/auth/authSlice";
import { validateAvatarFile, AVATAR_ACCEPT } from "../utils/avatarFile";
import { getCurrentLocation } from "../utils/geolocation";
import { totalCallPoints } from "../utils/billing";
import AvatarUploadPreview from "../components/AvatarUploadPreview";
import LiveStreamBroadcast from "../components/calls/LiveStreamBroadcast";

function CreatorDashboard() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user, token } = useSelector((state) => state.auth);
  const [profile, setProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState({
    bio: "",
    ratePerMinute: "",
    dateOfBirth: "",
    country: "",
    gender: "",
  });
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [coords, setCoords] = useState(null);
  const [locStatus, setLocStatus] = useState("");
  const [detectingLocation, setDetectingLocation] = useState(false);

  const [onlineCount, setOnlineCount] = useState(0);
  const [totalUsers, setTotalUsers] = useState(0);
  const [totalEarned, setTotalEarned] = useState(0);
  const [onlineCreatorsList, setOnlineCreatorsList] = useState([]);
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
        const response = await creatorApi.me(token);
        setProfile(response.data?.data || null);
      } catch (apiError) {
        if (apiError.response?.status === 404) {
          // 404 = genuinely no profile yet → onboarding is correct.
          setProfile(null);
        } else {
          // Any other failure (network/server) is NOT "not onboarded". Surface
          // a retry instead of dumping the user back to the onboarding page.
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

  useEffect(() => {
    if (!token || !profile?.isOnboarded) return;
    const fetchStats = async () => {
      try {
        const [onlineRes, listRes, callsRes] = await Promise.all([
          availabilityApi.online(token, { limit: 10 }),
          creatorApi.list(),
          callsApi.history(token, { limit: 50 })
        ]);
        
        const activeOnline = onlineRes.data?.data;
        if (activeOnline) {
          setOnlineCount(activeOnline.total || 0);
          setOnlineCreatorsList(activeOnline.creators || []);
        }

        const creatorsList = listRes.data?.data;
        if (creatorsList) {
          setTotalUsers(creatorsList.total || 0);
        }

        const calls = callsRes.data?.data?.calls || [];
        setCallHistory(calls);
        setTotalEarned(totalCallPoints(calls, profile));

      } catch (err) {
        console.error("Failed to load dashboard stats", err);
      }
    };
    fetchStats();
  }, [token, profile]);

  // Keep the online count / list live. Whenever any creator's presence changes
  // the server broadcasts "availability:update"; we refetch the online snapshot
  // so the dashboard number updates without a manual refresh.
  useEffect(() => {
    if (!token || !profile?.isOnboarded) return undefined;
    const socket = getSocket();
    if (!socket) return undefined;

    const refreshOnline = async () => {
      try {
        const { data } = await availabilityApi.online(token, { limit: 10 });
        const d = data?.data;
        if (d) {
          setOnlineCount(d.total || 0);
          setOnlineCreatorsList(d.creators || []);
        }
      } catch {
        // best-effort — the periodic fetchStats covers transient failures
      }
    };

    socket.on("availability:update", refreshOnline);
    return () => socket.off("availability:update", refreshOnline);
  }, [token, profile]);

  // Re-fetch call history + earnings. Used for the live updates below so the
  // history page reflects a finished call without a manual page reload.
  const refreshCallHistory = useCallback(async () => {
    if (!token) return;
    try {
      const { data } = await callsApi.history(token, { limit: 50 });
      const calls = data.data?.calls || [];
      setCallHistory(calls);
      setTotalEarned(totalCallPoints(calls, profile));
    } catch (err) {
      console.error("Failed to refresh call history", err);
    }
  }, [token, profile]);

  // Live refresh #1: a call we were in ended (activeCall set → null).
  useEffect(() => {
    if (prevActiveCallRef.current && !activeCall) {
      refreshCallHistory();
    }
    prevActiveCallRef.current = activeCall;
  }, [activeCall, refreshCallHistory]);

  // Live refresh #2: terminal call signals (peer hang-up / rejected / cancelled).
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
      setLocStatus("Location detected ✓ — fans nearby will see you first.");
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
    // the browser silently refusing to submit (the native popup is easy to
    // miss on mobile — this was the "button does nothing" report).
    if (!form.bio || form.bio.trim().length < 10) {
      setError("Bio must be at least 10 characters.");
      return;
    }
    if (!form.ratePerMinute || Number(form.ratePerMinute) <= 0) {
      setError("Enter your points per minute.");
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
    if (!form.gender) {
      setError("Please select your gender.");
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
        ratePerMinute: Number(form.ratePerMinute),
        dateOfBirth: new Date(form.dateOfBirth).toISOString(),
        ...(coords
          ? { latitude: coords.latitude, longitude: coords.longitude }
          : {}),
      };
      const response = await creatorApi.onboard(token, payload);
      let newProfile = response?.data?.data || null;
      // Resilience: if the onboard response didn't carry the profile for any
      // reason, re-fetch it. The ONLY thing that decides whether we leave the
      // onboarding screen is "does a profile exist now" — not the response shape.
      if (!newProfile) {
        const me = await creatorApi.me(token).catch(() => null);
        newProfile = me?.data?.data || null;
      }
      setSuccess("Profile updated successfully!");
      setProfile(newProfile);
      navigate("/creator/profile");
    } catch (apiError) {
      // The onboard call errored — but the profile may already exist (409, or a
      // client-side timeout after the server actually succeeded). Verify before
      // showing a failure: if the profile is there, just proceed.
      const me = await creatorApi.me(token).catch(() => null);
      const existing = me?.data?.data || null;
      if (existing) {
        setSuccess("Profile updated successfully!");
        setProfile(existing);
        navigate("/creator/profile");
        return;
      }
      setError(apiError.response?.data?.message || "Failed to onboard creator profile.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingProfile) {
    return (
      <section className="card">
        <h2 className="text-2xl font-bold">Creator Dashboard</h2>
        <p className="muted">Loading creator profile...</p>
      </section>
    );
  }

  // Profile fetch failed (not a 404). Don't fall through to onboarding — that
  // would wrongly imply the user isn't onboarded. Offer a retry instead.
  if (loadError) {
    return (
      <section>
        <div className="flex items-center gap-2 my-6">
          <h2 className="text-2xl font-bold">Creator Dashboard</h2>
          <p className="error-text">{loadError}</p>
          <button type="button" className="btn primary" onClick={() => window.location.reload()}>
            Retry
          </button>
        </div>
        

      </section>
    );
  }

  const handleLogout = () => {
    dispatch(logout());
    navigate("/", { replace: true });
  };

  return (
    <>
      {needsOnboarding ? (
        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div>
              <h2 className="text-2xl font-bold">Creator Dashboard</h2>
            </div>
            <button type="button" className="btn ghost-btn" onClick={handleLogout} style={{ color: '#ef4444' }}>
              Logout
            </button>
          </div>
          {error && <p className="error-text">{error}</p>}
          {success && <p style={{ color: '#22c55e', margin: '0 0 12px' }}>{success}</p>}
          <form onSubmit={handleOnboard} className="stack" noValidate>
            <h3>Complete your onboarding</h3>
            <label>
              Bio
              <textarea
                name="bio"
                value={form.bio}
                onChange={handleChange}
                minLength={10}
                maxLength={500}
                required
              />
            </label>
            <label>
              Points per minute
              <input
                type="number"
                name="ratePerMinute"
                value={form.ratePerMinute}
                onChange={handleChange}
                min="0.01"
                step="0.01"
                required
              />
            </label>
            {/* TEMPORARILY DISABLED: the AWS credentials in backend/.env are
                rejected (InvalidAccessKeyId), so uploadAvatar throws and takes
                the whole onboarding submit down with it. Restore this block
                once S3 works again — the upload code below is still in place
                and is a no-op while avatarFile stays null.
            <label>
              Profile photo <span className="muted">(optional — JPEG, PNG, or WebP, max 2 MB)</span>
              <input type="file" accept={AVATAR_ACCEPT} onChange={handleAvatarFileChange} />
              <AvatarUploadPreview
                previewUrl={avatarPreview}
                busy={submitting && !!avatarFile}
                busyLabel="Working…"
              />
            </label>
            */}
            <label>
              Date of birth
              <input name="dateOfBirth" type="date" value={form.dateOfBirth} onChange={handleChange} required />
            </label>
            <label>
              Country
              <input name="country" value={form.country} onChange={handleChange} minLength={2} maxLength={50} required />
            </label>
            <label>
              Gender
              <select name="gender" value={form.gender} onChange={handleChange} required>
                <option value="" disabled>Select gender</option>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
            <div className="stack" style={{ gap: "4px" }}>
              <span>Location <span className="muted">(optional — helps nearby fans find you)</span></span>
              <button
                type="button"
                className="btn ghost-btn"
                onClick={handleDetectLocation}
                disabled={detectingLocation}
              >
                {detectingLocation ? "Detecting…" : coords ? "Update my location" : "Use my current location"}
              </button>
              {locStatus && <span className="muted">{locStatus}</span>}
            </div>
            <button type="submit" className="btn primary full" disabled={submitting}>
              {submitting ? "Submitting..." : "Complete Onboarding"}
            </button>
          </form>
        </section>
      ) : (
        <div className="dashboard-layout">
          {/* <aside className="dashboard-sidebar" style={{ maxHeight: 'calc(100vh - 40px)', overflowY: 'auto' }}>
            <div className="stack" style={{ gap: '8px' }}>
              <ul className="sidebar-menu">
                <li><NavLink to="/creator" end className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Dashboard</NavLink></li>
                <li><NavLink to="/creator/live" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Go Live</NavLink></li>
                <li><NavLink to="/creator/calls" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Call History</NavLink></li>
                <li><NavLink to="/creator/profile" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Edit Profile</NavLink></li>
                <li><NavLink to="/creator/wallet" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>Wallet / Earnings</NavLink></li>
              </ul>
            </div>
          </aside> */}

          <Outlet context={{ profile, setProfile, stats: { onlineCount, totalUsers, totalEarned, onlineCreatorsList, callHistory } }} />
        </div>
      )}
    </>
  );
}

export default CreatorDashboard;
