import { useEffect, useState, useCallback } from "react";
import { subscribeSocketEvent } from "../services/socket";
import { creatorApi, availabilityApi } from "../api/client";

/**
 * useRealTimeCreators handles fetching and live-syncing the creator list.
 * It listens for 'availability:update' socket events to update status/presence
 * without requiring a full page refresh or aggressive polling.
 */
export function useRealTimeCreators(token, filterMode = "all", options = {}) {
  // Viewer filters for the online list: hard gender filter + coordinates for
  // nearest-first sorting. Destructured to primitives so the callback's
  // dependency array stays stable across renders.
  const { gender, lat, lng } = options;
  const [creators, setCreators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const onlineParams = { limit: 100 };
      if (gender) onlineParams.gender = gender;
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        onlineParams.lat = lat;
        onlineParams.lng = lng;
      }

      let response;
      if (filterMode === "online") {
        response = await availabilityApi.online(token, onlineParams);
      } else if (filterMode === "live") {
        // We fetch all online and then filter for streaming
        const { data } = await availabilityApi.online(token, onlineParams);
        const liveOnly = (data.data?.creators || []).filter(c => c.status === "streaming");
        setCreators(liveOnly);
        setLoading(false);
        return;
      } else {
        response = await creatorApi.list({ onboarded: true });
      }
      
      const list = response.data?.data?.creators || [];
      // If we are in "online" mode, we filter out "streaming" by default as per user preference
      if (filterMode === "online") {
        setCreators(list.filter(c => c.status !== "streaming"));
      } else {
        setCreators(list);
      }
    } catch (err) {
      setError("Failed to load creators.");
    } finally {
      setLoading(false);
    }
  }, [token, filterMode, gender, lat, lng]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const handleUpdate = ({ userId, status, isOnline }) => {
      setCreators((prev) => {
        // Find the creator in the list
        const index = prev.findIndex(c => c.userId === userId);
        
        // If they are not in the list and we are in "all" mode, we might need a refresh 
        // if it's a new registration, but for status updates we only care about existing ones.
        if (index === -1) {
          // If they just went online/live and they aren't in our current list, 
          // we might want to add them if we are in online/live mode.
          // For simplicity, we just trigger a refresh to ensure consistency.
          if (isOnline || status === "streaming") {
             fetchData();
          }
          return prev;
        }

        const next = [...prev];
        const updatedCreator = { ...next[index], status, isOnline };
        
        // Handle mode-specific filtering
        if (filterMode === "online") {
          // In online tab: must be online and NOT streaming
          if (status === "streaming" || !isOnline) {
             return next.filter(c => c.userId !== userId);
          }
        } else if (filterMode === "live") {
          // In live tab: must be streaming
          if (status !== "streaming") {
             return next.filter(c => c.userId !== userId);
          }
        }

        next[index] = updatedCreator;
        return next;
      });
    };

    const unsubUpdate = subscribeSocketEvent("availability:update", handleUpdate);
    const unsubConnect = subscribeSocketEvent("connect", fetchData);
    return () => {
      unsubUpdate();
      unsubConnect();
    };
  }, [filterMode, fetchData]);

  return { creators, loading, error, refresh: fetchData };
}
