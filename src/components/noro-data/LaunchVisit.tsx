"use client";
import { useEffect } from "react";
export function LaunchVisit() {
 useEffect(() => {
  if (navigator.webdriver) return;
  void fetch("/api/noro-data/visit", { method: "POST", credentials: "same-origin" }).catch(() => {});
 }, []);
 return null;
}
