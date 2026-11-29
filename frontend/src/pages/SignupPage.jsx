import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { clearAuthError, signupUser } from "../features/auth/authSlice";
import logo from "../assets/videoLogo.png";

function SignupPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { token, user, loading, error } = useSelector((state) => state.auth);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "viewer",
  });

  useEffect(() => {
    dispatch(clearAuthError());
  }, [dispatch]);

  useEffect(() => {
    if (token && user) {
      navigate("/", { replace: true });
    }
  }, [token, user, navigate]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    dispatch(signupUser(form));
  };

  return (
    <section className="auth-container">
      <div className="auth-form-card">
        <div className="brand-logo" style={{ marginBottom: '24px', justifyContent: 'center' }}>
          <img src={logo} alt="Fappy" style={{ height: '44px', width: 'auto', objectFit: 'contain' }} />
        </div>

        <p className="muted" style={{ marginBottom: '24px', textAlign: 'center' }}>Join the community of creators and fans.</p>

        <form onSubmit={handleSubmit} className="stack">
          <label>
            Name
            <input name="name" value={form.name} onChange={handleChange} required />
          </label>
          <label>
            Email
            <input name="email" type="email" value={form.email} onChange={handleChange} required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              minLength={6}
              value={form.password}
              onChange={handleChange}
              required
            />
          </label>
          <label>
            What type of user are you?
            <select name="role" value={form.role} onChange={handleChange}>
              <option value="viewer">Viewer</option>
              <option value="creator">Creator</option>
            </select>
          </label>
          {error && <p className="error-text">{error}</p>}
          <button type="submit" disabled={loading} className="btn auth-btn full">
            {loading ? "Creating account..." : "SIGN UP"}
          </button>
        </form>
        <p className="muted auth-switch" style={{ textAlign: 'center' }}>
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </div>
    </section>
  );

}

export default SignupPage;
