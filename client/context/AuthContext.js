"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, clearStoredToken, getStoredToken, setStoredToken } from "@/lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const router = useRouter();
  const [accessToken, setAccessToken] = useState(null);
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const logout = useCallback(() => {
    clearStoredToken();
    setAccessToken(null);
    setUser(null);
    router.replace("/login");
  }, [router]);

  const handleUnauthorized = useCallback(() => {
    clearStoredToken();
    setAccessToken(null);
    setUser(null);
    router.replace("/login");
  }, [router]);

  const refreshMe = useCallback(
    async (token) => {
      const result = await api.me({
        token,
        onUnauthorized: handleUnauthorized,
      });
      setUser(result.user);
      return result.user;
    },
    [handleUnauthorized]
  );

  const login = useCallback(
    async (credentials) => {
      const result = await api.login(credentials);
      setStoredToken(result.accessToken);
      setAccessToken(result.accessToken);
      const currentUser = await refreshMe(result.accessToken);
      return currentUser;
    },
    [refreshMe]
  );

  useEffect(() => {
    const token = getStoredToken();

    if (!token) {
      setIsLoading(false);
      return;
    }

    setAccessToken(token);
    refreshMe(token)
      .catch(() => {
        clearStoredToken();
        setAccessToken(null);
        setUser(null);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [refreshMe]);

  const value = useMemo(
    () => ({
      accessToken,
      user,
      isAuthenticated: Boolean(accessToken && user),
      isLoading,
      login,
      logout,
      handleUnauthorized,
      refreshMe,
    }),
    [accessToken, handleUnauthorized, isLoading, login, logout, refreshMe, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
