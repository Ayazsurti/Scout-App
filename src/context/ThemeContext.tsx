import React, { createContext, useContext, useState } from "react";

export type ThemeMode = "light" | "dark";

export interface ThemeColors {
  bg: string;
  card: string;
  border: string;
  text: string;
  subText: string;
  bodyText: string;
  tealText: string;
  softTealBg: string;
  softTealBorder: string;
  iconBg: string;
  inputBg: string;
  divider: string;
  logoutBg: string;
  logoutBorder: string;
  brand: string;
}

const LIGHT_COLORS: ThemeColors = {
  bg: "#F6F7F9",
  card: "#FFFFFF",
  border: "#E5E7EB",
  text: "#111827",
  subText: "#6B7280",
  bodyText: "#374151",
  tealText: "#E64A00",
  softTealBg: "#FFF4ED",
  softTealBorder: "#FFD4BC",
  iconBg: "#F3F4F6",
  inputBg: "#FFFFFF",
  divider: "#F3F4F6",
  logoutBg: "#FEF2F2",
  logoutBorder: "#FECACA",
  brand: "#E64A00",
};

const DARK_COLORS: ThemeColors = {
  bg: "#0F1115",
  card: "#181B20",
  border: "#2A2E37",
  text: "#F9FAFB",
  subText: "#9CA3AF",
  bodyText: "#D1D5DB",
  tealText: "#FF7A33",
  softTealBg: "#2A1810",
  softTealBorder: "#5C2B14",
  iconBg: "#232730",
  inputBg: "#1E222A",
  divider: "#262A33",
  logoutBg: "#2C1618",
  logoutBorder: "#5C2327",
  brand: "#E64A00",
};

interface ThemeContextType {
  theme: ThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: "light",
  isDark: false,
  colors: LIGHT_COLORS,
  setTheme: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>("light");
  const isDark = theme === "dark";
  const colors = isDark ? DARK_COLORS : LIGHT_COLORS;

  const toggleTheme = () => {
    setTheme((prev) => (prev === "light" ? "dark" : "light"));
  };

  return (
    <ThemeContext.Provider
      value={{ theme, isDark, colors, setTheme, toggleTheme }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}