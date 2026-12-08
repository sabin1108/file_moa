export const runtime = "nodejs";

export async function POST() {
  return Response.json({ error: "guided-demo", message: "선택형 사례 체험에서는 AI를 호출하지 않습니다. /demo에서 준비된 답변을 선택해 주세요." },
    { status: 410, headers: { "cache-control": "no-store" } });
}
