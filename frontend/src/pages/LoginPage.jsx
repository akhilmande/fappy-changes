import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { clearAuthError, loginUser } from "../features/auth/authSlice";
import logo from "../assets/videoLogo.png";

function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { token, user, loading, error } = useSelector((state) => state.auth);
  const [form, setForm] = useState({ email: "", password: "" });
  // Set by the API client's 401 interceptor when a session expires mid-use.
  const sessionExpired = new URLSearchParams(window.location.search).get("expired") === "1";

  useEffect(() => {
    dispatch(clearAuthError());
  }, [dispatch]);

  useEffect(() => {
    if (token && user) {
      if (user.role?.toLowerCase() === "admin") {
        navigate("/admin/dashboard", { replace: true });
      } else {
        navigate("/", { replace: true });
      }
    }
  }, [token, user, navigate]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    dispatch(loginUser(form));
  };

  return (
    <section className="auth-container">
      <div className="auth-form-card">
        <div className="brand-logo" style={{ marginBottom: '24px', justifyContent: 'center' }}>
          <img src={logo} alt="Fappy" style={{ height: '44px', width: 'auto', objectFit: 'contain' }} />
        </div>
        
        <p className="muted" style={{ marginBottom: '24px', textAlign: 'center' }}>Welcome back! Sign in to continue.</p>

        {sessionExpired && (
          <p className="error-text" style={{ textAlign: 'center' }}>
            Your session expired. Please log in again.
          </p>
        )}

        <form onSubmit={handleSubmit} className="stack">
          <label>
            Email
            <input name="email" type="email" value={form.email} onChange={handleChange} required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              value={form.password}
              onChange={handleChange}
              required
            />
          </label>
          {error && <p className="error-text">{error}</p>}
          <button type="submit" disabled={loading} className="btn auth-btn full">
            {loading ? "Logging in..." : "LOG IN"}
          </button>
        </form>
        <p className="muted auth-switch" style={{ textAlign: 'center' }}>
          New here? <Link to="/signup">Sign up for Fappy</Link>
        </p>
      </div>
    </section>
  );

}

export default LoginPage;
