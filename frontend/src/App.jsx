import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import IncomingCallModal from "./components/calls/IncomingCallModal";
import OutgoingCallModal from "./components/calls/OutgoingCallModal";
import ActiveCallScreen from "./components/calls/ActiveCallScreen";
import CallSummaryModal from "./components/calls/CallSummaryModal";
import Toaster from "./components/Toaster";
import InsecureContextBanner from "./components/InsecureContextBanner";
import useSocket from "./hooks/useSocket";
import { fetchCurrentUser, sessionCheckExhausted } from "./features/auth/authSlice";
import LandingPage from "./pages/LandingPage";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";
import CreatorDashboard from "./pages/CreatorDashboard";
import FanDashboard from "./pages/FanDashboard";
import FanMain from "./pages/fan/FanMain";
import FanOnline from "./pages/fan/FanOnline";
import FanLive from "./pages/fan/FanLive";
import FanProfile from "./pages/fan/FanProfile";
import FanCallHistory from "./pages/fan/FanCallHistory";
import FanSubscription from "./pages/fan/FanSubscription";
import FanFeed from "./pages/fan/FanFeed";
import FanFollowing from "./pages/fan/FanFollowing";
import CreatorPublicProfile from "./pages/CreatorPublicProfile";
import CreatorMain from "./pages/creator/CreatorMain";
import CreatorProfile from "./pages/creator/CreatorProfile";
import CreatorPosts from "./pages/creator/CreatorPosts";
import CreatorFollowers from "./pages/creator/CreatorFollowers";
import CreatorWallet from "./pages/creator/CreatorWallet";
import CreatorLiveStream from "./pages/creator/CreatorLiveStream";
import CreatorOnlineUsers from "./pages/creator/CreatorOnlineUsers";
import CreatorCallHistory from "./pages/creator/CreatorCallHistory";
import MessagesInbox from "./pages/messages/MessagesInbox";
import ConversationView from "./pages/messages/ConversationView";
import PaymentVerify from "./pages/PaymentVerify";
import PostView from "./pages/PostView";
import AdminLayout from "./pages/admin/AdminLayout";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminCreators from "./pages/admin/AdminCreators";
import AdminCalls from "./pages/admin/AdminCalls";
import AdminTransactions from "./pages/admin/AdminTransactions";
import AdminPayouts from "./pages/admin/AdminPayouts";
import AdminModeration from "./pages/admin/AdminModeration";
import AdminAuditLog from "./pages/admin/AdminAuditLog";
import AdminSettings from "./pages/admin/AdminSettings";
function App() {
  const dispatch = useDispatch();
  const { token, initialized } = useSelector((state) => state.auth);

  // Restore the session on load. A genuine auth failure (401/403) clears the
  // session inside the thunk; a TRANSIENT network failure (mobile blip / ngrok
  // hiccup) is retried a few times behind the loading gate so we never bounce a
  // logged-in user to the landing page over a momentary connection drop.
  useEffect(() => {
    if (initialized) return undefined;
    let cancelled = false;
    let attempts = 0;
    const MAX_RETRIES = 3;
    const run = async () => {
      try {
        await dispatch(fetchCurrentUser()).unwrap();
      } catch (err) {
        if (cancelled) return;
        // sessionInvalid === false ⇒ transient. Retry with linear backoff, then
        // give up gracefully (keeps the token so a later reload can recover).
        if (err?.sessionInvalid === false) {
          if (attempts < MAX_RETRIES) {
            attempts += 1;
            setTimeout(run, 800 * attempts);
          } else {
            dispatch(sessionCheckExhausted());
          }
        }
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [dispatch, initialized]);

  // Connect the socket and wire server events to redux. One mount only.
  useSocket();

  return (
    <>
      <InsecureContextBanner />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={token ? <HomePage /> : <LandingPage />} />
          <Route
            path="/home"
            element={
              <ProtectedRoute>
                <HomePage />
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route
            path="/fan"
            element={
              <ProtectedRoute allowedRole="fan">
                <FanDashboard />
              </ProtectedRoute>
            }
          >
            <Route index element={<FanMain />} />
            <Route path="feed" element={<FanFeed />} />
            <Route path="following" element={<FanFollowing />} />
            <Route path="online" element={<FanOnline />} />
            <Route path="live" element={<FanLive />} />
            <Route path="profile" element={<FanProfile />} />
            <Route path="calls" element={<FanCallHistory />} />
            <Route path="subscription" element={<FanSubscription />} />
          </Route>
          <Route
            path="/creator"
            element={
              <ProtectedRoute allowedRole="creator">
                <CreatorDashboard />
              </ProtectedRoute>
            }
          >
            <Route index element={<CreatorMain />} />
            <Route path="posts" element={<CreatorPosts />} />
            <Route path="followers" element={<CreatorFollowers />} />
            <Route path="profile" element={<CreatorProfile />} />
            <Route path="wallet" element={<CreatorWallet />} />
            <Route path="live" element={<CreatorLiveStream />} />
            <Route path="online" element={<CreatorOnlineUsers />} />
            <Route path="calls" element={<CreatorCallHistory />} />
          </Route>
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRole="admin">
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<AdminDashboard />} />
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="creators" element={<AdminCreators />} />
            <Route path="calls" element={<AdminCalls />} />
            <Route path="transactions" element={<AdminTransactions />} />
            <Route path="payouts" element={<AdminPayouts />} />
            <Route path="moderation" element={<AdminModeration />} />
            <Route path="audit" element={<AdminAuditLog />} />
            <Route path="settings" element={<AdminSettings />} />
          </Route>
          <Route
            path="/creators"
            element={
              <ProtectedRoute>
                <Navigate to="/fan/online" replace />
              </ProtectedRoute>
            }
          />
          {/* Public creator profile — any signed-in user can view. The
              "Video Call" button only enables for fans when creator is online. */}
          <Route
            path="/creators/:userId"
            element={
              <ProtectedRoute>
                <CreatorPublicProfile />
              </ProtectedRoute>
            }
          />
          {/* Where a shared post link lands. Any signed-in user; premium posts
              still render locked for non-subscribers. */}
          <Route
            path="/posts/:postId"
            element={
              <ProtectedRoute>
                <PostView />
              </ProtectedRoute>
            }
          />
          {/* Gateway redirects back here after a wallet top-up; verifies + credits. */}
          <Route
            path="/payment/verify"
            element={
              <ProtectedRoute>
                <PaymentVerify />
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages"
            element={
              <ProtectedRoute>
                <MessagesInbox />
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages/:conversationId"
            element={
              <ProtectedRoute>
                <MessagesInbox />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>

      {/* Mounted at root so they appear on every page once an event arrives. */}
      <IncomingCallModal />
      <OutgoingCallModal />
      <ActiveCallScreen />
      <CallSummaryModal />
      <Toaster />
    </>
  );
}

export default App;
