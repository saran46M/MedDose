
import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { HeartPulse, Mail, Lock, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import "./AuthPage.css";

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
        navigate(location.state?.from || "/", { replace: true });
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        "Something went wrong. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-brand-icon">
            <HeartPulse size={27} />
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
          <div className="auth-success">{location.state.message}</div>
        )}

        {error && <div className="auth-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          {isRegister && (
            <>
              <label>Full Name</label>
              <div className="auth-input">
                <UserRound size={18} />
                <input
                  name="name"
                  placeholder="Enter your full name"
                  value={form.name}
                  onChange={handleChange}
                  required
                />
              </div>
            </>
          )}

          <label>Email Address</label>
          <div className="auth-input">
            <Mail size={18} />
            <input
              type="email"
              name="email"
              placeholder="Enter your email"
              value={form.email}
              onChange={handleChange}
              required
            />
          </div>

          <label>Password</label>
          <div className="auth-input">
            <Lock size={18} />
            <input
              type="password"
              name="password"
              placeholder="Enter your password"
              value={form.password}
              onChange={handleChange}
              minLength={6}
              required
            />
          </div>

          <button className="auth-submit" disabled={saving}>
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
    </div>
  );
}

export default AuthPage;
