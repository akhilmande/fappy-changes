import { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { FiMessageSquare, FiSend, FiX } from "react-icons/fi";
import useCallChat from "../../hooks/useCallChat";

// In-call chat overlay — owns its draft input state while messages & typing
// sync through Redux + Socket.IO via useCallChat.
function CallChatPanel({ onClose }) {
  const activeCall = useSelector((state) => state.calls.activeCall);
  const currentUser = useSelector((state) => state.auth.user);
  const { messages, typingPeer, sendMessage, retryMessage, setTyping } = useCallChat();

  const [draft, setDraft] = useState("");
  const listRef = useRef(null);

  // Stick to the bottom whenever a new message or typing indicator arrives.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, typingPeer]);

  const peerLabel = useMemo(() => activeCall?.peerName || "Peer", [activeCall]);

  if (!activeCall) return null;

  const isMine = (m) => m.senderId === "self" || m.senderId === currentUser?.id;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    setTyping(false);
    await sendMessage(body);
  };

  const handleChange = (e) => {
    const next = e.target.value;
    setDraft(next);
    setTyping(next.length > 0);
  };

  return (
    <aside
      className="h-full min-h-0 flex flex-col bg-slate-900/95 text-white select-text"
      aria-label="In-call chat"
    >
      <header className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 bg-slate-950/40">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span className="text-sm font-bold text-white">Chat</span>
              <span className="text-xs text-slate-400 truncate">with {peerLabel}</span>
            </div>
            {typingPeer && (
              <p className="text-[11px] text-purple-300 leading-tight">typing…</p>
            )}
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
            title="Close chat"
            aria-label="Close chat"
          >
            <FiX className="w-4 h-4" />
          </button>
        )}
      </header>

      <div
        ref={listRef}
        className="flex-1 min-h-0 overflow-y-auto px-4 py-3 flex flex-col gap-2.5"
        role="log"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <div className="m-auto flex flex-col items-center justify-center text-center px-4 py-6 gap-2">
            <div className="w-10 h-10 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-400">
              <FiMessageSquare className="w-5 h-5" />
            </div>
            <p className="text-xs text-slate-400">No messages yet — say hi.</p>
          </div>
        ) : (
          messages.map((m) => {
            const mine = isMine(m);
            return (
              <div
                key={m.id || m.clientId}
                className={`max-w-[82%] px-3 py-2 rounded-2xl flex flex-col gap-1 break-words text-xs sm:text-sm leading-snug ${
                  mine
                    ? "self-end bg-purple-600 text-white rounded-br-xs shadow-sm"
                    : "self-start bg-white/10 text-slate-100 border border-white/10 rounded-bl-xs"
                } ${m.status === "pending" ? "opacity-70" : ""} ${
                  m.status === "failed" ? "border border-red-500" : ""
                }`}
              >
                <span>{m.body}</span>
                <span
                  className={`text-[10px] opacity-75 ${
                    mine ? "self-end text-purple-100" : "self-start text-slate-400"
                  }`}
                >
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {mine && m.status === "pending" && " • sending"}
                  {mine && m.status === "failed" && (
                    <>
                      {` • failed${m.error ? ` (${m.error})` : ""}`}
                      {" · "}
                      <button
                        type="button"
                        onClick={() => retryMessage(m)}
                        className="underline font-semibold text-white hover:text-purple-200 cursor-pointer"
                      >
                        Retry
                      </button>
                    </>
                  )}
                  {mine && m.status === "sent" && m.readAt && " • seen"}
                </span>
              </div>
            );
          })
        )}
        {typingPeer && (
          <div className="self-start text-[11px] text-slate-400 px-2 py-1">
            {peerLabel} is typing…
          </div>
        )}
      </div>

      <form
        className="shrink-0 flex items-center gap-2 p-3 border-t border-white/10 bg-slate-950/60"
        onSubmit={handleSubmit}
      >
        <input
          type="text"
          className="flex-1 min-w-0 px-3.5 py-2 rounded-xl !bg-white/10 !border !border-white/15 text-xs sm:text-sm !text-white placeholder:text-slate-400 outline-none focus:!border-purple-400"
          placeholder="Type a message..."
          value={draft}
          onChange={handleChange}
          maxLength={2000}
          autoComplete="off"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:hover:bg-purple-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
          title="Send message"
          aria-label="Send message"
        >
          <FiSend className="w-3.5 h-3.5" />
          <span>Send</span>
        </button>
      </form>
    </aside>
  );
}

export default CallChatPanel;
