import { useSelector } from "react-redux";
import { FiCheck } from "react-icons/fi";

const formatConversationTime = (dateStr) => {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  const now = new Date();
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();

  if (isToday) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getDate() === yesterday.getDate() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getFullYear() === yesterday.getFullYear();

  if (isYesterday) {
    return "Yesterday";
  }

  return d.toLocaleDateString([], { month: "short", day: "numeric" });
};

// Premium conversation row for the messages inbox list.
function ConversationListItem({
  conversation,
  currentUserId,
  isSelected = false,
  isOnline = false,
  onClick,
}) {
  const unread = useSelector(
    (state) => state.dms.unreadByConversationId[conversation.id] ?? 0
  );

  const otherUser =
    conversation.viewer?.id === currentUserId
      ? conversation.creator
      : conversation.viewer;

  const isCreator = Boolean(
    conversation.creatorId && conversation.creatorId === otherUser?.id
  );

  const preview =
    conversation.lastMessagePreview?.body ||
    conversation.messages?.[0]?.body ||
    "No messages yet";

  const time = formatConversationTime(
    conversation.lastMessageAt || conversation.createdAt
  );

  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (onClick) onClick();
        }
      }}
      className={`dm-list-row group flex items-center gap-3 px-3.5 py-3 rounded-xl transition-all cursor-pointer select-none text-left border ${
        isSelected
          ? "bg-purple-50 dark:bg-purple-950/30 border-purple-300 dark:border-purple-800/60 shadow-2xs"
          : "border-transparent hover:bg-[var(--surface-soft)] hover:border-[var(--border-main)]/60"
      }`}
    >
      {/* Avatar Container with Online Indicator */}
      <div className="relative shrink-0">
        <img
          src={
            otherUser?.avatarUrl ||
            `https://ui-avatars.com/api/?name=${encodeURIComponent(
              otherUser?.name || "U"
            )}&background=8d5bff&color=fff`
          }
          alt={otherUser?.name || "User"}
          className={`w-11 h-11 rounded-full object-cover transition-transform group-hover:scale-102 ${
            isSelected ? "ring-2 ring-purple-500" : "ring-1 ring-purple-500/20"
          }`}
          onError={(e) => {
            e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
              otherUser?.name || "U"
            )}&background=8d5bff&color=fff`;
          }}
        />
        {isOnline && (
          <span
            className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-[var(--surface-main)] shadow-2xs"
            title="Online"
          />
        )}
      </div>

      {/* Info Container */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1 mb-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`text-sm truncate leading-tight ${
                unread > 0 || isSelected
                  ? "font-bold text-[var(--text-primary)]"
                  : "font-semibold text-[var(--text-primary)]"
              }`}
            >
              {otherUser?.name || "User"}
            </span>
            {isCreator && (
              <span
                className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-purple-600 text-white text-[9px] shadow-2xs shrink-0"
                title="Verified Creator"
              >
                <FiCheck className="w-2 h-2 stroke-[3]" />
              </span>
            )}
          </div>
          {time && (
            <span
              className={`text-[11px] shrink-0 ${
                unread > 0
                  ? "text-purple-600 dark:text-purple-400 font-semibold"
                  : "text-[var(--muted-text)]"
              }`}
            >
              {time}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <p
            className={`text-xs truncate m-0 ${
              unread > 0
                ? "font-semibold text-[var(--text-primary)]"
                : "text-[var(--muted-text)]"
            }`}
          >
            {preview}
          </p>

          {unread > 0 && (
            <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-600 text-white shrink-0 min-w-[18px] text-center shadow-2xs animate-pulse">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export default ConversationListItem;
