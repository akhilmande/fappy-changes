import { useState } from "react";
import { useOutletContext, useNavigate, Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { creatorApi, usersApi } from "../../api/client";
import { logout, updateCurrentUser, fetchCurrentUser } from "../../features/auth/authSlice";
import { validateAvatarFile, AVATAR_ACCEPT } from "../../utils/avatarFile";
import {
  FiEdit3,
  FiEdit2,
  FiUser,
  FiMail,
  FiShield,
  FiCalendar,
  FiMapPin,
  FiCheckCircle,
  FiVideo,
  FiPhoneCall,
  FiLogOut,
  FiAlertCircle,
  FiCheck,
  FiUploadCloud,
  FiExternalLink,
  FiGlobe,
  FiX,
  FiRefreshCw,
  FiCamera,
  FiSliders,
} from "react-icons/fi";
import { MdVerified } from "react-icons/md";

function CreatorProfile() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { token, user } = useSelector((state) => state.auth);
  const outletContext = useOutletContext() || {};
  const { profile, setProfile } = outletContext;

  // Profile editing state
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileSubmitting, setProfileSubmitting] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);

  const toRateNumber = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  const [profileForm, setProfileForm] = useState({
    bio: profile?.bio || "",
    ratePerMinute: toRateNumber(profile?.ratePerMinute),
    audioRatePerMinute: toRateNumber(profile?.audioRatePerMinute),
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

  const handleProfileChange = (e) => {
    const { name, value, type } = e.target;
    const isRate = name === "ratePerMinute" || name === "audioRatePerMinute";
    const next = type === "number" || isRate ? toRateNumber(value) : value;
    setProfileForm((prev) => ({ ...prev, [name]: next }));
  };

  const handleAccountChange = (e) => {
    const { name, value } = e.target;
    setAccountForm((prev) => ({ ...prev, [name]: value }));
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
        // Non-critical cache refresh for the new avatar URL
        dispatch(fetchCurrentUser());
      }

      const response = await creatorApi.update(token, {
        ...profileForm,
        ratePerMinute: toRateNumber(profileForm.ratePerMinute),
        audioRatePerMinute: toRateNumber(profileForm.audioRatePerMinute),
      });
      setProfile(response.data?.data || null);
      if (pendingAvatarPreviewUrl) {
        URL.revokeObjectURL(pendingAvatarPreviewUrl);
        setPendingAvatarPreviewUrl(null);
      }
      setPendingAvatarFile(null);
      setEditingProfile(false);
      setProfileSuccess(
        willUploadPhoto ? "Profile details and photo updated successfully!" : "Profile updated successfully!"
      );
      setTimeout(() => setProfileSuccess(""), 4000);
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
    if (accountForm.name.trim() !== (user?.name || "")) payload.name = accountForm.name.trim();
    if (accountForm.email.trim() !== (user?.email || "")) payload.email = accountForm.email.trim();
    if (accountForm.password) payload.password = accountForm.password;
    if (Object.keys(payload).length === 0) {
      setAccountError("No changes to save.");
      setAccountSubmitting(false);
      return;
    }
    try {
      await dispatch(updateCurrentUser(payload)).unwrap();
      setEditingAccount(false);
      setAccountForm((prev) => ({ ...prev, password: "" }));
      setAccountSuccess("Account details updated successfully!");
      setTimeout(() => setAccountSuccess(""), 4000);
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

  const beginEditProfile = () => {
    setProfileForm({
      bio: profile?.bio || "",
      ratePerMinute: toRateNumber(profile?.ratePerMinute),
      audioRatePerMinute: toRateNumber(profile?.audioRatePerMinute),
      country: profile?.country || "",
    });
    if (pendingAvatarPreviewUrl) {
      URL.revokeObjectURL(pendingAvatarPreviewUrl);
      setPendingAvatarPreviewUrl(null);
    }
    setPendingAvatarFile(null);
    setPhotoError("");
    setProfileError("");
    setEditingProfile(true);
  };

  const cancelEditProfile = () => {
    if (pendingAvatarPreviewUrl) {
      URL.revokeObjectURL(pendingAvatarPreviewUrl);
      setPendingAvatarPreviewUrl(null);
    }
    setEditingProfile(false);
    setPendingAvatarFile(null);
    setPhotoError("");
    setProfileError("");
  };

  const handlePendingAvatarChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (pendingAvatarPreviewUrl) {
      URL.revokeObjectURL(pendingAvatarPreviewUrl);
    }
    setPendingAvatarFile(file);
    setPhotoError(file ? validateAvatarFile(file) || "" : "");
    if (file) {
      setPendingAvatarPreviewUrl(URL.createObjectURL(file));
    } else {
      setPendingAvatarPreviewUrl(null);
    }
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
      const refreshed = await creatorApi.me(token);
      setProfile(refreshed.data?.data || null);
      if (pendingAvatarPreviewUrl) {
        URL.revokeObjectURL(pendingAvatarPreviewUrl);
        setPendingAvatarPreviewUrl(null);
      }
      setPendingAvatarFile(null);
      setProfileSuccess("Profile photo updated successfully.");
      setTimeout(() => setProfileSuccess(""), 4000);
    } catch (err) {
      setPhotoError(err.response?.data?.message || "Failed to upload photo.");
    } finally {
      setAvatarPhotoSubmitting(false);
    }
  };

  const beginEditAccount = () => {
    setAccountForm({
      name: user?.name || "",
      email: user?.email || "",
      password: "",
    });
    setAccountError("");
    setAccountSuccess("");
    setEditingAccount(true);
  };

  const cancelEditAccount = () => {
    setEditingAccount(false);
    setAccountError("");
  };

  const defaultAvatar =
    "https://ui-avatars.com/api/?name=" +
    encodeURIComponent(user?.name || "Creator") +
    "&background=8d5bff&color=fff&size=128";

  const avatarDisplaySrc = avatarLoadFailed
    ? defaultAvatar
    : profile?.profilePicture || user?.avatarUrl || defaultAvatar;

  const formatDate = (isoString) => {
    if (!isoString) return "—";
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return "—";
      return d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return "—";
    }
  };

  // Skeleton state if both user and profile are not yet loaded
  if (!user && !profile) {
    return (
      <main className="w-full max-w-[1150px] mx-auto py-6 sm:py-8 px-4 sm:px-6 space-y-6">
        <div className="animate-pulse space-y-3 pb-6 border-b border-[var(--border-main)]">
          <div className="h-8 w-48 bg-[var(--surface-soft)] rounded-lg" />
          <div className="h-4 w-96 bg-[var(--surface-soft)] rounded" />
        </div>
        <div className="animate-pulse h-48 bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="animate-pulse h-32 bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl" />
          <div className="animate-pulse h-32 bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl" />
          <div className="animate-pulse h-32 bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl" />
        </div>
      </main>
    );
  }

  return (
    <main className="w-full max-w-[1150px] mx-auto py-6 sm:py-8 px-4 sm:px-6 space-y-6 sm:space-y-8">
      {/* ── Global Feedback Alerts ── */}
      {profileSuccess && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-sm font-medium transition"
        >
          <div className="flex items-center gap-2.5">
            <FiCheckCircle className="w-5 h-5 shrink-0" />
            <span>{profileSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setProfileSuccess("")}
            className="text-emerald-600/70 hover:text-emerald-600 dark:hover:text-emerald-300 p-1"
            aria-label="Dismiss message"
          >
            <FiX className="w-4 h-4" />
          </button>
        </div>
      )}

      {profileError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-sm font-medium transition"
        >
          <div className="flex items-center gap-2.5">
            <FiAlertCircle className="w-5 h-5 shrink-0" />
            <span>{profileError}</span>
          </div>
          <button
            type="button"
            onClick={() => setProfileError("")}
            className="text-red-600/70 hover:text-red-600 dark:hover:text-red-300 p-1"
            aria-label="Dismiss error"
          >
            <FiX className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ── 1. Page Header ── */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[var(--border-main)]">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-purple-600 dark:text-purple-400 bg-purple-500/10 px-2.5 py-0.5 rounded-full border border-purple-500/15">
              <FiSliders className="w-3 h-3" />
              Creator Settings
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Creator Profile
          </h1>
          <p className="text-sm text-[var(--muted-text)] mt-1 max-w-xl leading-relaxed">
            Manage your creator identity, profile information, and account settings.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {user?.id && (
            <Link
              to={`/creators/${user.id}`}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)] hover:bg-[var(--surface-soft)] text-sm font-semibold text-[var(--text-primary)] transition shadow-xs"
              title="View your public profile as fans see it"
            >
              <FiExternalLink className="w-4 h-4 text-[var(--muted-text)]" />
              <span>Public View</span>
            </Link>
          )}

          {!editingProfile ? (
            <button
              type="button"
              onClick={beginEditProfile}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold shadow-xs hover:shadow-md transition cursor-pointer"
            >
              <FiEdit3 className="w-4 h-4" />
              <span>Edit Profile</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={cancelEditProfile}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)] hover:bg-[var(--surface-soft)] text-sm font-semibold text-[var(--muted-text)] hover:text-[var(--text-primary)] transition cursor-pointer"
            >
              <FiX className="w-4 h-4" />
              <span>Cancel Editing</span>
            </button>
          )}
        </div>
      </header>

      {/* ── 2. Creator Identity Card / Edit Profile Mode ── */}
      {!editingProfile ? (
        <section className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-xs relative overflow-hidden">
          {/* Subtle top accent highlight */}
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-500 via-indigo-500 to-purple-600" />

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 sm:gap-8">
            {/* Avatar & Main Info */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 sm:gap-6">
              {/* Avatar with status indicator and edit trigger */}
              <div className="relative group shrink-0">
                <img
                  src={avatarDisplaySrc}
                  alt={user?.name || "Creator Profile"}
                  onError={() => setAvatarLoadFailed(true)}
                  className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover border-2 border-[var(--border-main)] ring-4 ring-purple-500/10 shadow-sm transition group-hover:opacity-90"
                />
                {/* Online status indicator badge */}
                <span
                  className="absolute bottom-1 right-1 w-4 h-4 bg-emerald-500 border-2 border-[var(--surface-main)] rounded-full shadow-xs"
                  title="Online session active"
                />
                <button
                  type="button"
                  onClick={beginEditProfile}
                  className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-semibold transition cursor-pointer"
                  title="Change profile picture"
                >
                  <FiCamera className="w-5 h-5" />
                </button>
              </div>

              {/* Creator Metadata */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight">
                    {user?.name || "Creator"}
                  </h2>
                  {profile?.isOnboarded && (
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20"
                      title="Verified creator onboarding completed"
                    >
                      <MdVerified className="w-3.5 h-3.5" />
                      <span>Verified Creator</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Online
                  </span>
                </div>

                {/* Sub details: location, handle, role */}
                <div className="flex flex-wrap items-center gap-y-1 gap-x-4 text-xs sm:text-sm text-[var(--muted-text)]">
                  {profile?.country ? (
                    <span className="flex items-center gap-1.5">
                      <FiMapPin className="w-3.5 h-3.5 text-purple-500" />
                      <span>{profile.country}</span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <FiGlobe className="w-3.5 h-3.5 text-[var(--muted-text)]" />
                      <span>Global</span>
                    </span>
                  )}
                  <span className="text-[var(--border-main)]">•</span>
                  <span className="font-medium text-[var(--text-primary)]">
                    @{user?.name ? user.name.toLowerCase().replace(/\s+/g, "") : "creator"}
                  </span>
                  <span className="text-[var(--border-main)]">•</span>
                  <span>Creator Account</span>
                </div>

                {/* Short Bio */}
                <div className="pt-1">
                  <p className="text-sm text-[var(--text-primary)]/90 leading-relaxed max-w-2xl">
                    {profile?.bio ? (
                      profile.bio
                    ) : (
                      <span className="text-[var(--muted-text)] italic">
                        No bio added yet. Click &quot;Edit Profile&quot; to introduce yourself to your audience.
                      </span>
                    )}
                  </p>
                </div>
              </div>
            </div>

            {/* Quick Action in Card */}
            <div className="flex md:flex-col items-center sm:items-start gap-2.5 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-[var(--border-main)]">
              <button
                type="button"
                onClick={beginEditProfile}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-soft)] hover:bg-[var(--surface-nav)] text-sm font-semibold text-[var(--text-primary)] transition cursor-pointer"
              >
                <FiEdit3 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span>Edit Details</span>
              </button>
            </div>
          </div>
        </section>
      ) : (
        /* ── Edit Profile Form View ── */
        <section className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-xs relative">
          <div className="flex items-center justify-between pb-5 mb-6 border-b border-[var(--border-main)]">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                Edit Creator Profile
              </h2>
              <p className="text-xs sm:text-sm text-[var(--muted-text)] mt-0.5">
                Update your public biography, location, rates, and photo.
              </p>
            </div>
            <button
              type="button"
              onClick={cancelEditProfile}
              className="p-1.5 rounded-lg text-[var(--muted-text)] hover:text-[var(--text-primary)] transition cursor-pointer"
              aria-label="Close edit form"
            >
              <FiX className="w-5 h-5" />
            </button>
          </div>

          {photoError && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs sm:text-sm font-medium flex items-center gap-2">
              <FiAlertCircle className="w-4 h-4 shrink-0" />
              <span>{photoError}</span>
            </div>
          )}

          <form onSubmit={handleProfileSubmit} className="space-y-6">
            {/* 1. Profile Photo Picker */}
            <div className="p-4 sm:p-5 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]">
                Profile Photo
              </label>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <div className="relative shrink-0">
                  <img
                    src={pendingAvatarPreviewUrl || avatarDisplaySrc}
                    alt="Avatar preview"
                    className="w-20 h-20 rounded-full object-cover border-2 border-[var(--border-main)] ring-2 ring-purple-500/20"
                  />
                  {pendingAvatarFile && (
                    <span className="absolute -top-1 -right-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-600 text-white">
                      New
                    </span>
                  )}
                </div>

                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)] hover:bg-[var(--surface-nav)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer shadow-xs">
                      <FiUploadCloud className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                      <span>Choose New Image</span>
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
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        {avatarPhotoSubmitting ? (
                          <>
                            <FiRefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Uploading…</span>
                          </>
                        ) : (
                          <>
                            <FiCheck className="w-3.5 h-3.5" />
                            <span>Upload Photo Now</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-[var(--muted-text)] leading-relaxed">
                    Supported formats: JPEG, PNG, or WebP. Maximum size 2 MB. If selected, photo will also save when you submit the form.
                  </p>
                </div>
              </div>
            </div>

            {/* 2. Biography Field */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="profile-bio"
                  className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]"
                >
                  Bio / About You
                </label>
                <span className="text-xs text-[var(--muted-text)]">
                  {profileForm.bio.length} / 500 characters
                </span>
              </div>
              <textarea
                id="profile-bio"
                name="bio"
                value={profileForm.bio}
                onChange={handleProfileChange}
                minLength={10}
                maxLength={500}
                required
                rows={3}
                placeholder="Write a captivating summary for fans to learn what you offer..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500 transition resize-y"
              />
            </div>

            {/* 3. Country / Location */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-country"
                className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]"
              >
                Country / Primary Location
              </label>
              <div className="relative">
                <FiMapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-text)]" />
                <input
                  id="profile-country"
                  name="country"
                  value={profileForm.country}
                  onChange={handleProfileChange}
                  minLength={2}
                  maxLength={50}
                  required
                  placeholder="e.g. United States, Canada, India"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500 transition"
                />
              </div>
            </div>

            {/* 4. Rates Per Minute */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="profile-video-rate"
                  className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)] flex items-center gap-1.5"
                >
                  <FiVideo className="w-3.5 h-3.5 text-purple-500" />
                  Video Call Rate (pts / min)
                </label>
                <input
                  id="profile-video-rate"
                  name="ratePerMinute"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={profileForm.ratePerMinute}
                  onChange={handleProfileChange}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500 transition"
                />
                <p className="text-[11px] text-[var(--muted-text)]">
                  Points charged per minute for 1:1 video consultations.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-audio-rate"
                  className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)] flex items-center gap-1.5"
                >
                  <FiPhoneCall className="w-3.5 h-3.5 text-indigo-500" />
                  Audio Call Rate (pts / min)
                </label>
                <input
                  id="profile-audio-rate"
                  name="audioRatePerMinute"
                  type="number"
                  min="0"
                  step="0.01"
                  value={profileForm.audioRatePerMinute}
                  onChange={handleProfileChange}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500 transition"
                />
                <p className="text-[11px] text-[var(--muted-text)]">
                  Points charged per minute for voice-only consultations.
                </p>
              </div>
            </div>

            {/* Form Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[var(--border-main)]">
              <button
                type="submit"
                disabled={profileSubmitting || avatarPhotoSubmitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-sm font-semibold shadow-xs hover:shadow-md transition cursor-pointer"
              >
                {profileSubmitting ? (
                  <>
                    <FiRefreshCw className="w-4 h-4 animate-spin" />
                    <span>Saving Profile…</span>
                  </>
                ) : (
                  <>
                    <FiCheck className="w-4 h-4" />
                    <span>Save Profile</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={cancelEditProfile}
                disabled={profileSubmitting || avatarPhotoSubmitting}
                className="px-4 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)] hover:bg-[var(--surface-soft)] text-sm font-semibold text-[var(--muted-text)] hover:text-[var(--text-primary)] transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      {/* ── 3. Creator Services / Performance Metric Cards ── */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] tracking-tight">
              Services & Interaction Rates
            </h2>
            <p className="text-xs sm:text-sm text-[var(--muted-text)]">
              Real-time consultation rates and onboarding eligibility.
            </p>
          </div>
          {!editingProfile && (
            <button
              type="button"
              onClick={beginEditProfile}
              className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline cursor-pointer"
            >
              Adjust Rates
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Card 1: Video Call Rate */}
          <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-5 shadow-xs hover:border-purple-500/30 transition flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]">
                Video Call Rate
              </span>
              <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                <FiVideo className="w-4 h-4" />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
                  {profile?.ratePerMinute ?? 0}
                </span>
                <span className="text-xs sm:text-sm font-bold text-purple-600 dark:text-purple-400">
                  pts / min
                </span>
              </div>
              <p className="text-xs text-[var(--muted-text)]">
                1:1 Live video consultation session
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-[var(--border-main)]/60 flex items-center justify-between text-xs">
              <span className="text-[var(--muted-text)]">Service Status</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Active
              </span>
            </div>
          </div>

          {/* Card 2: Audio Call Rate */}
          <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-5 shadow-xs hover:border-indigo-500/30 transition flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]">
                Audio Call Rate
              </span>
              <div className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <FiPhoneCall className="w-4 h-4" />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
                  {profile?.audioRatePerMinute ?? 0}
                </span>
                <span className="text-xs sm:text-sm font-bold text-indigo-600 dark:text-indigo-400">
                  pts / min
                </span>
              </div>
              <p className="text-xs text-[var(--muted-text)]">
                1:1 Voice-only consultation session
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-[var(--border-main)]/60 flex items-center justify-between text-xs">
              <span className="text-[var(--muted-text)]">Service Status</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Active
              </span>
            </div>
          </div>

          {/* Card 3: Creator Onboarding Status */}
          <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl p-5 shadow-xs hover:border-emerald-500/30 transition flex flex-col justify-between sm:col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]">
                Creator Status
              </span>
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <FiCheckCircle className="w-4 h-4" />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
                  {profile?.isOnboarded ? "Onboarded" : "Pending"}
                </span>
              </div>
              <p className="text-xs text-[var(--muted-text)]">
                {profile?.isOnboarded
                  ? "Verified creator account & call enabled"
                  : "Onboarding incomplete. Finish setup to take calls."}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-[var(--border-main)]/60 flex items-center justify-between text-xs">
              <span className="text-[var(--muted-text)]">Platform State</span>
              <span
                className={`font-semibold flex items-center gap-1 ${
                  profile?.isOnboarded
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    profile?.isOnboarded ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                {profile?.isOnboarded ? "Verified" : "Pending"}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ── 4 & 5. Balanced Two-Column Grid: Account Settings & Session / Security ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols): Account Settings */}
        <section className="lg:col-span-7 bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl sm:rounded-3xl p-6 sm:p-7 shadow-xs">
          <div className="flex items-center justify-between pb-4 mb-5 border-b border-[var(--border-main)]">
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
                Account Settings
              </h2>
              <p className="text-xs text-[var(--muted-text)] mt-0.5">
                Manage your credentials, login email, and system profile.
              </p>
            </div>
            {!editingAccount && (
              <button
                type="button"
                onClick={beginEditAccount}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-soft)] hover:bg-[var(--surface-nav)] text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer"
              >
                <FiEdit2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span>Edit Account</span>
              </button>
            )}
          </div>

          {accountSuccess && (
            <div className="mb-4 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-medium flex items-center gap-2">
              <FiCheck className="w-4 h-4 shrink-0" />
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
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Profile Name */}
                <div className="p-3.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-text)] flex items-center gap-1.5 mb-1">
                    <FiUser className="w-3.5 h-3.5 text-purple-500" />
                    Profile Name
                  </span>
                  <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                    {user?.name || "—"}
                  </p>
                </div>

                {/* Email Address */}
                <div className="p-3.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-text)] flex items-center gap-1.5 mb-1">
                    <FiMail className="w-3.5 h-3.5 text-indigo-500" />
                    Email Address
                  </span>
                  <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                    {user?.email || "—"}
                  </p>
                </div>

                {/* Role */}
                <div className="p-3.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-text)] flex items-center gap-1.5 mb-1">
                    <FiShield className="w-3.5 h-3.5 text-emerald-500" />
                    Account Role
                  </span>
                  <p className="text-sm font-bold text-[var(--text-primary)] capitalize">
                    {user?.role ? user.role.toLowerCase() : "Creator"}
                  </p>
                </div>

                {/* Member Since */}
                <div className="p-3.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-text)] flex items-center gap-1.5 mb-1">
                    <FiCalendar className="w-3.5 h-3.5 text-amber-500" />
                    Member Since
                  </span>
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    {formatDate(user?.createdAt)}
                  </p>
                </div>
              </div>

              {/* Account Status Pill */}
              <div className="p-3.5 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)] flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Account Status
                  </span>
                  <p className="text-[11px] text-[var(--muted-text)]">
                    Your account is fully active and permitted for interactions.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  {user?.status || "Active"}
                </span>
              </div>
            </div>
          ) : (
            <form onSubmit={handleAccountSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="account-name"
                  className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]"
                >
                  Full / Display Name
                </label>
                <input
                  id="account-name"
                  name="name"
                  value={accountForm.name}
                  onChange={handleAccountChange}
                  minLength={2}
                  maxLength={30}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500 transition"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="account-email"
                  className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]"
                >
                  Email Address
                </label>
                <input
                  id="account-email"
                  name="email"
                  type="email"
                  value={accountForm.email}
                  onChange={handleAccountChange}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500 transition"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="account-password"
                  className="text-xs font-bold uppercase tracking-wider text-[var(--muted-text)]"
                >
                  New Password <span className="normal-case font-normal">(leave blank to keep current)</span>
                </label>
                <input
                  id="account-password"
                  name="password"
                  type="password"
                  value={accountForm.password}
                  onChange={handleAccountChange}
                  minLength={6}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500 transition"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[var(--border-main)]">
                <button
                  type="submit"
                  disabled={accountSubmitting}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
                >
                  {accountSubmitting ? (
                    <>
                      <FiRefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving Account…</span>
                    </>
                  ) : (
                    <>
                      <FiCheck className="w-3.5 h-3.5" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={cancelEditAccount}
                  disabled={accountSubmitting}
                  className="px-4 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-main)] hover:bg-[var(--surface-soft)] text-xs sm:text-sm font-semibold text-[var(--muted-text)] hover:text-[var(--text-primary)] transition cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Right Column (5 cols): Session & Security Card */}
        <section className="lg:col-span-5 bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl sm:rounded-3xl p-6 sm:p-7 shadow-xs space-y-5">
          <div className="pb-4 border-b border-[var(--border-main)]">
            <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
              Session & Security
            </h2>
            <p className="text-xs text-[var(--muted-text)] mt-0.5">
              Review current authentication state and account session.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[var(--surface-soft)] border border-[var(--border-main)] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-primary)]">Current Session</span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Active Now
              </span>
            </div>

            <div className="space-y-1 text-xs text-[var(--muted-text)]">
              <p className="truncate">
                Logged in as: <strong className="text-[var(--text-primary)]">{user?.email || "—"}</strong>
              </p>
              <p>Device: Web Browser (Secure JWT)</p>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <div className="text-xs text-[var(--muted-text)] leading-relaxed">
              Terminating your session will log you out of this browser. You can log back in at any time with your credentials.
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-red-600 dark:text-red-400 bg-red-500/10 hover:bg-red-500/15 border border-red-500/20 text-sm font-semibold transition cursor-pointer"
              title="Log out of your creator account"
            >
              <FiLogOut className="w-4 h-4" />
              <span>Log Out</span>
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}

export default CreatorProfile;
