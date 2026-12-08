import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { GUIDED_CATALOG } from "../../features/sample-workspace/guided/guided-case";
import { readSampleAccess, SAMPLE_COOKIE } from "../../server/demo/sample-session";
import { SampleWorkspace } from "../../features/sample-workspace/SampleWorkspace";

export const metadata = { title: "샘플 작업 공간 · 모아" };

export default async function SamplePage() {
  const access = readSampleAccess((await cookies()).get(SAMPLE_COOKIE)?.value);

  if (!access) redirect("/demo/start");

  return (
    <SampleWorkspace
      key={access.session.id}
      catalog={GUIDED_CATALOG}
      session={access.session}
      remainingMs={access.remainingMs}
    />
  );
}
