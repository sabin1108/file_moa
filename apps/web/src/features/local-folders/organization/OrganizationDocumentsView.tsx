"use client";

import { useState } from "react";
import { SourceFileRow } from "../browsing/file-list/SourceFileRow";
import type { SnapshotDocument } from "./source-snapshot-rules";
import styles from "./organization-preparation.module.css";

/** 이미 읽은 선택·발췌만 표시한다. 파일을 다시 읽거나 AI에 보내지 않는다. */

export function OrganizationDocumentsView({
  documents,
  selectedIds,
  candidateIds,
  pending,
  onToggle,
  showVersionDetails = true,
  showOutline = false,
}: {
  documents: readonly SnapshotDocument[];
  selectedIds: readonly string[];
  candidateIds: readonly string[];
  pending: boolean;
  onToggle: (id: string) => void;
  showVersionDetails?: boolean;
  showOutline?: boolean;
}) {
  const [previewId, setPreviewId] = useState<string | null>(null);

  return (
    <ul className={styles.documents} aria-label="자료별 발췌와 선택">
      {documents.map((document) => (
        <li key={document.id}>
          <SourceFileRow
            name={document.name}
            selected={selectedIds.includes(document.id)}
            previewing={previewId === document.id}
            selecting
            selectionDisabled={pending}
            previewDisabled={false}
            onToggle={() => onToggle(document.id)}
            onLongSelect={() => onToggle(document.id)}
            onPreview={() =>
              setPreviewId(previewId === document.id ? null : document.id)
            }
          />
          <p className={styles.note}>
            {document.path.join(" / ")}
            {document.ocr && " · OCR 인식 글 · 원본 대조 필요"}
            {!candidateIds.includes(document.id) &&
              " · 직접 추가할 수 있어요"}
          </p>
          {previewId === document.id
            && (
              <div className={styles.excerpt}>
                <h4>{document.name}의 전송 후보 발췌</h4>
                <pre>
                  {document.excerpt || "(빈 문서)"}
                </pre>
                {showOutline && document.outline && <>
                  <h4>문서 제목 발췌 · 일부 제목만 포함</h4>
                  <pre>{document.outline}</pre>
                </>}
                {showVersionDetails && <details>
                  <summary>원본 버전 정보</summary>
                  <p>
                    {document.size}바이트 · 수정 시각{" "}
                    {new Date(document.lastModified).toLocaleString("ko-KR")}
                  </p>
                  <p>전체 SHA256: {document.sha256}</p>
                  <p>발췌 SHA256: {document.excerptHash}</p>
                </details>}
              </div>
            )}
        </li>
      ))}
    </ul>
  );
}
