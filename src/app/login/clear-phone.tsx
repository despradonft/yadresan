"use client";
import { useEffect } from "react";
import { clearPhoneReminders, isNativeApp } from "@/components/pwa/phone-reminders";

/** Signed out in the phone app (logout or a deleted account): remove the previous account's reminder alarms. */
export function ClearPhone() {
  useEffect(() => {
    if (isNativeApp()) clearPhoneReminders().catch(() => {});
  }, []);
  return null;
}
