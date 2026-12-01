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
  FiPhoneCall,
  FiRadio,
  FiPlay,
  FiUser,
  FiStar,
  FiCheck,
  FiUsers,
} from "react-icons/fi";
import "./CreatorListCard.css";

function calculateAge(dateOfBirth) {
  if (!dateOfBirth) return "";
  const diffMs = Date.now() - new Date(dateOfBirth).getTime();
  const ageDt = new Date(diffMs);
  return Math.abs(ageDt.getUTCFullYear() - 1970) + " Y";
}

function CreatorListCard({ creator, actionText }) {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user, token } = useSelector((state) => state.auth);
  const outgoingCall = useSelector((state) => state.calls.outgoingCall);
  const [showCallModal, setShowCallModal] = useState(false);

  const ageString = calculateAge(creator.dateOfBirth);
  const rating = creator.userId
    ? (4 + (creator.userId.length % 10) / 10).toFixed(1)
    : "4.8";

  // Implicitly online if isOnline is true or status indicates an active state.
  const isOnline = creator.isOnline || (creator.status && creator.status !== "offline");

  // For the Call Now button, we only allow if they are actually available ("online")
  const isAvailableForCall =
    user?.role === "fan" && creator.status === "online" && !outgoingCall;
  const isStreaming = creator.status === "streaming";
  const isJoinAction = actionText === "Join";

  const handleStartCall = (e) => {
    e.preventDefault();
    e.stopPropagation();

    // If streaming or explicit "Join Now", go to profile (to watch)
    if (isStreaming || isJoinAction) {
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

  const buttonEnabled = isAvailableForCall || isStreaming || isJoinAction;
  const avatarUrl =
    creator.profilePicture ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(
      creator.user?.name || "C"
    )}&background=8b5cf6&color=fff&size=128`;

  return (
    <div className="group relative rounded-2xl border border-[var(--border-main)] bg-[var(--surface-card)] p-4 transition-all duration-300 hover:border-purple-500/40 hover:shadow-xl hover:shadow-purple-500/5 hover:-translate-y-1 flex flex-col justify-between overflow-hidden">
      {/* Top Banner Indicator on Hover */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-purple-500/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

      {/* Main Clickable Header & Profile Section */}
      <Link
        to={`/creators/${creator.userId}`}
        className="block text-inherit no-underline"
      >
        <div className="flex items-start gap-3.5">
          {/* Avatar with Status Ring */}
          <div className="relative shrink-0">
            <div
              className={`w-16 h-16 rounded-full overflow-hidden p-0.5 transition-transform duration-300 group-hover:scale-105 ${
                isStreaming
                  ? "ring-2 ring-red-500 ring-offset-2 ring-offset-[var(--surface-card)] animate-pulse"
                  : isOnline
                  ? "ring-2 ring-emerald-500 ring-offset-2 ring-offset-[var(--surface-card)]"
                  : "ring-1 ring-[var(--border-main)]"
              }`}
            >
              <img
                src={avatarUrl}
                alt={creator.user?.name || "Creator"}
                className="w-full h-full object-cover rounded-full"
                onError={(e) => {
                  e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                    creator.user?.name || "C"
                  )}&background=8b5cf6&color=fff`;
                }}
              />
            </div>

            {/* Status dot overlay */}
            <span
              className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-[var(--surface-card)] ${
                isStreaming
                  ? "bg-red-500"
                  : isOnline
                  ? "bg-emerald-500"
                  : "bg-zinc-500"
              }`}
            />
          </div>

          {/* Name & Quick Metadata */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="font-bold text-base text-[var(--text-primary)] truncate group-hover:text-purple-400 transition-colors">
                  {creator.user?.name || "Creator"}
                </h3>
                <span
                  className="shrink-0 inline-flex items-center justify-center w-4 h-4 rounded-full bg-blue-500/20 text-blue-400 text-[10px]"
                  title="Verified Creator"
                >
                  <FiCheck className="w-2.5 h-2.5" />
                </span>
              </div>

              {/* Status Badge */}
              {isStreaming ? (
                <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-500/15 text-red-400 border border-red-500/30 animate-pulse">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                  LIVE
                </span>
              ) : isOnline ? (
                <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Online
                </span>
              ) : null}
            </div>

            {/* Bio Snippet */}
            <p className="mt-1 text-xs text-[var(--muted-text)] line-clamp-2 leading-relaxed">
              {creator.bio || "Available for private video calls & live streaming."}
            </p>

            {/* Quick Metrics: Rating & Followers */}
            <div className="mt-2.5 flex items-center gap-3 text-xs text-[var(--muted-text)]">
              <span className="flex items-center gap-1 font-semibold text-amber-400">
                <FiStar className="fill-amber-400 w-3.5 h-3.5" />
                <span>{rating}</span>
              </span>
              <span className="text-[var(--border-main)]">•</span>
              <span className="flex items-center gap-1">
                <FiUsers className="w-3.5 h-3.5" />
                <span>{creator.followerCount || 0}</span>
              </span>
              {ageString && (
                <>
                  <span className="text-[var(--border-main)]">•</span>
                  <span>{ageString}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Pricing / Rate Pill */}
        <div className="mt-3.5 pt-3 border-t border-[var(--border-main)] flex items-center justify-between">
          <span className="text-xs text-[var(--muted-text)] font-medium">
            Private Call Rate
          </span>
          <span className="text-sm font-bold text-purple-400 bg-purple-500/10 border border-purple-500/20 px-2.5 py-0.5 rounded-full">
            {creator.ratePerMinute || 0} pts
            <span className="text-[11px] font-normal text-[var(--muted-text)]">
              /min
            </span>
          </span>
        </div>
      </Link>

      {/* Action Buttons Row */}
      <div className="mt-3.5 pt-3 border-t border-[var(--border-main)] flex items-center gap-2">
        {/* Follow Button */}
        <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
          <FollowButton
            creatorUserId={creator.userId}
            initialFollowing={creator.following}
            followerCount={creator.followerCount}
            size="sm"
          />
        </div>

        {/* Call / Stream / Profile CTA */}
        {isStreaming ? (
          <button
            type="button"
            className="flex-1 py-2 px-3 rounded-xl font-semibold text-xs text-white bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 shadow-md shadow-red-500/25 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            onClick={handleStartCall}
            title="Join Live Stream"
          >
            <FiRadio className="w-3.5 h-3.5 animate-pulse" />
            Watch Live
          </button>
        ) : isJoinAction ? (
          <button
            type="button"
            className="flex-1 py-2 px-3 rounded-xl font-semibold text-xs text-white bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 shadow-md shadow-purple-500/25 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            onClick={handleStartCall}
            title="Join Session"
          >
            <FiPlay className="w-3.5 h-3.5" />
            Join
          </button>
        ) : isAvailableForCall ? (
          <button
            type="button"
            className="flex-1 py-2 px-3 rounded-xl font-semibold text-xs text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-md shadow-purple-500/25 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            onClick={handleStartCall}
            title={`Start private call at ${creator.ratePerMinute} pts/min`}
          >
            <FiPhoneCall className="w-3.5 h-3.5" />
            {actionText || "Call Now"}
          </button>
        ) : (
          <Link
            to={`/creators/${creator.userId}`}
            className="flex-1 py-2 px-3 rounded-xl font-semibold text-xs text-[var(--text-primary)] bg-[var(--surface-soft)] hover:bg-[var(--surface-input)] border border-[var(--border-main)] flex items-center justify-center gap-1.5 transition-all text-center no-underline"
          >
            <FiUser className="w-3.5 h-3.5 text-[var(--muted-text)]" />
            View Profile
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

export default CreatorListCard;
