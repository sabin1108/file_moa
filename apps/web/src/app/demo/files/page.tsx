import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { GUIDED_CATALOG } from "../../../features/sample-workspace/guided/guided-case";
import { readSampleAccess, SAMPLE_COOKIE } from "../../../server/demo/sample-session";
import { SampleWorkspace } from "../../../features/sample-workspace/SampleWorkspace";

export const metadata = { title: "내 파일 · 모아 샘플" };

export default async function SampleFilesPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const access = readSampleAccess((await cookies()).get(SAMPLE_COOKIE)?.value);

  if (!access) redirect("/demo/start?view=files");

  const { view } = await searchParams;

  return (
    <SampleWorkspace
      key={access.session.id}
      catalog={GUIDED_CATALOG}
      session={access.session}
      remainingMs={access.remainingMs}
      view="files"
      initialPath={view === "result" ? ["정리한 자료"] : undefined}
    />
  );
}
