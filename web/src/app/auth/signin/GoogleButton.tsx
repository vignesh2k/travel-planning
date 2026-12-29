"use client";

import Script from "next/script";
import { useRef, useState } from "react";
import { GOOGLE_CLIENT_ID } from "@/lib/google-client";

interface GoogleIdentity {
  initialize(options: { client_id: string; callback: (result: { credential: string }) => void }): void;
  renderButton(element: HTMLElement, options: Record<string, string>): void;
}

export function GoogleButton() {
  const button = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("Loading Google sign-in…");

  async function callback({ credential }: { credential: string }) {
    setStatus("Signing in…");
    try {
      const response = await fetch("/auth/callback", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential }),
      });
      if (response.ok) return window.location.replace("/");
      if (response.status === 403) return setStatus("This Google account isn't on the Atlas guest list.");
    } catch { /* Show the retry message below. */ }
    setStatus("Sign-in failed. Please try again.");
  }

  function render() {
    const google = (window as Window & { google?: { accounts: { id: GoogleIdentity } } }).google;
    if (!google || !button.current) return setStatus("Refresh to retry Google sign-in.");
    google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback });
    google.accounts.id.renderButton(button.current, { theme: "outline", size: "large", width: "250" });
    setStatus("");
  }

  return <>
    <Script src="https://accounts.google.com/gsi/client" onReady={render}
      onError={() => setStatus("Google sign-in was blocked. Check your browser settings and refresh.")} />
    <div ref={button} />
    {status && <p role="status" className="text-sm text-ink-700">{status}</p>}
  </>;
}
