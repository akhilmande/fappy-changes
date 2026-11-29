// Turns the machine-readable reasons that come back from socket acks (and from
// emitWithAck itself) into something a viewer can act on. Raw codes like
// "socket_not_connected" leaked straight into the error toast, which told the
// user nothing about what to do next.

const MESSAGES = {
  socket_not_connected:
    "You're not connected to the server right now. Check your connection and try again.",
  ack_timeout: "The server didn't respond in time. Please try again.",
  callee_offline: "They just went offline — try again in a moment.",
  creator_busy_streaming: "This creator is live streaming right now. Join the stream instead.",
  rate_limited: "You're calling too quickly. Wait a few seconds and try again.",
  insufficient_balance: "You don't have enough points for this call. Top up your wallet.",
  not_participant: "You're not part of this call any more.",
};

// `prefix` is the surrounding sentence ("Could not reach creator"). Known
// reasons replace it outright — they already read as full sentences.
export const callErrorMessage = (err, prefix) => {
  const raw = err?.message || "";
  // emitWithAck appends the handshake failure, e.g. "socket_not_connected (xhr poll error)".
  const code = raw.split(" (")[0];
  const known = MESSAGES[code];
  if (known) return known;
  return prefix ? `${prefix}: ${raw}` : raw;
};

export default callErrorMessage;
