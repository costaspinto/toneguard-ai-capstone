"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Do not log user content or full exception details to the browser console.
    console.error("ToneGuard interface error", error.digest ? { digest: error.digest } : { message: "Unhandled interface error" });
  }, [error]);

  return (
    <main className="error-screen">
      <div className="error-panel">
        <span className="error-symbol"><AlertTriangle size={22} /></span>
        <p className="section-kicker">WORKSPACE INTERRUPTED</p>
        <h1>Something went wrong.</h1>
        <p>The workspace hit an unexpected error. Your draft is not saved by ToneGuard, so copy any text you need before refreshing.</p>
        <button type="button" onClick={reset}><RefreshCw size={15} /> Try again</button>
      </div>
    </main>
  );
}
