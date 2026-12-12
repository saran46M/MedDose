
import { createContext, useContext, useEffect, useState } from "react";
import api from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState("");
  const [sessionAttempt, setSessionAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const loadUser = async () => {
      try {
        const token = localStorage.getItem("token");
        if (!token) {
          setUser(null);
          setSessionError("");
          return;
        }

        const response = await api.get("/auth/me");
        if (active) {
          setUser(response.data.user || response.data);
          setSessionError("");
        }
      } catch (error) {
        if (active && error.response?.status === 401) {
          localStorage.removeItem("token");
          setUser(null);
          setSessionError("");
        } else if (active) {
          setSessionError("Unable to verify your session. Check your connection and retry.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadUser();
    return () => {
      active = false;
    };
  }, [sessionAttempt]);

  const retrySession = () => {
    setLoading(true);
    setSessionError("");
    setSessionAttempt((attempt) => attempt + 1);
  };

  const login = async (email, password) => {
    const response = await api.post("/auth/login", {
      email,
      password,
    });

    const token = response.data.token;

    if (!token) {
      throw new Error("Login response did not contain a token.");
    }

    localStorage.setItem("token", token);
    setUser(response.data.user);
    setSessionError("");

    return response.data;
  };

  const register = async (name, email, password) => {
    const response = await api.post("/auth/register", {
      name,
      email,
      password,
      role: "caregiver",
    });

    return response.data;
  };

  const logout = () => {
    localStorage.removeItem("token");
    setUser(null);
    setSessionError("");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionError,
        retrySession,
        login,
        register,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
