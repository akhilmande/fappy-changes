import { Navigate } from "react-router-dom";
import { useSelector } from "react-redux";

function ProtectedRoute({ children, allowedRole }) {
  const { token, user, initialized } = useSelector((state) => state.auth);

  // Gate ONLY on the initial session check (`initialized`). Do NOT gate on the
  // shared `loading` flag: it flips true for every later auth thunk (login,
  // and the avatar-refresh `fetchCurrentUser` fired during onboarding). Gating
  // on it unmounts the whole page mid-action and remounts it when the thunk
  // settles — which wiped the onboarding form and re-fired `GET /viewer/me`
  // ("onboarding refreshing again and again" + repeated 404s).
  if (!initialized) {
    return <div className="card">Loading your account...</div>;
  }

  if (!token || !user) {
    return <Navigate to="/" replace />;
  }

  if (allowedRole && user.role.toLowerCase() !== allowedRole.toLowerCase()) {
    const role = user.role.toLowerCase();
    const home = role === "creator" ? "/creator" : role === "admin" ? "/admin" : "/fan";
    return <Navigate to={home} replace />;
  }

  return children;
}

export default ProtectedRoute;
