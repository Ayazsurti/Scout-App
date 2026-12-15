import React, { createContext, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { updateUserProfile, setCurrentUserId } from "../data/adsStore";

export interface AuthUser {
  id: number;
  name: string;
  phone: string;
  city: string;
}

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  login: (userData: AuthUser) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isLoading: true,
  login: async () => {},
  logout: async () => {},
});

const STORAGE_KEY = "scout_logged_in_user";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadUser = async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed: AuthUser = JSON.parse(saved);
          setUser(parsed);
          setCurrentUserId(parsed.id);
          updateUserProfile({
            name: parsed.name,
            city: parsed.city,
            phone: parsed.phone,
          });
        }
      } catch (e) {
        console.warn("Auth load error:", e);
      } finally {
        setIsLoading(false);
      }
    };
    loadUser();
  }, []);

  const login = async (userData: AuthUser) => {
    setUser(userData);
    setCurrentUserId(userData.id);
    updateUserProfile({
      name: userData.name,
      city: userData.city,
      phone: userData.phone,
    });
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
  };

  const logout = async () => {
    setUser(null);
    setCurrentUserId(null);
    await AsyncStorage.removeItem(STORAGE_KEY);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}