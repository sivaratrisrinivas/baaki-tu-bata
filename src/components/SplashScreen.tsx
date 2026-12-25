"use client";

import { useEffect, useState } from "react";
import { prefersReducedMotion, SN_TUNING } from "@/lib/second-nature";

const STORAGE_KEY = "btb_splash_seen_v1";

export function SplashScreen() {
  const [phase, setPhase] = useState<"hidden" | "show" | "leaving">("hidden");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const forceSplash = params.get("splash") === "1";

    if (!forceSplash) {
      if (prefersReducedMotion()) return;
      try {
        if (window.sessionStorage.getItem(STORAGE_KEY) === "1") return;
        window.sessionStorage.setItem(STORAGE_KEY, "1");
      } catch {
        // Ignore storage errors
      }
    }

    setPhase("show");
    if (forceSplash) return;

    const holdTimer = window.setTimeout(() => {
      setPhase("leaving");
    }, SN_TUNING.splashHoldMs);

    const doneTimer = window.setTimeout(() => {
      setPhase("hidden");
    }, SN_TUNING.splashHoldMs + SN_TUNING.splashFadeMs);

    return () => {
      window.clearTimeout(holdTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  if (phase === "hidden") return null;

  return (
    <div
      className={phase === "leaving" ? "lg-splash leaving" : "lg-splash"}
      role="presentation"
      onClick={() => setPhase("hidden")}
    >
      <img
        src="/images/splash-art.webp"
        alt=""
        width={720}
        height={1280}
        className="lg-splash-bg"
      />
      <div className="lg-splash-veil" aria-hidden="true" />
      <div className="lg-splash-badge lg-glass">
        <img
          src="/images/logo-mark.webp"
          alt="Baaki Tu Bata"
          width={64}
          height={64}
          className="lg-splash-logo"
        />
        <span>Baaki Tu Bata</span>
      </div>
    </div>
  );
}
