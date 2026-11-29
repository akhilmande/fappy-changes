import { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import useCallChat from "../../hooks/useCallChat";

// In-call chat — sits beside the audio call stage (and can be added to the
// video call screen later). Owns its input state; messages + typing come
// from the redux callsSlice via useCallChat.
function CallChatPanel() {
  const activeCall = useSelector((state) => state.calls.activeCall);
  const currentUser = useSelector((state) => state.auth.user);
  const { messages, typingPeer, sendMessage, setTyping } = useCallChat();

  const [draft, setDraft] = useState("");
  const listRef = useRef(null);

  // Stick to the bottom whenever a new message arrives.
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
    <aside className="call-chat-panel" aria-label="In-call chat">
      <header className="call-chat-header">
        <span className="call-chat-title">Chat</span>
        <span className="call-chat-peer muted">with {peerLabel}</span>
      </header>

      <div ref={listRef} className="call-chat-list" role="log" aria-live="polite">
        {messages.length === 0 ? (
          <p className="muted call-chat-empty">No messages yet — say hi.</p>
        ) : (
          messages.map((m) => (
            <div
              key={m.id || m.clientId}
              className={`call-chat-bubble ${isMine(m) ? "mine" : "theirs"} status-${m.status || "sent"}`}
            >
              <span className="call-chat-body">{m.body}</span>
              <span className="call-chat-meta">
                {new Date(m.createdAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                {isMine(m) && m.status === "pending" && " • sending"}
                {isMine(m) && m.status === "failed" && " • failed"}
                {isMine(m) && m.status === "sent" && m.readAt && " • seen"}
              </span>
            </div>
          ))
        )}
        {typingPeer && (
          <div className="call-chat-typing muted">{peerLabel} is typing…</div>
        )}
      </div>

      <form className="call-chat-form" onSubmit={handleSubmit}>
        <input
          type="text"
          className="call-chat-input"
          placeholder="Type a message"
          value={draft}
          onChange={handleChange}
          maxLength={2000}
          autoComplete="off"
        />
        <button type="submit" className="btn primary" disabled={!draft.trim()}>
          Send
        </button>
      </form>
    </aside>
  );
}

export default CallChatPanel;
