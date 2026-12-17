import React, { useMemo } from "react";
import { ClerkProvider, useClerk, useUser } from "@clerk/react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./style.css";
import "./theme.css";
import { installDiagnostics } from "./lib/diagnostics";
installDiagnostics();

async function loadPublishableKey(): Promise<string | undefined> {
  const localKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
  if (localKey) return localKey;
  try {
    const response = await fetch("/api/auth/config", {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (response.ok) return (await response.json()).publishableKey;
  } catch {
    // Offline practice remains available when the API cannot be reached.
  }
}

function ClerkApp() {
  const clerk = useClerk();
  const { user } = useUser();
  const account = useMemo(() => user ? {
    id: user.id,
    name: user.fullName || user.primaryEmailAddress?.emailAddress || "Account",
    email: user.primaryEmailAddress?.emailAddress ?? "",
  } : null, [user]);
  return <App user={account} clerk={clerk} />;
}

const root = ReactDOM.createRoot(document.getElementById("root")!);
void loadPublishableKey().then(key => {
  root.render(
    <React.StrictMode>
      {key ? <ClerkProvider publishableKey={key}><ClerkApp /></ClerkProvider> : <App user={null} />}
    </React.StrictMode>,
  );
});
