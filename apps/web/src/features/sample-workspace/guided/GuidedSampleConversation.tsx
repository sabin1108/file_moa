"use client";

import type { SampleCatalog } from "../../../shared/sample-contract";
import type { SampleWorkspaceStore } from "../sample-workspace-store";
import { SampleConversation } from "../conversation/SampleConversation";
import { preparedAnswer, preparedOrganization } from "./prepared-actions";

export function GuidedSampleConversation({ catalog, store }: { catalog: SampleCatalog; store: SampleWorkspaceStore }) {
  return <SampleConversation catalog={catalog} store={store} answerAction={preparedAnswer} organizeAction={preparedOrganization} prepared />;
}
