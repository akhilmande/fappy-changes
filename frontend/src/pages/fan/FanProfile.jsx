import { useState, useEffect, useMemo } from "react";
import { useOutletContext, useNavigate, Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { viewerApi, usersApi, followApi, subscriptionApi, callsApi } from "../../api/client";
import { logout, updateCurrentUser, fetchCurrentUser } from "../../features/auth/authSlice";
import { fetchWallet } from "../../features/wallet/walletSlice";
import { validateAvatarFile, AVATAR_ACCEPT } from "../../utils/avatarFile";
import AvatarUploadPreview from "../../components/AvatarUploadPreview";

// Icons
import {
  FiEdit3,
  FiUser,
  FiMail,
  FiShield,
  FiCalendar,
  FiMapPin,
  FiCheckCircle,
  FiLogOut,
  FiAlertCircle,
  FiCheck,
  FiUploadCloud,
  FiX,
  FiRefreshCw,
  FiPhoneCall,
  FiMessageSquare,
  FiUsers,
  FiStar,
  FiBookmark,
  FiArrowRight,
  FiLock,
  FiCamera,
  FiSliders,
  FiCreditCard,
  FiActivity,
} from "react-icons/fi";
import { IoWalletOutline, IoSparkles } from "react-icons/io5";
import { MdVerified } from "react-icons/md";

function FanProfile() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { token, user } = useSelector((state) => state.auth);
  const outletContext = useOutletContext() || {};
  const { profile, setProfile, stats } = outletContext;

  // Redux wallet & following state
  const walletBalance = useSelector((state) => state.wallet.balance);
  const reduxFollowingIds = useSelector((state) => state.follow?.followingIds || []);

  // Profile editing state
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileSubmitting, setProfileSubmitting] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const [profileForm, setProfileForm] = useState({
    displayName: profile?.displayName || user?.name || "",
    bio: profile?.bio || "",
    country: profile?.country || "",
  });
  const [pendingAvatarFile, setPendingAvatarFile] = useState(null);
  const [pendingAvatarPreviewUrl, setPendingAvatarPreviewUrl] = useState(null);
  const [avatarPhotoSubmitting, setAvatarPhotoSubmitting] = useState(false);
  const [photoError, setPhotoError] = useState("");

  // Account editing state
  const [editingAccount, setEditingAccount] = useState(false);
  const [accountSubmitting, setAccountSubmitting] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [accountSuccess, setAccountSuccess] = useState("");
  const [accountForm, setAccountForm] = useState({
    name: user?.name || "",
    email: user?.email || "",
    password: "",
  });

  // Overview stats state (Loaded from real APIs)
  const [statsData, setStatsData] = useState({
    followingCount: 0,
    subscriptionsCount: 0,
    callsCount: 0,
    bookmarksCount: 0,
    loading: true,
  });

  // Handle avatar preview URL cleanup
  useEffect(() => {
    if (!pendingAvatarFile) {
      setPendingAvatarPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(pendingAvatarFile);
    setPendingAvatarPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingAvatarFile]);

  // Sync profileForm when profile updates
  useEffect(() => {
    if (profile) {
      setProfileForm({
        displayName: profile.displayName || user?.name || "",
        bio: profile.bio || "",
        country: profile.country || "",
      });
    }
  }, [profile, user]);

  // Sync accountForm when user updates
  useEffect(() => {
    if (user) {
      setAccountForm({
        name: user.name || "",
        email: user.email || "",
        password: "",
      });
    }
  }, [user]);

  // Fetch real statistics (following count, subscriptions count, calls, bookmarks, wallet)
  useEffect(() => {
    if (!token) return;

    let cancelled = false;

    // Load wallet balance if needed
    dispatch(fetchWallet());

    const loadStats = async () => {
      try {
        const [followingRes, subsRes, callsRes] = await Promise.allSettled([
          followApi.following(token, { limit: 1 }),
          subscriptionApi.mine(token),
          stats?.callHistory
            ? Promise.resolve({ data: { data: { calls: stats.callHistory } } })
            : callsApi.history(token, { limit: 50 }),
        ]);

        if (cancelled) return;

        // 1. Following count
        let following = reduxFollowingIds.length;
        if (followingRes.status === "fulfilled") {
          const total = followingRes.value?.data?.data?.total;
          if (typeof total === "number") following = total;
          else if (Array.isArray(followingRes.value?.data?.data?.creators)) {
            following = followingRes.value.data.data.creators.length;
          }
        }

        // 2. Subscriptions count
        let subsCount = 0;
        if (subsRes.status === "fulfilled") {
          const subs = subsRes.value?.data?.data?.subscriptions || subsRes.value?.data?.data || [];
          if (Array.isArray(subs)) {
            subsCount = subs.filter((s) => s.status === "ACTIVE" || s.isActive).length;
          }
        }

        // 3. Calls count
        let callCount = stats?.callHistory?.length || 0;
        if (callsRes.status === "fulfilled") {
          const calls = callsRes.value?.data?.data?.calls || callsRes.value?.data?.data || [];
          if (Array.isArray(calls)) {
            callCount = calls.length;
          }
        }

        // 4. Saved Bookmarks count from local storage
        let bookmarks = 0;
        try {
          const raw =
            localStorage.getItem("fappy_bookmarks_" + (user?.id || "guest")) ||
            localStorage.getItem("zenvio_bookmarks_" + (user?.id || "guest"));
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) bookmarks = parsed.length;
          }
        } catch {
          bookmarks = 0;
        }

        setStatsData({
          followingCount: following,
          subscriptionsCount: subsCount,
          callsCount: callCount,
          bookmarksCount: bookmarks,
          loading: false,
        });
      } catch {
        if (!cancelled) {
          setStatsData((prev) => ({ ...prev, loading: false }));
        }
      }
    };

    loadStats();

    return () => {
      cancelled = true;
    };
  }, [token, user?.id, dispatch, reduxFollowingIds.length, stats?.callHistory]);

  const handleProfileChange = (e) => {
    const { name, value } = e.target;
    setProfileForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleAccountChange = (e) => {
    const { name, value } = e.target;
    setAccountForm((prev) => ({ ...prev, [name]: value }));
  };

  const beginEditProfile = () => {
    setProfileForm({
      displayName: profile?.displayName || user?.name || "",
      bio: profile?.bio || "",
      country: profile?.country || "",
    });
    setPendingAvatarFile(null);
    setPhotoError("");
    setProfileError("");
    setEditingProfile(true);
  };

  const cancelEditProfile = () => {
    setEditingProfile(false);
    setPendingAvatarFile(null);
    setPhotoError("");
    setProfileError("");
  };

  const handlePendingAvatarChange = (e) => {
    const file = e.target.files?.[0] || null;
    setPendingAvatarFile(file);
    setPhotoError(file ? validateAvatarFile(file) || "" : "");
  };

  const handleAvatarPhotoUpload = async () => {
    if (!token || !pendingAvatarFile) {
      setPhotoError("Choose an image first.");
      return;
    }
    const msg = validateAvatarFile(pendingAvatarFile);
    if (msg) {
      setPhotoError(msg);
      return;
    }
    setAvatarPhotoSubmitting(true);
    setPhotoError("");
    try {
      await usersApi.uploadAvatar(token, pendingAvatarFile);
      await dispatch(fetchCurrentUser()).unwrap();
      const refreshed = await viewerApi.me(token);
      if (setProfile) setProfile(refreshed.data?.data || null);
      setPendingAvatarFile(null);
      setProfileSuccess("Profile photo updated successfully!");
      setAvatarLoadFailed(false);
      setTimeout(() => setProfileSuccess(""), 3500);
    } catch (err) {
      setPhotoError(err.response?.data?.message || "Failed to upload photo.");
    } finally {
      setAvatarPhotoSubmitting(false);
    }
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    if (!token) return;
    setProfileSubmitting(true);
    setProfileError("");
    setProfileSuccess("");
    setPhotoError("");
    try {
      const willUploadPhoto = Boolean(pendingAvatarFile);
      if (pendingAvatarFile) {
        const photoMsg = validateAvatarFile(pendingAvatarFile);
        if (photoMsg) {
          setProfileError(photoMsg);
          setPhotoError(photoMsg);
          setProfileSubmitting(false);
          return;
        }
        await usersApi.uploadAvatar(token, pendingAvatarFile);
        dispatch(fetchCurrentUser());
      }

      const response = await viewerApi.update(token, profileForm);
      if (setProfile) setProfile(response.data?.data || null);
      setPendingAvatarFile(null);
      setEditingProfile(false);
      setAvatarLoadFailed(false);
      setProfileSuccess(
        willUploadPhoto
          ? "Profile and avatar updated successfully!"
          : "Profile information updated successfully!"
      );
      setTimeout(() => setProfileSuccess(""), 3500);
    } catch (err) {
      setProfileError(err.response?.data?.message || "Failed to update profile.");
    } finally {
      setProfileSubmitting(false);
    }
  };

  const handleAccountSubmit = async (e) => {
    e.preventDefault();
    setAccountSubmitting(true);
    setAccountError("");
    setAccountSuccess("");
    const payload = {};
    if (accountForm.name.trim() && accountForm.name.trim() !== (user?.name || "")) {
      payload.name = accountForm.name.trim();
    }
    if (accountForm.email.trim() && accountForm.email.trim() !== (user?.email || "")) {
      payload.email = accountForm.email.trim();
    }
    if (accountForm.password) {
      payload.password = accountForm.password;
    }

    if (Object.keys(payload).length === 0) {
      setAccountError("No account changes detected to save.");
      setAccountSubmitting(false);
      return;
    }

    try {
      await dispatch(updateCurrentUser(payload)).unwrap();
      setEditingAccount(false);
      setAccountForm((prev) => ({ ...prev, password: "" }));
      setAccountSuccess("Account credentials updated successfully!");
      setTimeout(() => setAccountSuccess(""), 3500);
    } catch (err) {
      setAccountError(typeof err === "string" ? err : err?.message || "Failed to update account.");
    } finally {
      setAccountSubmitting(false);
    }
  };

  const handleLogout = () => {
    dispatch(logout());
    navigate("/", { replace: true });
  };

  // Avatar resolution and fallback initials
  const displayName = profile?.displayName || user?.name || "Fan";
  const userHandle = `@${(user?.name || "fan").toLowerCase().replace(/[^a-z0-9]/g, "")}`;
  const avatarDisplaySrc =
    profile?.avatar ||
    user?.avatarUrl ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(
      displayName
    )}&background=7c3aed&color=fff&size=160&bold=true`;

  const getInitials = (name) => {
    if (!name) return "F";
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const memberSince = useMemo(() => {
    if (user?.createdAt) {
      try {
        return new Date(user.createdAt).toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
      } catch {
        return "Member";
      }
    }
    return null;
  }, [user?.createdAt]);

  return (
    <div className="w-full max-w-[1140px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 animate-in fade-in duration-200">
      
      {/* ── Page Title & Breadcrumb header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-[var(--border-main)]/60">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Fan Profile
          </h1>
          <p className="text-xs sm:text-sm text-[var(--muted-text)] mt-1">
            Manage your personal fan identity, activity overview, and account security.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!editingProfile && (
            <button
              type="button"
              onClick={beginEditProfile}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white bg-purple-600 hover:bg-purple-700 active:scale-[0.98] transition cursor-pointer shadow-sm shadow-purple-600/20"
            >
              <FiEdit3 className="w-4 h-4" />
              <span>Edit Profile</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Global Alert Notifications ── */}
      {profileSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-medium flex items-center gap-2.5 animate-in fade-in">
          <FiCheckCircle className="w-5 h-5 shrink-0 text-emerald-500" />
          <span>{profileSuccess}</span>
        </div>
      )}
      {profileError && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs sm:text-sm font-medium flex items-center gap-2.5 animate-in fade-in">
          <FiAlertCircle className="w-5 h-5 shrink-0 text-red-500" />
          <span>{profileError}</span>
        </div>
      )}

      {/* ========================================================
          1. PROFILE HEADER CARD (Desktop Horizontal / Mobile Stacked)
         ======================================================== */}
      <section className="rounded-3xl border border-[var(--border-main)] bg-[var(--surface-card)] overflow-hidden shadow-sm transition hover:shadow-md">
        {/* Subtle decorative cover banner with brand aesthetic */}
        <div className="h-28 sm:h-36 bg-gradient-to-r from-purple-600/20 via-indigo-600/15 to-pink-600/15 border-b border-[var(--border-main)]/50 relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-500/10 via-transparent to-transparent pointer-events-none" />
          <div className="absolute top-3 right-4 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold tracking-wide uppercase bg-white/80 dark:bg-zinc-900/80 backdrop-blur-md text-purple-700 dark:text-purple-300 border border-purple-500/20 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Fan Account
            </span>
          </div>
        </div>

        {/* Profile Content Details */}
        <div className="px-6 pb-6 pt-0 sm:px-8 sm:pb-8 relative">
          <div className="flex flex-col sm:flex-row items-center sm:items-end justify-between gap-4 -mt-14 sm:-mt-16 mb-5">
            {/* Avatar with fallback initials */}
            <div className="relative group shrink-0">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden ring-4 ring-white dark:ring-zinc-900 shadow-lg bg-[var(--surface-soft)] flex items-center justify-center">
                {!avatarLoadFailed ? (
                  <img
                    src={avatarDisplaySrc}
                    alt={displayName}
                    onError={() => setAvatarLoadFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-tr from-purple-600 to-indigo-600 text-white font-extrabold text-2xl sm:text-3xl flex items-center justify-center">
                    {getInitials(displayName)}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={beginEditProfile}
                className="absolute bottom-1 right-1 p-2 rounded-xl bg-purple-600 text-white shadow-md hover:bg-purple-700 transition cursor-pointer"
                title="Change Avatar Photo"
                aria-label="Change Avatar Photo"
              >
                <FiCamera className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Quick Actions in header on desktop */}
            <div className="flex items-center gap-2 w-full sm:w-auto justify-center sm:justify-end">
              <button
                type="button"
                onClick={beginEditProfile}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)] hover:bg-[var(--surface-soft)] text-xs sm:text-sm font-semibold text-[var(--text-primary)] transition cursor-pointer shadow-xs"
              >
                <FiSliders className="w-4 h-4 text-purple-600" />
                <span>Customize Profile</span>
              </button>
            </div>
          </div>

          {/* User Identity & Info */}
          <div className="space-y-4 text-center sm:text-left">
            <div>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h2 className="text-xl sm:text-2xl font-black text-[var(--text-primary)] tracking-tight">
                  {displayName}
                </h2>
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-purple-600 text-white text-[10px] shadow-xs" title="Verified Fappy Member">
                  <FiCheck className="w-3 h-3 stroke-[3]" />
                </span>
                {profile?.isOnboarded && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    Active Member
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 text-xs text-[var(--muted-text)] mt-1.5 font-medium">
                <span className="text-purple-600 dark:text-purple-400 font-semibold">{userHandle}</span>
                {profile?.country && (
                  <>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <FiMapPin className="w-3.5 h-3.5 text-rose-500" />
                      <span>{profile.country}</span>
                    </span>
                  </>
                )}
                {memberSince && (
                  <>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <FiCalendar className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Joined {memberSince}</span>
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Bio Card / Section */}
            <div className="p-4 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)]/70 text-left">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-text)] block mb-1">
                Bio & Interests
              </span>
              <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">
                {profile?.bio?.trim() ? (
                  profile.bio
                ) : (
                  <span className="text-[var(--muted-text)] italic">
                    No bio added yet. Tell creators what you enjoy watching and supporting!
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          2. PROFILE OVERVIEW / STATS ROW (Compact Real Data)
         ======================================================== */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)] flex items-center gap-2">
            <FiActivity className="w-3.5 h-3.5 text-purple-600" />
            <span>Profile Overview</span>
          </h3>
          <span className="text-[11px] text-[var(--muted-text)]">Real-time platform activity</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          {/* Stat 1: Following */}
          <Link
            to="/fan/following"
            className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] hover:border-purple-500/40 hover:shadow-sm transition group no-underline text-left block"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[var(--muted-text)]">Following</span>
              <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center group-hover:scale-105 transition">
                <FiUsers className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-[var(--text-primary)]">
              {statsData.loading ? "—" : statsData.followingCount}
            </div>
            <span className="text-[11px] text-[var(--muted-text)] mt-0.5 block">Creators</span>
          </Link>

          {/* Stat 2: VIP Subscriptions */}
          <Link
            to="/fan/subscription"
            className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] hover:border-purple-500/40 hover:shadow-sm transition group no-underline text-left block"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[var(--muted-text)]">VIP Passes</span>
              <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center group-hover:scale-105 transition">
                <FiStar className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-[var(--text-primary)]">
              {statsData.loading ? "—" : statsData.subscriptionsCount}
            </div>
            <span className="text-[11px] text-[var(--muted-text)] mt-0.5 block">Active Subscriptions</span>
          </Link>

          {/* Stat 3: Total Calls */}
          <Link
            to="/fan/calls"
            className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] hover:border-purple-500/40 hover:shadow-sm transition group no-underline text-left block"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[var(--muted-text)]">Total Calls</span>
              <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition">
                <FiPhoneCall className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-[var(--text-primary)]">
              {statsData.loading ? "—" : statsData.callsCount}
            </div>
            <span className="text-[11px] text-[var(--muted-text)] mt-0.5 block">1-on-1 Sessions</span>
          </Link>

          {/* Stat 4: Wallet Balance */}
          <Link
            to="/fan"
            className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] hover:border-purple-500/40 hover:shadow-sm transition group no-underline text-left block"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[var(--muted-text)]">Points Balance</span>
              <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center group-hover:scale-105 transition">
                <IoWalletOutline className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-[var(--text-primary)]">
              {walletBalance ?? 0}
            </div>
            <span className="text-[11px] text-[var(--muted-text)] mt-0.5 block">Wallet Points</span>
          </Link>

          {/* Stat 5: Saved Bookmarks */}
          <Link
            to="/"
            className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] hover:border-purple-500/40 hover:shadow-sm transition group no-underline text-left block col-span-2 sm:col-span-1"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[var(--muted-text)]">Saved Drops</span>
              <div className="w-8 h-8 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center group-hover:scale-105 transition">
                <FiBookmark className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-[var(--text-primary)]">
              {statsData.loading ? "—" : statsData.bookmarksCount}
            </div>
            <span className="text-[11px] text-[var(--muted-text)] mt-0.5 block">Bookmarked Posts</span>
          </Link>
        </div>
      </section>

      {/* ========================================================
          3. FAN ACTIVITY / QUICK ACCESS
         ======================================================== */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)] flex items-center gap-2">
            <IoSparkles className="w-3.5 h-3.5 text-purple-600" />
            <span>Your Activity & Shortcuts</span>
          </h3>
          <span className="text-[11px] text-[var(--muted-text)]">Explore platform hubs</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
          {/* Card 1: Following Feed */}
          <Link
            to="/fan/following"
            className="p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] hover:border-purple-500/40 hover:bg-[var(--surface-soft)]/50 transition group no-underline flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-600 flex items-center justify-center">
                  <FiUsers className="w-5 h-5" />
                </div>
                <FiArrowRight className="w-4 h-4 text-[var(--muted-text)] group-hover:text-purple-600 group-hover:translate-x-1 transition" />
              </div>
              <h4 className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                Following Feed
              </h4>
              <p className="text-xs text-[var(--muted-text)] leading-relaxed">
                Browse latest drops and posts from creators you actively follow and support.
              </p>
            </div>
            <span className="text-xs font-semibold text-purple-600 dark:text-purple-400 mt-4 inline-flex items-center gap-1">
              View Followed Creators →
            </span>
          </Link>

          {/* Card 2: VIP Subscriptions */}
          <Link
            to="/fan/subscription"
            className="p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] hover:border-purple-500/40 hover:bg-[var(--surface-soft)]/50 transition group no-underline flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 flex items-center justify-center">
                  <FiStar className="w-5 h-5" />
                </div>
                <FiArrowRight className="w-4 h-4 text-[var(--muted-text)] group-hover:text-purple-600 group-hover:translate-x-1 transition" />
              </div>
              <h4 className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                VIP Subscriptions
              </h4>
              <p className="text-xs text-[var(--muted-text)] leading-relaxed">
                Manage your active creator passes, renewal dates, and exclusive member perks.
              </p>
            </div>
            <span className="text-xs font-semibold text-purple-600 dark:text-purple-400 mt-4 inline-flex items-center gap-1">
              Manage VIP Passes →
            </span>
          </Link>

          {/* Card 3: Direct Messages */}
          <Link
            to="/messages"
            className="p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] hover:border-purple-500/40 hover:bg-[var(--surface-soft)]/50 transition group no-underline flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 flex items-center justify-center">
                  <FiMessageSquare className="w-5 h-5" />
                </div>
                <FiArrowRight className="w-4 h-4 text-[var(--muted-text)] group-hover:text-purple-600 group-hover:translate-x-1 transition" />
              </div>
              <h4 className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                Direct Messages
              </h4>
              <p className="text-xs text-[var(--muted-text)] leading-relaxed">
                Chat directly with your favorite creators, request private drops, and interact.
              </p>
            </div>
            <span className="text-xs font-semibold text-purple-600 dark:text-purple-400 mt-4 inline-flex items-center gap-1">
              Open Messages Inbox →
            </span>
          </Link>

          {/* Card 4: 1-on-1 Call History */}
          <Link
            to="/fan/calls"
            className="p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] hover:border-purple-500/40 hover:bg-[var(--surface-soft)]/50 transition group no-underline flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 flex items-center justify-center">
                  <FiPhoneCall className="w-5 h-5" />
                </div>
                <FiArrowRight className="w-4 h-4 text-[var(--muted-text)] group-hover:text-purple-600 group-hover:translate-x-1 transition" />
              </div>
              <h4 className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                Call History
              </h4>
              <p className="text-xs text-[var(--muted-text)] leading-relaxed">
                Review past audio and video call sessions, duration, and connect history.
              </p>
            </div>
            <span className="text-xs font-semibold text-purple-600 dark:text-purple-400 mt-4 inline-flex items-center gap-1">
              View Call Log →
            </span>
          </Link>

          {/* Card 5: Wallet & Points */}
          <Link
            to="/fan"
            className="p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] hover:border-purple-500/40 hover:bg-[var(--surface-soft)]/50 transition group no-underline flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-violet-500/10 border border-violet-500/20 text-violet-600 flex items-center justify-center">
                  <IoWalletOutline className="w-5 h-5" />
                </div>
                <FiArrowRight className="w-4 h-4 text-[var(--muted-text)] group-hover:text-purple-600 group-hover:translate-x-1 transition" />
              </div>
              <h4 className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                Wallet & Top-Up
              </h4>
              <p className="text-xs text-[var(--muted-text)] leading-relaxed">
                Top up your calling points and view real-time platform transaction history.
              </p>
            </div>
            <span className="text-xs font-semibold text-purple-600 dark:text-purple-400 mt-4 inline-flex items-center gap-1">
              Manage Wallet Points →
            </span>
          </Link>

          {/* Card 6: Saved Bookmarks */}
          <Link
            to="/"
            className="p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] hover:border-purple-500/40 hover:bg-[var(--surface-soft)]/50 transition group no-underline flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 flex items-center justify-center">
                  <FiBookmark className="w-5 h-5" />
                </div>
                <FiArrowRight className="w-4 h-4 text-[var(--muted-text)] group-hover:text-purple-600 group-hover:translate-x-1 transition" />
              </div>
              <h4 className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                Saved Bookmarks
              </h4>
              <p className="text-xs text-[var(--muted-text)] leading-relaxed">
                Revisit exclusive photos, videos, and VIP drops you have bookmarked.
              </p>
            </div>
            <span className="text-xs font-semibold text-purple-600 dark:text-purple-400 mt-4 inline-flex items-center gap-1">
              Browse Saved Feed →
            </span>
          </Link>
        </div>
      </section>

      {/* ========================================================
          4. ACCOUNT SETTINGS (Clean & Concise Card)
         ======================================================== */}
      <section className="rounded-3xl border border-[var(--border-main)] bg-[var(--surface-card)] p-6 sm:p-7 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-[var(--border-main)]">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)] flex items-center gap-2">
              <FiUser className="w-4 h-4 text-purple-600" />
              <span>Account Credentials</span>
            </h3>
            <p className="text-xs text-[var(--muted-text)] mt-0.5">
              Personal authentication details used to access your Fappy fan account.
            </p>
          </div>

          {!editingAccount && (
            <button
              type="button"
              onClick={() => {
                setEditingAccount(true);
                setAccountError("");
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)] hover:bg-[var(--surface-soft)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer shadow-xs"
            >
              <FiEdit3 className="w-3.5 h-3.5 text-purple-600" />
              <span>Edit Account</span>
            </button>
          )}
        </div>

        {accountSuccess && (
          <div className="mb-4 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-medium flex items-center gap-2">
            <FiCheckCircle className="w-4 h-4 shrink-0" />
            <span>{accountSuccess}</span>
          </div>
        )}
        {accountError && (
          <div className="mb-4 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs font-medium flex items-center gap-2">
            <FiAlertCircle className="w-4 h-4 shrink-0" />
            <span>{accountError}</span>
          </div>
        )}

        {!editingAccount ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)]/60">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-text)] block mb-1">
                Full Name
              </span>
              <p className="text-sm font-bold text-[var(--text-primary)]">{user?.name || "—"}</p>
            </div>

            <div className="p-4 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)]/60">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-text)] block mb-1">
                Email Address
              </span>
              <p className="text-sm font-bold text-[var(--text-primary)] truncate">{user?.email || "—"}</p>
            </div>

            <div className="p-4 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)]/60 col-span-1 sm:col-span-2 lg:col-span-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-text)] block mb-1">
                Account Security
              </span>
              <p className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <span>Password</span>
                <span className="text-xs text-[var(--muted-text)] font-normal">• Protected</span>
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleAccountSubmit} className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]">
                  Name <span className="text-purple-600">*</span>
                </label>
                <input
                  name="name"
                  value={accountForm.name}
                  onChange={handleAccountChange}
                  minLength={2}
                  maxLength={50}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-purple-600 transition"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]">
                  Email Address <span className="text-purple-600">*</span>
                </label>
                <input
                  name="email"
                  type="email"
                  value={accountForm.email}
                  onChange={handleAccountChange}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-purple-600 transition"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)] flex items-center gap-1.5">
                <span>New Password</span>
                <span className="text-[11px] font-normal text-[var(--muted-text)] lowercase">
                  (leave blank to keep current)
                </span>
              </label>
              <input
                name="password"
                type="password"
                value={accountForm.password}
                onChange={handleAccountChange}
                minLength={6}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-purple-600 transition"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={accountSubmitting}
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition cursor-pointer flex items-center gap-2"
              >
                {accountSubmitting ? (
                  <>
                    <FiRefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving Account…</span>
                  </>
                ) : (
                  <span>Save Account Credentials</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingAccount(false);
                  setAccountError("");
                }}
                disabled={accountSubmitting}
                className="px-4 py-2.5 rounded-xl border border-[var(--border-main)] text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      {/* ========================================================
          5. SECURITY & SESSION (Destructive Action Zone)
         ======================================================== */}
      <section className="rounded-3xl border border-red-500/20 bg-[var(--surface-card)] p-6 sm:p-7 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)] flex items-center gap-2">
              <FiShield className="w-4 h-4 text-red-500" />
              <span>Active Session & Security</span>
            </h3>
            <p className="text-xs text-[var(--muted-text)]">
              Logged in as <strong className="text-[var(--text-primary)] font-semibold">{user?.email || "Fan User"}</strong>. Logging out terminates this browser session.
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-red-500/30 text-red-600 dark:text-red-400 bg-red-500/10 hover:bg-red-500/20 active:scale-[0.98] text-xs sm:text-sm font-bold transition cursor-pointer shrink-0"
          >
            <FiLogOut className="w-4 h-4" />
            <span>Log Out of Fappy</span>
          </button>
        </div>
      </section>

      {/* ========================================================
          MODAL: EDIT PROFILE FORM
         ======================================================== */}
      {editingProfile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={cancelEditProfile}
        >
          <div
            className="w-full max-w-lg bg-[var(--surface-card)] border border-[var(--border-main)] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4.5 border-b border-[var(--border-main)] bg-[var(--surface-soft)]/50">
              <div className="flex items-center gap-2">
                <FiSliders className="w-5 h-5 text-purple-600" />
                <h3 className="font-bold text-base text-[var(--text-primary)]">
                  Edit Fan Profile
                </h3>
              </div>
              <button
                type="button"
                onClick={cancelEditProfile}
                className="p-1.5 rounded-full text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
                aria-label="Close"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleProfileSubmit} className="p-6 overflow-y-auto space-y-5">
              {photoError && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs font-medium flex items-center gap-2">
                  <FiAlertCircle className="w-4 h-4 shrink-0" />
                  <span>{photoError}</span>
                </div>
              )}

              {/* Avatar Uploader */}
              <div className="p-4.5 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] space-y-3">
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]">
                  Profile Avatar
                </label>
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl overflow-hidden ring-2 ring-purple-500/30 shrink-0 bg-[var(--surface-main)]">
                    <img
                      src={pendingAvatarPreviewUrl || avatarDisplaySrc}
                      alt="Avatar Preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)] hover:bg-[var(--surface-soft)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer shadow-xs">
                        <FiUploadCloud className="w-4 h-4 text-purple-600" />
                        <span>Choose Photo</span>
                        <input
                          type="file"
                          accept={AVATAR_ACCEPT}
                          onChange={handlePendingAvatarChange}
                          className="hidden"
                        />
                      </label>
                      {pendingAvatarFile && (
                        <button
                          type="button"
                          onClick={handleAvatarPhotoUpload}
                          disabled={avatarPhotoSubmitting}
                          className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                        >
                          {avatarPhotoSubmitting ? "Uploading…" : "Upload Now"}
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--muted-text)]">
                      JPEG, PNG, or WebP. Max 2 MB.
                    </p>
                  </div>
                </div>
              </div>

              {/* Display Name */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]">
                  Display Name <span className="text-purple-600">*</span>
                </label>
                <input
                  name="displayName"
                  value={profileForm.displayName}
                  onChange={handleProfileChange}
                  minLength={2}
                  maxLength={50}
                  required
                  placeholder="Your public name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-purple-600 transition"
                />
              </div>

              {/* Bio */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]">
                    Bio / Interests
                  </label>
                  <span className="text-[11px] text-[var(--muted-text)]">
                    {profileForm.bio.length} / 300
                  </span>
                </div>
                <textarea
                  name="bio"
                  value={profileForm.bio}
                  onChange={handleProfileChange}
                  maxLength={300}
                  rows={3}
                  placeholder="Share a short bio with creators..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-purple-600 transition resize-none"
                />
              </div>

              {/* Country */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]">
                  Country <span className="text-purple-600">*</span>
                </label>
                <input
                  name="country"
                  value={profileForm.country}
                  onChange={handleProfileChange}
                  minLength={2}
                  maxLength={50}
                  required
                  placeholder="e.g. United States, India, Canada"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-purple-600 transition"
                />
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--border-main)]">
                <button
                  type="button"
                  onClick={cancelEditProfile}
                  disabled={profileSubmitting || avatarPhotoSubmitting}
                  className="px-4 py-2.5 rounded-xl border border-[var(--border-main)] text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={profileSubmitting || avatarPhotoSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs sm:text-sm font-bold transition cursor-pointer disabled:opacity-50 flex items-center gap-2 shadow-sm"
                >
                  {profileSubmitting ? (
                    <>
                      <FiRefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving Profile…</span>
                    </>
                  ) : (
                    <span>Save Changes</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

export default FanProfile;
