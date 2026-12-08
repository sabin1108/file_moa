import type { SampleCatalog } from "../../../shared/sample-contract";
import data from "./guided-case.json";

export const GUIDED_CASE = data.case;

export const GUIDED_CATALOG: SampleCatalog = {
  version: "1",
  folders: data.catalog.folders,
  documents: data.catalog.documents.map(document => ({ ...document, format: "md" as const })),
};

export const GUIDED_TARGETS: Readonly<Record<string, string>> = Object.fromEntries(
  data.sources.map(source => [source.id, source.targetFolderId]),
);

export const GUIDED_SOURCES: Readonly<Record<string, string>> = Object.fromEntries(
  data.sources.map(source => [source.id, source.source]),
);
