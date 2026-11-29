import { useEffect, useRef, useCallback, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { nanoid } from "@reduxjs/toolkit";
import { chatApi, callsApi, availabilityApi } from "../../api/client";
import { emitWithAck, getSocket } from "../../services/socket";
import {
  messagesLoaded,
  dmMessageQueued,
  dmMessageAdded,
  dmMessageFailed,
  activeConversationSet,
  unreadCleared,
  dmErrorSet,
  conversationsLoaded,
} from "../../features/chat/chatSlice";
import {
  outgoingCallStarted,
  outgoingCallCleared,
  callsErrorSet,
} from "../../features/calls/callsSlice";
import callErrorMessage from "../../features/calls/callErrorMessage";
import MessageBubble from "../../components/chat/MessageBubble";
import MessageComposer from "../../components/chat/MessageComposer";
import PrivateCallSelectionModal from "../../components/calls/PrivateCallSelectionModal";
import {
  FiArrowLeft,
  FiCheck,
  FiVideo,
  FiPhone,
  FiUser,
  FiAlertCircle,
  FiRefreshCw,
  FiArrowUp,
} from "react-icons/fi";
import { IoChatbubbleEllipses } from "react-icons/io5";

// Date comparison helper for grouping messages by day
const isSameDay = (d1, d2) => {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
};

const formatDateDivider = (dateStr) => {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  const now = new Date();
  if (isSameDay(d, now)) return "Today";

  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, yesterday)) return "Yesterday";

  return d.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: d.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
};

