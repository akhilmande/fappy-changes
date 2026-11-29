// Server-authoritative live-stream gift catalog. The client only sends a gift
// `key`; the server looks up the value here and charges that — never trusting a
// client-supplied amount. To change the offering or prices, edit THIS list only
// (the value is in whole wallet "points", the same unit as call billing).

export const GIFTS = Object.freeze([
  { key: "rose", label: "Rose", emoji: "🌹", value: 10 },
  { key: "heart", label: "Heart", emoji: "❤️", value: 25 },
  { key: "star", label: "Star", emoji: "⭐", value: 50 },
  { key: "diamond", label: "Diamond", emoji: "💎", value: 100 },
  { key: "crown", label: "Crown", emoji: "👑", value: 500 },
]);

const GIFT_BY_KEY = Object.freeze(
  GIFTS.reduce((acc, g) => {
    acc[g.key] = g;
    return acc;
  }, {})
);

// Returns the catalog entry for a key, or undefined if it isn't a real gift.
export const getGift = (key) => GIFT_BY_KEY[key];
