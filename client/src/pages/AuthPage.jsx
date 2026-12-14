
import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { HeartPulse, Mail, Lock, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import "./AuthPage.css";

const getAuthErrorMessage = (error) => {
  if (error.response?.data?.message) {
    return error.response.data.message;
  }
  if (error.code === "ERR_NETWORK" || error.request) {
    return "Unable to reach the MedDose API. Start the backend and confirm its MongoDB connection is available, then try again.";
  }
  return error.message || "Something went wrong. Please try again.";
};

function AuthPage({ mode }) {
  const isRegister = mode === "register";
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
  });

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleChange = (event) => {
    setForm({
      ...form,
      [event.target.name]: event.target.value,
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSaving(true);

    try {
      if (isRegister) {
        await register(form.name.trim(), form.email.trim(), form.password);
        // Registration does not automatically log the user in.
        navigate("/login", {
          replace: true,
          state: { message: "Account created! Please log in." },
        });
      } else {
        await login(form.email.trim(), form.password);
        navigate(location.state?.from || "/dashboard", { replace: true });
      }
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-brand-icon">
            <HeartPulse aria-hidden="true" size={27} />
          </div>
          <span>MedDose</span>
        </div>

        <div className="auth-heading">
          <h1>{isRegister ? "Create your account" : "Welcome back!"}</h1>
          <p>
            {isRegister
              ? "Register as a caregiver to manage patient medication."
              : "Sign in to continue managing your patients."}
          </p>
        </div>

        {location.state?.message && !isRegister && (
          <div className="auth-success" role="status">{location.state.message}</div>
        )}

        {error && <div className="auth-error" role="alert">{error}</div>}

        <form aria-busy={saving} onSubmit={handleSubmit}>
          {isRegister && (
            <>
              <label htmlFor="auth-name">Full Name</label>
              <div className="auth-input">
                <UserRound aria-hidden="true" size={18} />
                <input
                  autoComplete="name"
                  id="auth-name"
                  name="name"
                  placeholder="Enter your full name"
                  value={form.name}
                  onChange={handleChange}
                  required
                />
              </div>
            </>
          )}

          <label htmlFor="auth-email">Email Address</label>
          <div className="auth-input">
            <Mail aria-hidden="true" size={18} />
            <input
              autoComplete="email"
              id="auth-email"
              type="email"
              name="email"
              placeholder="Enter your email"
              value={form.email}
              onChange={handleChange}
              required
            />
          </div>

          <label htmlFor="auth-password">Password</label>
          <div className="auth-input">
            <Lock aria-hidden="true" size={18} />
            <input
              autoComplete={isRegister ? "new-password" : "current-password"}
              id="auth-password"
              type="password"
              name="password"
              placeholder="Enter your password"
              value={form.password}
              onChange={handleChange}
              minLength={isRegister ? 8 : undefined}
              required
            />
          </div>

          <button className="auth-submit" disabled={saving} type="submit">
            {saving
              ? "Please wait..."
              : isRegister
                ? "Create Account"
                : "Sign In"}
          </button>
        </form>

        <p className="auth-switch">
          {isRegister
            ? "Already have an account?"
            : "Don't have an account?"}
          {" "}
          <Link to={isRegister ? "/login" : "/register"}>
            {isRegister ? "Sign In" : "Create Account"}
          </Link>
        </p>
      </div>
    </main>
  );
}

export default AuthPage;
