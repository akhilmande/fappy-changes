import { useCallback, useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { emitWithAck, getSocket } from "../services/socket";
import { callsApi } from "../api/client";
import {
  chatHistoryLoaded,
  chatMessageQueued,
  chatMessageAdded,
  chatMessageFailed,
  chatTypingChanged,
} from "../features/calls/callsSlice";

// useCallChat: state + actions for the in-call chat panel.
//
// On mount (with an active call) we fetch the existing transcript so a
// reconnect doesn't drop earlier messages, then expose sendMessage / setTyping
// / markRead actions that emit the matching socket events.

const TYPING_DEBOUNCE_MS = 1500;

const useCallChat = () => {
  const dispatch = useDispatch();
  const { token } = useSelector((state) => state.auth);
  const activeCall = useSelector((state) => state.calls.activeCall);
  const { messages, typingPeer } = useSelector((state) => state.calls.chat);

  const typingTimerRef = useRef(null);
  const lastTypingStateRef = useRef(false);

  const activeCallId = activeCall?.callId;

  // 1) Hydrate the transcript on activeCall change. Cheap enough to refetch
  // because messages are tiny rows; avoids fragile cache invalidation.
  useEffect(() => {
    if (!activeCallId || !token) return undefined;
    let cancelled = false;
    callsApi
      .messages(token, activeCallId, { limit: 200 })
      .then(({ data }) => {
        if (cancelled) return;
        const list = data?.data?.messages || [];
        dispatch(chatHistoryLoaded({ callId: activeCallId, messages: list }));
      })
      .catch(() => {
        // Soft-fail: an empty panel is acceptable; new sends still work.
      });
    return () => { cancelled = true; };
  }, [activeCallId, token, dispatch]);

  // 2) Mark messages from the peer as read once they arrive. Short debounce
  // collapses a burst of incoming messages into one read event.
  useEffect(() => {
    if (!activeCall) return undefined;
    const peerId = activeCall.peerUserId;
    const hasUnreadFromPeer = messages.some(
      (m) => !m.readAt && m.senderId === peerId
    );
    if (!hasUnreadFromPeer) return undefined;
    const handle = setTimeout(() => {
      emitWithAck("call:chat:read", { callId: activeCall.callId }).catch(() => null);
    }, 300);
    return () => clearTimeout(handle);
  }, [messages, activeCall]);

  // Auto-expire stale typing indicator. The server-side event has no "stop"
  // when the peer goes idle; we rely on the `until` timestamp set in the
  // reducer.
  useEffect(() => {
    if (!typingPeer) return undefined;
    const remaining = Math.max(0, typingPeer.until - Date.now());
    const handle = setTimeout(() => {
      dispatch(chatTypingChanged({ callId: activeCall?.callId, fromUserId: typingPeer.userId, isTyping: false }));
    }, remaining || 0);
    return () => clearTimeout(handle);
  }, [typingPeer, activeCall?.callId, dispatch]);

  const sendMessage = useCallback(
    async (rawBody, existingClientId = null) => {
      if (!activeCall) return;
      const body = (rawBody || "").trim();
      if (!body) return;

      // clientId lets the server reflection match our optimistic row.
      const clientId =
        existingClientId || `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const optimistic = {
        id: clientId,
        clientId,
        callId: activeCall.callId,
        senderId: "self", // placeholder; we know it's us locally
        body,
        createdAt: new Date().toISOString(),
        readAt: null,
      };
      dispatch(chatMessageQueued({ callId: activeCall.callId, message: optimistic }));

      try {
        const ack = await emitWithAck("call:chat:send", {
          callId: activeCall.callId,
          body,
          clientId,
        });
        if (ack?.message) {
          dispatch(
            chatMessageAdded({
              callId: activeCall.callId,
              message: { ...ack.message, clientId },
            })
          );
        }
      } catch (socketErr) {
        const isTransportFailure =
          !socketErr?.message ||
          /socket_not_connected|ack_timeout/i.test(socketErr.message);

        if (isTransportFailure && token) {
          try {
            const { data } = await callsApi.sendMessage(token, activeCall.callId, {
              body,
              clientId,
            });
            const persisted = data?.data;
            if (persisted) {
              dispatch(
                chatMessageAdded({
                  callId: activeCall.callId,
                  message: { ...persisted, clientId },
                })
              );
              return;
            }
          } catch (httpErr) {
            const reason = httpErr?.response?.data?.message || httpErr.message || socketErr.message;
            dispatch(chatMessageFailed({ clientId, reason }));
            return;
          }
        }

        dispatch(chatMessageFailed({ clientId, reason: socketErr.message }));
      }
    },
    [activeCall, token, dispatch]
  );

  const retryMessage = useCallback(
    (msg) => {
      if (!msg?.body) return undefined;
      return sendMessage(msg.body, msg.clientId || msg.id);
    },
    [sendMessage]
  );

  // Send typing="true" on each keystroke, then auto-send typing="false" after
  // TYPING_DEBOUNCE_MS of silence. We dedupe so we don't spam the socket.
  const setTyping = useCallback(
    (isTyping) => {
      if (!activeCall) return;
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }

      if (isTyping && !lastTypingStateRef.current) {
        lastTypingStateRef.current = true;
        getSocket()?.emit("call:chat:typing", { callId: activeCall.callId, isTyping: true });
      }

      if (isTyping) {
        typingTimerRef.current = setTimeout(() => {
          lastTypingStateRef.current = false;
          getSocket()?.emit("call:chat:typing", { callId: activeCall.callId, isTyping: false });
        }, TYPING_DEBOUNCE_MS);
      } else if (lastTypingStateRef.current) {
        lastTypingStateRef.current = false;
        getSocket()?.emit("call:chat:typing", { callId: activeCall.callId, isTyping: false });
      }
    },
    [activeCall]
  );

  // Stop the typing timer on unmount so we don't leak emitters across calls.
  useEffect(() => () => {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    lastTypingStateRef.current = false;
  }, []);

  return {
    messages,
    typingPeer,
    sendMessage,
    retryMessage,
    setTyping,
  };
};

export default useCallChat;
