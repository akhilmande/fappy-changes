import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { emitWithAck } from "../../services/socket";
import { giftsApi } from "../../api/client";
import { toastShown } from "../../features/ui/toastSlice";
import {
  streamChatQueued,
  streamChatFailed,
} from "../../features/calls/streamChatSlice";

const MAX_LEN = 500;

// Instagram-style live chat overlay for a stream. Mounted in both the creator
// broadcast view and the viewer player view; both can chat. Viewers can also
// send paid gifts (canGift) which move points to the creator and appear inline
// in the feed with a floating animation. Messages are ephemeral (streamChatSlice).

function StreamChat({ callId, canGift = false }) {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);
  const token = useSelector((state) => state.auth.token);
  const balance = useSelector((state) => state.wallet.balance);
  const messages = useSelector(
    (state) => state.streamChat.byCallId[callId] || []
  );
  const [draft, setDraft] = useState("");
  const [gifts, setGifts] = useState([]);
  const [showGifts, setShowGifts] = useState(false);
  const [sendingGift, setSendingGift] = useState(false);
  const [bursts, setBursts] = useState([]); // floating gift animations
  const listRef = useRef(null);
  const seenGiftIds = useRef(new Set());

  // Load the gift catalog once (viewers only — the host doesn't gift itself).
  useEffect(() => {
    if (!canGift || !token) return;
    giftsApi
      .catalog(token)
      .then(({ data }) => setGifts(data.data || []))
      .catch(() => setGifts([]));
  }, [canGift, token]);

  // Auto-scroll to the newest message whenever the feed grows.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  // Fire a floating emoji for every gift that arrives (once per gift id).
  useEffect(() => {
    messages.forEach((m) => {
      if (m.gift && !seenGiftIds.current.has(m.id)) {
        seenGiftIds.current.add(m.id);
        const burstId = `${m.id}-${Math.random()}`;
        setBursts((prev) => [...prev, { id: burstId, emoji: m.gift.emoji }]);
        setTimeout(() => {
          setBursts((prev) => prev.filter((b) => b.id !== burstId));
        }, 2600);
      }
    });
  }, [messages]);

  // Release the seen-gift set when the stream actually ends. Otherwise this ref
  // accumulates every gift id for the life of the component — on a long,
  // gift-heavy stream it grows unbounded (the redux feed is capped, this wasn't).
  // We key off the same stream:ended signal that clears the feed in useSocket.
  useEffect(() => {
    const onStreamEnded = (e) => {
      if (!e.detail?.callId || e.detail.callId === callId) {
        seenGiftIds.current.clear();
        setBursts([]);
      }
    };
    window.addEventListener("stream:ended", onStreamEnded);
    return () => window.removeEventListener("stream:ended", onStreamEnded);
  }, [callId]);

  // NOTE: we deliberately do NOT clear the feed on unmount — the panel re-mounts
  // on transient re-renders (Agora connection-state churn) and clearing here
  // wiped live messages. The feed is cleared on stream:ended (in useSocket).

  const handleSend = async (e) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !callId) return;

    const clientId =
      (crypto.randomUUID && crypto.randomUUID()) || `${Date.now()}-${Math.random()}`;

    dispatch(
      streamChatQueued({
        callId,
        message: {
          id: clientId,
          callId,
          senderId: user?.id,
          senderName: user?.name,
          senderAvatar: user?.avatarUrl || null,
          body,
          createdAt: new Date().toISOString(),
          clientId,
        },
      })
    );
    setDraft("");

    try {
      await emitWithAck("stream:chat", { callId, body, clientId });
    } catch (err) {
      dispatch(streamChatFailed({ callId, clientId, reason: err.message }));
    }
  };

  const handleSendGift = async (gift) => {
    if (sendingGift || !callId) return;
    if (balance < gift.value) {
      dispatch(
        toastShown({
          type: "error",
          message: `Not enough points for ${gift.label} (${gift.value} pts). Top up your wallet.`,
        })
      );
      return;
    }
    setSendingGift(true);
    try {
      const clientId =
        (crypto.randomUUID && crypto.randomUUID()) || `${Date.now()}-${Math.random()}`;
      await emitWithAck("stream:gift", { callId, giftKey: gift.key, clientId });
      setShowGifts(false);
      // The gift appears in the feed via the broadcast echo; wallet balance
      // updates via the wallet:update socket event.
    } catch (err) {
      const reason =
        err.message === "Insufficient balance to send this gift"
          ? "Not enough points — top up your wallet."
          : err.message || "Couldn't send gift";
      dispatch(toastShown({ type: "error", message: reason }));
    } finally {
      setSendingGift(false);
    }
  };

  return (
    <div className="stream-chat">
      {/* Floating gift animations */}
      <div className="stream-gift-bursts">
        {bursts.map((b) => (
          <span key={b.id} className="stream-gift-burst">{b.emoji}</span>
        ))}
      </div>

      <div className="stream-chat-messages" ref={listRef}>
        {messages.map((m) =>
          m.gift ? (
            <div key={m.clientId || m.id} className="stream-chat-msg gift">
              <span className="stream-chat-body gift-body">
                <span className="gift-emoji">{m.gift.emoji}</span>
                <span>
                  <span className="stream-chat-name">{m.senderName || "User"}</span> sent a{" "}
                  <strong>{m.gift.label}</strong>
                  <span className="gift-value"> · {m.gift.value} pts</span>
                </span>
              </span>
            </div>
          ) : (
            <div
              key={m.clientId || m.id}
              className={`stream-chat-msg${m.status === "failed" ? " failed" : ""}`}
            >
              {m.senderAvatar ? (
                <img className="stream-chat-avatar" src={m.senderAvatar} alt="" />
              ) : (
                <span className="stream-chat-avatar placeholder">
                  {(m.senderName || "?").charAt(0).toUpperCase()}
                </span>
              )}
              <span className="stream-chat-body">
                <span className="stream-chat-name">{m.senderName || "User"}</span>{" "}
                {m.body}
                {m.status === "failed" && (
                  <span className="stream-chat-error"> · failed to send</span>
                )}
              </span>
            </div>
          )
        )}
      </div>

      {/* Gift picker (viewers only) */}
      {canGift && showGifts && (
        <div className="stream-gift-picker">
          {gifts.map((g) => (
            <button
              key={g.key}
              type="button"
              className="stream-gift-option"
              disabled={sendingGift}
              onClick={() => handleSendGift(g)}
              title={`${g.label} · ${g.value} pts`}
            >
              <span className="stream-gift-option-emoji">{g.emoji}</span>
              <span className="stream-gift-option-value">{g.value}</span>
            </button>
          ))}
        </div>
      )}

      <form className="stream-chat-input" onSubmit={handleSend}>
        {canGift && (
          <button
            type="button"
            className={`btn stream-gift-toggle${showGifts ? " active" : ""}`}
            onClick={() => setShowGifts((s) => !s)}
            title="Send a gift"
          >
            🎁
          </button>
        )}
        <input
          type="text"
          value={draft}
          maxLength={MAX_LEN}
          placeholder="Add a comment…"
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" className="btn primary" disabled={!draft.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}

export default StreamChat;