function ConversationView({
  conversationId: propConversationId,
  onBack: propOnBack,
  isEmbedded = false,
}) {
  const { conversationId: paramConversationId } = useParams();
  const conversationId = propConversationId || paramConversationId;
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { token, user } = useSelector((state) => state.auth);
  const bucket = useSelector(
    (state) => state.dms.messagesByConversationId[conversationId]
  );
  const typing = useSelector(
    (state) => state.dms.typingByConversationId[conversationId]
  );
  const conversations = useSelector((state) => state.dms.conversations);
  const bottomRef = useRef(null);
  const messageAreaRef = useRef(null);
  const loadingOlderRef = useRef(false);

  const [loadingInitial, setLoadingInitial] = useState(!bucket?.loaded);
  const [loadError, setLoadError] = useState(null);
  const [presence, setPresence] = useState(null);
  const [composerStarter, setComposerStarter] = useState("");
  const [isCalling, setIsCalling] = useState(false);
  const [showCallModal, setShowCallModal] = useState(false);

  const conversation = conversations.find((c) => c.id === conversationId);
  const otherUser =
    conversation?.viewer?.id === user?.id
      ? conversation?.creator
      : conversation?.viewer;

  const isOtherUserCreator = Boolean(
    conversation?.creatorId && conversation.creatorId === otherUser?.id
  );

  // Mark this conversation active (for unread suppression in useSocket).
  useEffect(() => {
    dispatch(activeConversationSet(conversationId));
    dispatch(unreadCleared(conversationId));
    return () => dispatch(activeConversationSet(null));
  }, [dispatch, conversationId]);

  // Ensure conversation metadata is loaded even on hard page reload
  useEffect(() => {
    if (!token) return;
    if (conversations.length === 0) {
      chatApi
        .listConversations(token)
        .then(({ data }) => dispatch(conversationsLoaded(data.data)))
        .catch(() => null);
    }
  }, [dispatch, token, conversations.length]);

  // Presence status polling & realtime stream events
  useEffect(() => {
    if (!otherUser?.id || !token) return undefined;
    let cancelled = false;

    const fetchStatus = async () => {
      try {
        const { data } = await availabilityApi.status(token, otherUser.id);
        if (!cancelled) {
          const s = data.data?.status || (data.data?.isOnline ? "online" : "offline");
          setPresence({
            status: s,
            isOnline: Boolean(data.data?.isOnline || s === "online" || s === "streaming"),
          });
        }
      } catch {
        if (!cancelled) setPresence({ status: "offline", isOnline: false });
      }
    };

    fetchStatus();
    const interval = setInterval(fetchStatus, 15000);

    const onStarted = (e) => {
      if (e.detail?.hostUserId === otherUser.id) {
        setPresence({ status: "streaming", isOnline: true });
      }
    };
    const onEnded = (e) => {
      if (e.detail?.hostUserId === otherUser.id) {
        fetchStatus();
      }
    };
    window.addEventListener("stream:started", onStarted);
    window.addEventListener("stream:ended", onEnded);

    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener("stream:started", onStarted);
      window.removeEventListener("stream:ended", onEnded);
    };
  }, [otherUser?.id, token]);

  // Join socket room and load initial messages.
  const loadInitialMessages = useCallback(async () => {
    if (!token || !conversationId) return;
    setLoadingInitial(true);
    setLoadError(null);
    try {
      const { data } = await chatApi.listMessages(token, conversationId, { limit: 50 });
      dispatch(
        messagesLoaded({
          conversationId,
          messages: data.data.messages,
          nextCursor: data.data.nextCursor,
        })
      );
    } catch (err) {
      const errMsg = err.response?.data?.message || "Failed to load messages";
      setLoadError(errMsg);
      dispatch(dmErrorSet(errMsg));
    } finally {
      setLoadingInitial(false);
    }
  }, [conversationId, dispatch, token]);

  useEffect(() => {
    if (!token || !conversationId) return;
    let cancelled = false;

    const socket = getSocket();
    if (socket) {
      socket.emit("dm:join", { conversationId });
    }

    if (!bucket?.loaded) {
      loadInitialMessages();
    } else {
      setLoadingInitial(false);
    }

    // Mark as read when opened
    chatApi.markRead(token, conversationId).catch(() => null);
    if (socket) socket.emit("dm:read", { conversationId });

    return () => {
      cancelled = true;
    };
  }, [token, conversationId, bucket?.loaded, loadInitialMessages]);

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    if (bucket?.messages?.length) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [bucket?.messages?.length]);

  // Infinite scroll up — load older messages when user scrolls to top
  const handleScroll = useCallback(
    async (e) => {
      if (e.target.scrollTop !== 0) return;
      if (!bucket?.nextCursor || loadingOlderRef.current) return;
      loadingOlderRef.current = true;
      const prevScrollHeight = e.target.scrollHeight;

      try {
        const { data } = await chatApi.listMessages(token, conversationId, {
          cursor: bucket.nextCursor,
          limit: 50,
        });
        dispatch(
          messagesLoaded({
            conversationId,
            messages: data.data.messages,
            nextCursor: data.data.nextCursor,
          })
        );
        // Maintain scroll position after prepending older messages
        setTimeout(() => {
          if (messageAreaRef.current) {
            messageAreaRef.current.scrollTop =
              messageAreaRef.current.scrollHeight - prevScrollHeight;
          }
        }, 50);
      } catch {
        // silent — user can retry scrolling
      } finally {
        loadingOlderRef.current = false;
      }
    },
    [dispatch, token, conversationId, bucket?.nextCursor]
  );

  const handleSend = useCallback(
    async (body) => {
      const clientMsgId = nanoid();
      const optimistic = {
        id: clientMsgId,
        clientMsgId,
        conversationId,
        senderId: user.id,
        senderRole: user.role,
        body,
        createdAt: new Date().toISOString(),
        readAt: null,
        status: "pending",
      };
      dispatch(dmMessageQueued({ conversationId, message: optimistic }));

      try {
        const socket = getSocket();
        if (socket?.connected) {
          const res = await emitWithAck("dm:message", { conversationId, body, clientMsgId });
          if (!res.ok) throw new Error(res.reason || "Send failed");
          dispatch(
            dmMessageAdded({
              conversationId,
              message: { ...res.message, clientMsgId },
            })
          );
        } else {
          // Fallback to REST if socket is unavailable.
          const { data } = await chatApi.sendMessage(token, conversationId, {
            body,
            clientMsgId,
          });
          dispatch(
            dmMessageAdded({
              conversationId,
              message: { ...data.data, clientMsgId },
            })
          );
        }
      } catch (err) {
        dispatch(
          dmMessageFailed({
            conversationId,
            clientMsgId,
            reason: err.message || "Failed to send",
          })
        );
      }
    },
    [dispatch, token, conversationId, user]
  );

  const handleTyping = useCallback(
    (isTyping) => {
      const socket = getSocket();
      if (socket?.connected) {
        socket.emit("dm:typing", { conversationId, isTyping });
      }
    },
    [conversationId]
  );

  // Call Initiation action if otherUser is a creator
  const handleStartCall = async (callType = "PRIVATE_CALL") => {
    if (!otherUser?.id || !token || isCalling) return;
    setIsCalling(true);
    try {
      const { data } = await callsApi.initiate(token, {
        callType,
        calleeUserId: otherUser.id,
      });
      const call = data.data;

      dispatch(
        outgoingCallStarted({
          callId: call.id,
          channelName: call.channelName,
          calleeUserId: otherUser.id,
          calleeName: otherUser.name || "Creator",
          callType,
          status: "calling",
        })
      );

      try {
        await emitWithAck("call:invite", {
          callId: call.id,
          calleeUserId: otherUser.id,
          callerName: user?.name || "A viewer",
          callType,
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
    } finally {
      setIsCalling(false);
    }
  };

  const isTypingVisible = typing && typing.until > Date.now();
  const messages = bucket?.messages ?? [];

  // Group messages chronologically with date dividers
  const messageItemsWithDates = [];
  let lastDateString = null;

  messages.forEach((msg, idx) => {
    const msgDate = new Date(msg.createdAt);
    const dateStr = msgDate.toDateString();

    if (dateStr !== lastDateString) {
      lastDateString = dateStr;
      messageItemsWithDates.push({
        type: "divider",
        id: `divider-${dateStr}-${idx}`,
        label: formatDateDivider(msg.createdAt),
      });
    }

    messageItemsWithDates.push({
      type: "message",
      id: msg.clientMsgId || msg.id,
      message: msg,
    });
  });

  // Presence text & badge
  const presenceText =
    presence?.status === "streaming"
      ? "Streaming Live"
      : presence?.status === "in_call"
      ? "In a call"
      : presence?.status === "online" || presence?.isOnline
      ? "Online"
      : "Offline";

  return (
    <div
      className={`dm-chat-workspace w-full flex flex-col overflow-hidden select-none ${
        isEmbedded
          ? "h-full bg-[var(--surface-main)] rounded-none border-0 shadow-none"
          : "max-w-[1240px] mx-auto my-2 sm:my-3 lg:my-4 h-[calc(100dvh-80px)] sm:h-[calc(100dvh-92px)] bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl shadow-sm"
      }`}
    >
      {/* ─────────────────────────────────────────────────────────────
          1. CHAT HEADER
      ───────────────────────────────────────────────────────────── */}
      <header className="dm-chat-header flex items-center justify-between px-3.5 sm:px-6 py-3 sm:py-3.5 bg-[var(--surface-main)] border-b border-[var(--border-main)] shrink-0 gap-3 z-10">
        {/* Left: Back button + Peer Info */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => (propOnBack ? propOnBack() : navigate("/messages"))}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-soft)] text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:border-purple-400 hover:text-purple-600 transition-all cursor-pointer shadow-2xs group shrink-0 ${
              isEmbedded ? "md:hidden" : ""
            }`}
            title="Back to messages inbox"
            aria-label="Back to messages"
          >
            <FiArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
            <span className="hidden sm:inline">Back</span>
          </button>

          <div
            className={`h-5 w-px bg-[var(--border-main)] shrink-0 hidden sm:block ${
              isEmbedded ? "md:hidden" : ""
            }`}
          />

          {otherUser ? (
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div
                className="relative shrink-0 cursor-pointer"
                onClick={() => {
                  if (isOtherUserCreator) navigate(`/creators/${otherUser.id}`);
                }}
                title={isOtherUserCreator ? "View creator profile" : otherUser.name}
              >
                <img
                  src={
                    otherUser.avatarUrl ||
                    `https://ui-avatars.com/api/?name=${encodeURIComponent(
                      otherUser.name || "U"
                    )}&background=8d5bff&color=fff`
                  }
                  alt={otherUser.name || "User"}
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover ring-2 ring-purple-500/20"
                  onError={(e) => {
                    e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                      otherUser.name || "U"
                    )}&background=8d5bff&color=fff`;
                  }}
                />
                {/* Real Online/Presence indicator dot on avatar */}
                <span
                  className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-[var(--surface-main)] ${
                    presence?.status === "streaming"
                      ? "bg-red-500 animate-pulse"
                      : presence?.status === "in_call"
                      ? "bg-amber-500"
                      : presence?.status === "online" || presence?.isOnline
                      ? "bg-emerald-500"
                      : "bg-slate-400"
                  }`}
                  title={presenceText}
                />
              </div>

              <div className="min-w-0 flex flex-col justify-center">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`font-bold text-sm sm:text-base text-[var(--text-primary)] truncate ${
                      isOtherUserCreator ? "hover:text-purple-600 transition-colors cursor-pointer" : ""
                    }`}
                    onClick={() => {
                      if (isOtherUserCreator) navigate(`/creators/${otherUser.id}`);
                    }}
                  >
                    {otherUser.name || "User"}
                  </span>
                  {isOtherUserCreator && (
                    <span
                      className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-purple-600 text-white text-[10px] shadow-2xs shrink-0"
                      title="Verified Creator"
                    >
                      <FiCheck className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-xs text-[var(--muted-text)] font-medium">
                  {isTypingVisible ? (
                    <span className="text-purple-600 dark:text-purple-400 font-semibold animate-pulse">
                      typing…
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 truncate">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          presence?.status === "streaming"
                            ? "bg-red-500 animate-pulse"
                            : presence?.status === "in_call"
                            ? "bg-amber-500"
                            : presence?.status === "online" || presence?.isOnline
                            ? "bg-emerald-500"
                            : "bg-slate-400"
                        }`}
                      />
                      <span className="truncate">{presenceText}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-purple-500/10 animate-pulse" />
              <div className="h-4 w-28 bg-purple-500/10 rounded animate-pulse" />
            </div>
          )}
        </div>

        {/* Right: Header Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Call action: Opens call selection modal with Audio/Video rates & points balance */}
          {isOtherUserCreator && user?.id !== otherUser?.id && (
            <button
              type="button"
              onClick={() => setShowCallModal(true)}
              disabled={isCalling}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800/50 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 text-xs sm:text-sm font-semibold hover:bg-purple-100 dark:hover:bg-purple-900/60 active:scale-95 transition-all cursor-pointer shadow-2xs disabled:opacity-50"
              title="Start 1-on-1 Call"
            >
              <FiPhone className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              <span className="hidden sm:inline">Call</span>
            </button>
          )}

          {/* View Profile Action: When other user is a creator */}
          {isOtherUserCreator && (
            <button
              type="button"
              onClick={() => navigate(`/creators/${otherUser.id}`)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--surface-soft)] text-[var(--text-primary)] text-xs sm:text-sm font-semibold hover:border-purple-400 hover:text-purple-600 active:scale-95 transition-all cursor-pointer shadow-2xs"
              title="View creator profile"
            >
              <FiUser className="w-3.5 h-3.5 text-[var(--muted-text)]" />
              <span className="hidden md:inline">View Profile</span>
            </button>
          )}
        </div>
      </header>

      {/* ─────────────────────────────────────────────────────────────
          2. MESSAGE AREA
      ───────────────────────────────────────────────────────────── */}
      <div
        ref={messageAreaRef}
        onScroll={handleScroll}
        className="dm-messages-area flex-1 overflow-y-auto px-4 sm:px-7 py-4 sm:py-6 flex flex-col justify-start gap-1 select-text"
      >
        {/* Load older messages button / indicator */}
        {bucket?.nextCursor && (
          <div className="flex justify-center mb-3">
            <button
              type="button"
              onClick={() => {
                const syntheticEvent = { target: { scrollTop: 0, scrollHeight: messageAreaRef.current?.scrollHeight || 0 } };
                handleScroll(syntheticEvent);
              }}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium text-[var(--muted-text)] bg-[var(--surface-main)] hover:bg-purple-50 dark:hover:bg-purple-950/40 border border-[var(--border-main)] hover:text-purple-600 transition-all shadow-2xs cursor-pointer"
            >
              <FiArrowUp className="w-3 h-3" />
              <span>Scroll up for older messages</span>
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {loadingInitial && messages.length === 0 && (
          <div className="flex-1 flex flex-col justify-end space-y-4 py-4 animate-pulse">
            <div className="flex items-end gap-2 max-w-[65%]">
              <div className="w-8 h-8 rounded-full bg-purple-500/10 shrink-0" />
              <div className="h-12 w-48 bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl rounded-bl-xs" />
            </div>
            <div className="flex justify-end">
              <div className="h-14 w-56 bg-purple-600/20 rounded-2xl rounded-br-xs" />
            </div>
            <div className="flex items-end gap-2 max-w-[70%]">
              <div className="w-8 h-8 rounded-full bg-purple-500/10 shrink-0" />
              <div className="h-16 w-64 bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl rounded-bl-xs" />
            </div>
          </div>
        )}

        {/* Error State */}
        {loadError && (
          <div className="my-auto mx-auto max-w-md p-4 rounded-2xl border border-red-500/20 bg-red-500/10 text-red-600 dark:text-red-400 flex flex-col items-center text-center gap-3">
            <FiAlertCircle className="w-8 h-8 shrink-0 text-red-500" />
            <div>
              <p className="font-semibold text-sm">{loadError}</p>
              <p className="text-xs text-[var(--muted-text)] mt-1">
                Could not retrieve messages for this conversation.
              </p>
            </div>
            <button
              type="button"
              onClick={loadInitialMessages}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-red-500 text-white text-xs font-semibold hover:bg-red-600 transition-all cursor-pointer shadow-xs"
            >
              <FiRefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* ─────────────────────────────────────────────────────────
            3. EMPTY STATE (When no messages exist)
        ───────────────────────────────────────────────────────── */}
        {!loadingInitial && !loadError && messages.length === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center my-auto animate-fadeIn">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-purple-500/10 border border-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center shadow-sm mb-4">
              <IoChatbubbleEllipses className="w-8 h-8 sm:w-10 sm:h-10 text-purple-600 dark:text-purple-400" />
            </div>

            <h3 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] mb-1.5 tracking-tight">
              Start a conversation
            </h3>

            <p className="text-xs sm:text-sm text-[var(--muted-text)] max-w-xs sm:max-w-sm mb-6 leading-relaxed">
              Send a message to start chatting with {otherUser?.name || "Demo"}.
            </p>

            {/* Quick conversation starter chips */}
            <div className="flex flex-wrap items-center justify-center gap-2 max-w-md">
              {[
                "👋 Say hello",
                "✨ Loving your work!",
                "💬 Just saying hi!",
              ].map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => setComposerStarter(starter)}
                  className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-[var(--surface-main)] hover:bg-purple-50 dark:hover:bg-purple-950/40 border border-[var(--border-main)] hover:border-purple-400 text-[var(--text-primary)] hover:text-purple-600 transition-all cursor-pointer shadow-2xs active:scale-95"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Render message list with date grouping */}
        {!loadingInitial &&
          messages.length > 0 &&
          messageItemsWithDates.map((item) => {
            if (item.type === "divider") {
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-center my-3 sm:my-4 select-none"
                >
                  <div className="h-px bg-[var(--border-main)]/60 flex-1 max-w-[60px] sm:max-w-[120px]" />
                  <span className="mx-3 px-3 py-0.5 text-[10px] sm:text-[11px] font-semibold text-[var(--muted-text)] bg-[var(--surface-main)] border border-[var(--border-main)] rounded-full shadow-2xs">
                    {item.label}
                  </span>
                  <div className="h-px bg-[var(--border-main)]/60 flex-1 max-w-[60px] sm:max-w-[120px]" />
                </div>
              );
            }

            return (
              <MessageBubble
                key={item.id}
                message={item.message}
                isOwn={item.message.senderId === user?.id}
                peerAvatar={otherUser?.avatarUrl}
                peerName={otherUser?.name}
              />
            );
          })}

        {/* Typing indicator bubble */}
        {isTypingVisible && (
          <div className="flex items-end gap-2 my-1 animate-fadeIn">
            <img
              src={
                otherUser?.avatarUrl ||
                `https://ui-avatars.com/api/?name=${encodeURIComponent(
                  otherUser?.name || "U"
                )}&background=8d5bff&color=fff`
              }
              alt={otherUser?.name || "User"}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover shrink-0 ring-1 ring-purple-500/20 mb-1"
            />
            <div className="bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl rounded-bl-xs px-3.5 py-2.5 flex items-center gap-1.5 shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-bounce [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-bounce [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-bounce" />
              <span className="text-xs text-[var(--muted-text)] font-medium ml-1">
                {otherUser?.name || "They"} is typing…
              </span>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* ─────────────────────────────────────────────────────────────
          4. MESSAGE COMPOSER
      ───────────────────────────────────────────────────────────── */}
      <MessageComposer
        onSend={handleSend}
        onTyping={handleTyping}
        starterText={composerStarter}
        onStarterCleared={() => setComposerStarter("")}
      />

      {/* Private 1:1 Call Selection Modal */}
      {isOtherUserCreator && otherUser && (
        <PrivateCallSelectionModal
          isOpen={showCallModal}
          onClose={() => setShowCallModal(false)}
          creator={otherUser}
          onConfirm={(callType) => {
            setShowCallModal(false);
            handleStartCall(callType);
          }}
        />
      )}
    </div>
  );
}

export default ConversationView;
