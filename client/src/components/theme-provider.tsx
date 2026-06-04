import * as React from "react";

export type Theme = "light" | "dark" | "system";

const STORAGE_KEY = "theme";

type ThemeContextValue = {
  /** The user's preference: light | dark | system */
  theme: Theme;
  /** The actually-applied theme after resolving "system" */
  resolvedTheme: "light" | "dark";
  setTheme: (theme: Theme) => void;
  /** Convenience toggle between light and dark (sets an explicit preference) */
  toggleTheme: () => void;
};

const ThemeContext = React.createContext<ThemeContextValue | undefined>(undefined);

function getSystemTheme(): "light" | "dark" {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function getStoredTheme(): Theme {
  if (typeof window === "undefined") return "system";
  const stored = window.localStorage.getItem(STORAGE_KEY) as Theme | null;
  return stored === "light" || stored === "dark" || stored === "system" ? stored : "system";
}

/** Applies (or removes) the `dark` class on <html>. */
function applyThemeClass(resolved: "light" | "dark") {
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
}

/**
 * Sets the initial theme class on <html> as early as possible to avoid a flash
 * of the wrong theme. Call once before React renders (see main.tsx).
 */
export function initTheme() {
  const theme = getStoredTheme();
  const resolved = theme === "system" ? getSystemTheme() : theme;
  applyThemeClass(resolved);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = React.useState<Theme>(() => getStoredTheme());
  const [resolvedTheme, setResolvedTheme] = React.useState<"light" | "dark">(() =>
    (getStoredTheme() === "system" ? getSystemTheme() : getStoredTheme()) as "light" | "dark",
  );

  const setTheme = React.useCallback((next: Theme) => {
    setThemeState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
    const resolved = next === "system" ? getSystemTheme() : next;
    setResolvedTheme(resolved);
    applyThemeClass(resolved);
  }, []);

  const toggleTheme = React.useCallback(() => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  }, [resolvedTheme, setTheme]);

  // Keep "system" preference in sync with OS changes.
  React.useEffect(() => {
    if (theme !== "system" || !window.matchMedia) return;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const resolved = getSystemTheme();
      setResolvedTheme(resolved);
      applyThemeClass(resolved);
    };
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [theme]);

  const value = React.useMemo<ThemeContextValue>(
    () => ({ theme, resolvedTheme, setTheme, toggleTheme }),
    [theme, resolvedTheme, setTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * Standalone theme controller used as a fallback when no ThemeProvider is an
 * ancestor. Keeps the toggle fully functional (writes the class + localStorage
 * directly) instead of throwing and white-screening the app.
 */
function useStandaloneTheme(): ThemeContextValue {
  const [theme, setThemeState] = React.useState<Theme>(() => getStoredTheme());
  const [resolvedTheme, setResolvedTheme] = React.useState<"light" | "dark">(() =>
    (getStoredTheme() === "system" ? getSystemTheme() : getStoredTheme()) as "light" | "dark",
  );
  const setTheme = React.useCallback((next: Theme) => {
    setThemeState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
    const resolved = next === "system" ? getSystemTheme() : next;
    setResolvedTheme(resolved);
    applyThemeClass(resolved);
  }, []);
  const toggleTheme = React.useCallback(() => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  }, [resolvedTheme, setTheme]);
  return { theme, resolvedTheme, setTheme, toggleTheme };
}

export function useTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext);
  // Always call the fallback hook (rules-of-hooks safe); prefer real context.
  const fallback = useStandaloneTheme();
  return ctx ?? fallback;
}
