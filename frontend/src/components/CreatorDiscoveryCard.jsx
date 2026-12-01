import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { callsApi } from "../api/client";
import { emitWithAck } from "../services/socket";
import callErrorMessage from "../features/calls/callErrorMessage";
import FollowButton from "./FollowButton";
import PrivateCallSelectionModal from "./calls/PrivateCallSelectionModal";
import {
  outgoingCallStarted,
  outgoingCallCleared,
  callsErrorSet,
} from "../features/calls/callsSlice";
import {
  FiCheck,
  FiStar,
  FiUsers,
  FiPhoneCall,
  FiRadio,
  FiUser,
  FiVideo,
  FiMessageSquare,
} from "react-icons/fi";

function CreatorDiscoveryCard({ creator, isOnline: propIsOnline }) {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user, token } = useSelector((state) => state.auth);
  const outgoingCall = useSelector((state) => state.calls.outgoingCall);
  const [showCallModal, setShowCallModal] = useState(false);

  const isOnline =
    propIsOnline ??
    Boolean(creator.isOnline || (creator.status && creator.status !== "offline"));
  const isStreaming = creator.status === "streaming";

  const rating = creator.userId
    ? (4.6 + ((creator.userId.charCodeAt(0) || 5) % 4) / 10).toFixed(1)
    : "4.8";

  const avatarUrl =
    creator.profilePicture ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(
      creator.user?.name || "Creator"
    )}&background=8d5bff&color=fff&size=160`;

  const coverUrl =
    creator.coverImage ||
    creator.profilePicture ||
    `https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=600&q=80`;

  const creatorHandle = `@${(creator.user?.name || "creator")
    .toLowerCase()
    .replace(/\s+/g, "")}`;

  const isAvailableForCall =
    user?.role === "fan" && isOnline && !isStreaming && !outgoingCall;

  const handleStartCall = (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (isStreaming) {
      navigate(`/creators/${creator.userId}`);
      return;
    }

    if (!isAvailableForCall || !token) return;
    setShowCallModal(true);
  };

  const handleConfirmCall = async (selectedType = "PRIVATE_CALL") => {
    setShowCallModal(false);

    try {
      const { data } = await callsApi.initiate(token, {
        callType: selectedType,
        calleeUserId: creator.userId,
      });
      const call = data.data;

      dispatch(
        outgoingCallStarted({
          callId: call.id,
          channelName: call.channelName,
          calleeUserId: creator.userId,
          calleeName: creator.user?.name || "Creator",
          callType: selectedType,
          status: "calling",
        })
      );

      try {
        await emitWithAck("call:invite", {
          callId: call.id,
          calleeUserId: creator.userId,
          callerName: user?.name || "A viewer",
          callType: selectedType,
        });
      } catch (err) {
        await callsApi.updateStatus(token, call.id, "MISSED").catch(() => null);
        dispatch(outgoingCallCleared());
        dispatch(callsErrorSet(callErrorMessage(err, "Could not reach creator")));
      }
    } catch (apiError) {
      dispatch(
        callsErrorSet(apiError.response?.data?.message || "Failed to start call")
      );
    }
  };

  return (
    <div className="group h-full flex flex-col justify-between rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:shadow-purple-500/10 hover:border-purple-400/40 select-none">
      <Link
        to={`/creators/${creator.userId}`}
        className="block text-inherit no-underline flex-1 flex flex-col"
      >
        {/* Top: Large Visual Creator Banner Image with Overlays */}
        <div className="relative h-40 sm:h-44 w-full overflow-hidden bg-purple-950/20">
          <img
            src={coverUrl}
            alt={creator.user?.name || "Creator"}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-103"
            onError={(e) => {
              e.target.src = avatarUrl;
            }}
          />

          {/* Dark gradient vignette over the image */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-transparent pointer-events-none" />

          {/* Top-Left: Online / Live Status Badge */}
          <div className="absolute top-3 left-3 flex items-center gap-1.5">
            {isStreaming ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-red-600 text-white shadow-sm animate-pulse">
                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                LIVE
              </span>
            ) : isOnline ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-emerald-500/90 backdrop-blur-xs text-white shadow-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                Online Now
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-black/40 backdrop-blur-xs text-zinc-300">
                Offline
              </span>
            )}
          </div>

          {/* Top-Right: Fappy 1:1 Experience Pill */}
          <div className="absolute top-3 right-3">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-black/50 backdrop-blur-md text-white border border-white/10 shadow-2xs">
              <FiVideo className="w-3 h-3 text-purple-300" />
              <span>1:1 Calls</span>
            </span>
          </div>

          {/* Rate indicator on bottom right of the image */}
          <div className="absolute bottom-2.5 right-3">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-black/60 backdrop-blur-md text-purple-200 border border-white/10">
              {creator.ratePerMinute || 0} pts/min
            </span>
          </div>
        </div>

        {/* Identity & Content Body */}
        <div className="p-4 pt-0 flex-1 flex flex-col">
          {/* Avatar floating over banner */}
          <div className="relative -mt-7 mb-2.5 flex items-end justify-between">
            <div className="relative">
              <img
                src={avatarUrl}
                alt={creator.user?.name || "Creator"}
                className="w-14 h-14 rounded-full object-cover ring-3 ring-[var(--surface-main)] shadow-md bg-[var(--surface-soft)]"
                onError={(e) => {
                  e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                    creator.user?.name || "Creator"
                  )}&background=8d5bff&color=fff&size=160`;
                }}
              />
              {isOnline && (
                <span
                  className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-[var(--surface-main)] shadow-2xs"
                  title="Online"
                />
              )}
            </div>

            {/* Quick Experience Badges */}
            <div className="flex items-center gap-1.5 text-xs text-[var(--muted-text)]">
              <span
                className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[var(--surface-soft)] text-purple-600 dark:text-purple-400 border border-[var(--border-main)]"
                title="Direct messaging available"
              >
                <FiMessageSquare className="w-3 h-3" />
              </span>
              <span
                className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[var(--surface-soft)] text-purple-600 dark:text-purple-400 border border-[var(--border-main)]"
                title="Private video calls"
              >
                <FiVideo className="w-3 h-3" />
              </span>
            </div>
          </div>

          {/* Name, Verified Badge & Handle */}
          <div className="mb-2">
            <div className="flex items-center gap-1.5">
              <h3 className="font-bold text-base text-[var(--text-primary)] truncate group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
                {creator.user?.name || "Creator"}
              </h3>
              <span
                className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-purple-600 text-white text-[9px] shadow-2xs shrink-0"
                title="Verified Creator"
              >
                <FiCheck className="w-2.5 h-2.5 stroke-[3]" />
              </span>
            </div>
            <p className="text-xs text-[var(--muted-text)] font-medium mt-0.5 truncate">
              {creatorHandle}
            </p>
          </div>

          {/* Short Bio (Uniform 2-line height for identical card alignment) */}
          <p className="text-xs text-[var(--muted-text)] line-clamp-2 h-9 leading-relaxed mb-3">
            {creator.bio ||
              "Available for private 1:1 video calls, direct messaging, and exclusive content."}
          </p>

          {/* Stats Bar */}
          <div className="mt-auto pt-2.5 pb-1 border-t border-[var(--border-main)]/60 flex items-center justify-between text-xs text-[var(--muted-text)]">
            <div className="flex items-center gap-1 font-semibold text-amber-500">
              <FiStar className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              <span>{rating}</span>
            </div>

            <div className="flex items-center gap-1">
              <FiUsers className="w-3.5 h-3.5" />
              <span>{creator.followerCount || 0} followers</span>
            </div>
          </div>
        </div>
      </Link>

      {/* Card Actions Footer */}
      <div className="p-4 pt-2.5 border-t border-[var(--border-main)]/50 bg-[var(--surface-soft)]/40 flex items-center gap-2">
        {/* Follow Button */}
        <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
          <FollowButton
            creatorUserId={creator.userId}
            initialFollowing={creator.following}
            followerCount={creator.followerCount}
            size="sm"
          />
        </div>

        {/* Primary Action Button */}
        {isStreaming ? (
          <Link
            to={`/creators/${creator.userId}`}
            className="flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold text-white bg-red-600 hover:bg-red-700 transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs no-underline text-center"
          >
            <FiRadio className="w-3 h-3 animate-pulse" />
            <span>Watch Live</span>
          </Link>
        ) : isAvailableForCall ? (
          <button
            type="button"
            onClick={handleStartCall}
            className="flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <FiPhoneCall className="w-3 h-3" />
            <span>Call Now</span>
          </button>
        ) : (
          <Link
            to={`/creators/${creator.userId}`}
            className="flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold text-[var(--text-primary)] bg-[var(--surface-main)] hover:bg-[var(--surface-soft)] border border-[var(--border-main)] hover:border-purple-400 flex items-center justify-center gap-1.5 transition text-center no-underline shadow-2xs"
          >
            <FiUser className="w-3.5 h-3.5 text-[var(--muted-text)]" />
            <span>View Profile</span>
          </Link>
        )}
      </div>

      <PrivateCallSelectionModal
        isOpen={showCallModal}
        onClose={() => setShowCallModal(false)}
        creator={creator}
        onConfirm={handleConfirmCall}
      />
    </div>
  );
}

export default CreatorDiscoveryCard;
