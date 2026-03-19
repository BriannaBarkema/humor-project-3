"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

function Btn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "rounded-xl border px-3 py-2 text-sm font-bold " +
        (active
          ? "border-slate-300 bg-slate-100 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50"
          : "border-slate-200 bg-white text-slate-900 opacity-80 hover:opacity-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100")
      }
    >
      {children}
    </button>
  );
}

export default function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return (
    <div className="flex items-center gap-2">
      <Btn active={theme === "system"} onClick={() => setTheme("system")}>
        System
      </Btn>
      <Btn active={theme === "light"} onClick={() => setTheme("light")}>
        Light
      </Btn>
      <Btn active={theme === "dark"} onClick={() => setTheme("dark")}>
        Dark
      </Btn>
    </div>
  );
}