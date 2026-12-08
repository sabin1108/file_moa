import React from "react";
import { createRoot } from "react-dom/client";
import { SampleWorkspace } from "../../src/features/sample-workspace/SampleWorkspace";
import { GUIDED_CATALOG } from "../../src/features/sample-workspace/guided/guided-case";
import { NavigationGuardProvider } from "../../src/components/navigation/NavigationGuard";
import "../../src/styles/globals.css";

createRoot(document.getElementById("fixture")!).render(<NavigationGuardProvider>
  <SampleWorkspace catalog={GUIDED_CATALOG} session={{ kind: "sample", id: "guided-browser-fixture", expiresAt: Date.now() + 3_600_000, version: "1" }}
    remainingMs={3_600_000} view={location.pathname.endsWith("/files") ? "files" : "chat"} />
</NavigationGuardProvider>);
