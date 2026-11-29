// In-memory registry mapping userId -> Set<socketId>. Sufficient for the
// single-server MVP. When we scale horizontally we'll swap this for the
// socket.io Redis adapter (which gives cross-node room broadcasts) and back
// the lookup with the same keyspace pattern under `creatorapp:socket:user:*`.
//
// One user may have multiple sockets (e.g., creator open in two tabs). All
// outbound emits to a user fan out to every socket in their set.

const userToSockets = new Map();
const socketToUser = new Map();

export const register = (userId, socketId) => {
  if (!userToSockets.has(userId)) userToSockets.set(userId, new Set());
  userToSockets.get(userId).add(socketId);
  socketToUser.set(socketId, userId);
};

export const unregister = (socketId) => {
  const userId = socketToUser.get(socketId);
  if (!userId) return null;
  socketToUser.delete(socketId);
  const set = userToSockets.get(userId);
  if (set) {
    set.delete(socketId);
    if (set.size === 0) userToSockets.delete(userId);
  }
  return userId;
};

export const getSocketsForUser = (userId) => {
  const set = userToSockets.get(userId);
  return set ? [...set] : [];
};

export const getUserForSocket = (socketId) => socketToUser.get(socketId) || null;

// Returns true if the user has at least one live socket connection. Used by
// the disconnect handler to decide whether the user's "last" socket just left.
export const isUserConnected = (userId) => {
  const set = userToSockets.get(userId);
  return !!(set && set.size > 0);
};
