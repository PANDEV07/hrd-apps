"use client";

import { useEffect, useState } from "react";

export function getCurrentWibTimeString(): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Makassar",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date());
}

export function WibClock({ className }: { className?: string }) {
  const [clockText, setClockText] = useState("");

  useEffect(() => {
    const tick = () => setClockText(getCurrentWibTimeString());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <span className={`tabular-nums ${className || ""}`}>
      {clockText || "--:--:--"}
    </span>
  );
}
