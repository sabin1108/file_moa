"use client";

import { useState } from "react";
import type { SampleCatalog, SampleSession } from "../../shared/sample-contract";
import { SampleWorkspaceStore } from "./sample-workspace-store";
import { GuidedSampleConversation } from "./guided/GuidedSampleConversation";
import { SampleFilesWorkspace } from "./files/SampleFilesWorkspace";

export function SampleWorkspace({ catalog, session, remainingMs, view = "chat", initialPath }: {
  catalog: SampleCatalog;
  session: SampleSession;
  remainingMs: number;
  view?: "chat" | "files";
  initialPath?: readonly string[];
}) {
  const [store] = useState(() => new SampleWorkspaceStore(catalog, { ...session, id: `guided-v1-${session.id}` }, undefined, remainingMs));
  return view === "files" ? <SampleFilesWorkspace sourceCatalog={catalog} store={store} guided initialPath={initialPath} />
    : <GuidedSampleConversation catalog={catalog} store={store} />;
}
