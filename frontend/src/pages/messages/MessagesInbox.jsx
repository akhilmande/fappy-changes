import { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { chatApi, availabilityApi } from "../../api/client";
import { getSocket } from "../../services/socket";
import {
  conversationsLoaded,
  dmStatusSet,
  dmErrorSet,
} from "../../features/chat/chatSlice";
import ConversationListItem from "../../components/chat/ConversationListItem";
import ConversationView from "./ConversationView";
import {
  FiSearch,
  FiX,
  FiAlertCircle,
  FiRefreshCw,
  FiLock,
} from "react-icons/fi";
import { IoChatbubbleEllipses } from "react-icons/io5";

function MessagesInbox() {
  const { conversationId } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { token, user } = useSelector((state) => state.auth);
  const { conversations, status, error } = useSelector((state) => state.dms);

  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState("all"); // "all" | "unread"
  const [onlineUserIds, setOnlineUserIds] = useState(new Set());

  // Total unread messages count across all conversations
  const totalUnread = useSelector((state) =>
    Object.values(state.dms.unreadByConversationId).reduce(
      (sum, n) => sum + (n || 0),
      0
    )
  );

  // Fetch initial conversations
  const fetchConversations = async () => {
    if (!token) return;
    dispatch(dmStatusSet("loading"));
    try {
      const { data } = await chatApi.listConversations(token);
      dispatch(conversationsLoaded(data.data));
    } catch (err) {
      dispatch(
        dmErrorSet(err.response?.data?.message || "Failed to load messages")
      );
    }
  };

  useEffect(() => {
    fetchConversations();
  }, [dispatch, token]);

  // Online creators presence polling & socket updates
  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    const fetchOnline = async () => {
      try {
        const { data } = await availabilityApi.online(token, { limit: 50 });
        if (!cancelled) {
          const list = data.data?.creators || data.data || [];
          const ids = new Set(list.map((c) => c.userId || c.id));
          setOnlineUserIds(ids);
        }
      } catch {
        // silent
      }
    };

    fetchOnline();
    const interval = setInterval(fetchOnline, 20000);

    const socket = getSocket();
    if (socket) {
      socket.on("availability:update", fetchOnline);
    }

    return () => {
      cancelled = true;
      clearInterval(interval);
      if (socket) {
        socket.off("availability:update", fetchOnline);
      }
    };
  }, [token]);

  // Filter & search conversations
  const filteredConversations = useMemo(() => {
    return conversations.filter((conv) => {
      const otherUser =
        conv.viewer?.id === user?.id ? conv.creator : conv.viewer;
      const otherName = otherUser?.name || "";
      const lastMsg =
        conv.lastMessagePreview?.body || conv.messages?.[0]?.body || "";

      // Search match
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        otherName.toLowerCase().includes(q) ||
        lastMsg.toLowerCase().includes(q);

      if (!matchesSearch) return false;

      // Unread filter
      if (filter === "unread") {
        const unreadCount = conv.unreadCount ?? 0;
        return unreadCount > 0;
      }

      return true;
    });
  }, [conversations, user?.id, searchQuery, filter]);

  const activeConversationId = conversationId;

  return (
    <div className="dm-inbox-workspace w-full max-w-[1240px] mx-auto my-2 sm:my-3 lg:my-4 h-[calc(100dvh-80px)] sm:h-[calc(100dvh-92px)] bg-[var(--surface-main)] border border-[var(--border-main)] rounded-2xl shadow-sm overflow-hidden flex flex-col md:flex-row select-none">
      {/* ─────────────────────────────────────────────────────────────
          LEFT PANEL: Conversation List Sidebar (340–380px on desktop)
      ───────────────────────────────────────────────────────────── */}
      <aside
        className={`dm-inbox-sidebar w-full md:w-[340px] lg:w-[380px] shrink-0 border-r border-[var(--border-main)] flex flex-col h-full bg-[var(--surface-main)] ${
          activeConversationId ? "hidden md:flex" : "flex"
        }`}
      >
        {/* Sidebar Header */}
        <div className="dm-sidebar-header p-4 pb-3 border-b border-[var(--border-main)] space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
                Messages
              </h1>
              {conversations.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-purple-500/10 text-purple-700 dark:text-purple-300">
                  {conversations.length}
                </span>
              )}
            </div>

            {totalUnread > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-600 text-white shadow-2xs animate-pulse">
                {totalUnread} new
              </span>
            )}
          </div>

          {/* Search Bar */}
          <div className="relative flex items-center bg-[var(--surface-soft)] border border-[var(--border-main)] focus-within:border-purple-500 focus-within:ring-2 focus-within:ring-purple-500/20 rounded-xl px-3 py-2 transition-all">
            <FiSearch className="w-4 h-4 text-[var(--muted-text)] shrink-0 mr-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search conversations…"
              className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--muted-text)] outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-[var(--muted-text)] hover:text-[var(--text-primary)] p-0.5 cursor-pointer ml-1"
                aria-label="Clear search"
              >
                <FiX className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Tabs ("All" & "Unread") */}
          <div className="flex items-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                filter === "all"
                  ? "bg-purple-600 text-white shadow-2xs"
                  : "bg-[var(--surface-soft)] text-[var(--muted-text)] hover:text-[var(--text-primary)]"
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilter("unread")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                filter === "unread"
                  ? "bg-purple-600 text-white shadow-2xs"
                  : "bg-[var(--surface-soft)] text-[var(--muted-text)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span>Unread</span>
              {totalUnread > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    filter === "unread"
                      ? "bg-white text-purple-600"
                      : "bg-purple-600 text-white"
                  }`}
                >
                  {totalUnread}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Sidebar Conversation List Area */}
        <div className="dm-sidebar-list flex-1 overflow-y-auto p-2 sm:p-2.5 space-y-1">
          {/* Skeleton Loading State */}
          {status === "loading" && conversations.length === 0 && (
            <div className="space-y-2 p-2 animate-pulse">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="flex items-center gap-3 p-3 rounded-xl bg-[var(--surface-soft)]"
                >
                  <div className="w-11 h-11 rounded-full bg-purple-500/10 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-28 bg-purple-500/10 rounded" />
                    <div className="h-3 w-40 bg-purple-500/10 rounded" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Error State */}
          {error && (
            <div className="m-2 p-3.5 rounded-xl border border-red-500/20 bg-red-500/10 text-red-600 dark:text-red-400 text-xs flex flex-col items-center gap-2 text-center">
              <div className="flex items-center gap-1.5">
                <FiAlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={fetchConversations}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-red-500 text-white font-semibold cursor-pointer text-xs"
              >
                <FiRefreshCw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Empty Search / Filter Results */}
          {status !== "loading" &&
            filteredConversations.length === 0 &&
            conversations.length > 0 && (
              <div className="p-6 text-center text-xs text-[var(--muted-text)] space-y-2">
                <p>No conversations match your filter.</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setFilter("all");
                  }}
                  className="text-purple-600 dark:text-purple-400 font-semibold hover:underline cursor-pointer"
                >
                  Reset filters
                </button>
              </div>
            )}

          {/* Empty Inbox State */}
          {status !== "loading" &&
            conversations.length === 0 &&
            !error && (
              <div className="p-8 text-center text-xs text-[var(--muted-text)] flex flex-col items-center gap-2">
                <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center mb-1">
                  <IoChatbubbleEllipses className="w-6 h-6" />
                </div>
                <p className="font-bold text-sm text-[var(--text-primary)]">
                  No conversations yet
                </p>
                <p className="max-w-[200px] leading-relaxed">
                  Connect with creators across Fappy to start direct messaging.
                </p>
              </div>
            )}

          {/* Conversation Rows */}
          {filteredConversations.map((conv) => {
            const other =
              conv.viewer?.id === user?.id ? conv.creator : conv.viewer;
            const isPeerOnline = Boolean(
              other?.id && onlineUserIds.has(other.id)
            );

            return (
              <ConversationListItem
                key={conv.id}
                conversation={conv}
                currentUserId={user?.id}
                isSelected={conv.id === activeConversationId}
                isOnline={isPeerOnline}
                onClick={() => navigate(`/messages/${conv.id}`)}
              />
            );
          })}
        </div>
      </aside>

      {/* ─────────────────────────────────────────────────────────────
          RIGHT PANEL: Active Conversation View or Empty State
      ───────────────────────────────────────────────────────────── */}
      <main
        className={`dm-inbox-main flex-1 flex flex-col h-full overflow-hidden bg-[var(--surface-main)] ${
          activeConversationId ? "flex" : "hidden md:flex"
        }`}
      >
        {activeConversationId ? (
          <ConversationView
            conversationId={activeConversationId}
            isEmbedded={true}
            onBack={() => navigate("/messages")}
          />
        ) : (
          /* Empty Right-Panel State when no conversation is selected */
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center my-auto animate-fadeIn select-none">
            <div className="w-20 h-20 rounded-3xl bg-purple-500/10 border border-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center shadow-sm mb-4">
              <IoChatbubbleEllipses className="w-10 h-10 text-purple-600 dark:text-purple-400" />
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] mb-2 tracking-tight">
              Your messages
            </h2>

            <p className="text-sm text-[var(--muted-text)] max-w-sm mb-6 leading-relaxed">
              Select a conversation from the sidebar to read messages and start chatting.
            </p>

            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs text-[var(--muted-text)] bg-[var(--surface-soft)] border border-[var(--border-main)] shadow-2xs">
              <FiLock className="w-3.5 h-3.5 text-purple-500" />
              <span>Private & encrypted creator messaging</span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default MessagesInbox;
