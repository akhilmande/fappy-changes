import { FiCheck } from "react-icons/fi";
import { IoCheckmarkDone } from "react-icons/io5";

// Renders a single DM message bubble, aligned by sender with modern Fappy styling.
function MessageBubble({ message, isOwn, peerAvatar, peerName }) {
  const time = new Date(message.createdAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div
      className={`dm-bubble-row flex items-end gap-2 w-full my-1 sm:my-1.5 transition-opacity duration-200 ${
        isOwn ? "justify-end" : "justify-start"
      }`}
    >
      {/* Received message avatar */}
      {!isOwn && (
        <img
          src={
            peerAvatar ||
            `https://ui-avatars.com/api/?name=${encodeURIComponent(peerName || "U")}&background=8d5bff&color=fff`
          }
          alt={peerName || "User"}
          className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover shrink-0 mb-1 ring-1 ring-purple-500/20"
          onError={(e) => {
            e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(peerName || "U")}&background=8d5bff&color=fff`;
          }}
        />
      )}

      <div
        className={`dm-bubble-wrapper flex flex-col ${
          isOwn ? "items-end" : "items-start"
        } max-w-[85%] sm:max-w-[75%] md:max-w-[68%]`}
      >
        <div
          className={`dm-bubble px-4 py-2.5 sm:py-3 text-sm sm:text-[15px] leading-relaxed break-words whitespace-pre-wrap shadow-2xs transition-all ${
            isOwn
              ? "bg-purple-600 text-white rounded-2xl rounded-br-xs shadow-purple-600/10"
              : "bg-[var(--surface-main)] text-[var(--text-primary)] border border-[var(--border-main)] rounded-2xl rounded-bl-xs"
          }`}
        >
          <p className="m-0 select-text font-normal">{message.body}</p>

          <div
            className={`dm-bubble-meta flex items-center justify-end gap-1 mt-1 text-[10px] sm:text-[11px] select-none ${
              isOwn ? "text-purple-100/80" : "text-[var(--muted-text)]"
            }`}
          >
            <span>{time}</span>

            {isOwn && (
              <span className="inline-flex items-center ml-0.5" title={message.readAt ? "Seen" : "Delivered"}>
                {message.readAt ? (
                  <IoCheckmarkDone className="w-3.5 h-3.5 text-purple-200" />
                ) : (
                  <FiCheck className="w-3 h-3 text-purple-200/80" />
                )}
              </span>
            )}

            {message.status === "pending" && (
              <span className="inline-block animate-pulse text-[10px] ml-1" title="Sending…">
                ⏳
              </span>
            )}

            {message.status === "failed" && (
              <span className="text-red-300 font-bold text-xs ml-1" title={message.error || "Failed to send"}>
                ⚠️
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default MessageBubble;
