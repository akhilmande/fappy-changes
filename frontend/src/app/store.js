import { configureStore } from "@reduxjs/toolkit";
import authReducer from "../features/auth/authSlice";
import callsReducer from "../features/calls/callsSlice";
import streamChatReducer from "../features/calls/streamChatSlice";
import dmsReducer from "../features/chat/chatSlice";
import walletReducer from "../features/wallet/walletSlice";
import subscriptionReducer from "../features/subscription/subscriptionSlice";
import followReducer from "../features/follow/followSlice";
import toastReducer from "../features/ui/toastSlice";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    calls: callsReducer,
    streamChat: streamChatReducer,
    dms: dmsReducer,
    wallet: walletReducer,
    subscription: subscriptionReducer,
    follow: followReducer,
    toast: toastReducer,
  },
});
