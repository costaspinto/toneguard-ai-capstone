"use client";

import { RefreshCw, ShieldAlert } from "lucide-react";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main className="error-screen">
          <div className="error-panel">
            <span className="error-symbol"><ShieldAlert size={22} /></span>
            <p className="section-kicker">APPLICATION ERROR</p>
            <h1>ToneGuard could not load.</h1>
            <p>Refresh the workspace. If this keeps happening, check the deployment logs using your hosting provider.</p>
            <button type="button" onClick={reset}><RefreshCw size={15} /> Reload workspace</button>
          </div>
        </main>
      </body>
    </html>
  );
}
