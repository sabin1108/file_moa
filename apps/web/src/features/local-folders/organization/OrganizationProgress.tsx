import { WorkflowStepper } from "../../../components/ui/WorkflowStepper";
import type { OrganizationPreparationState } from "./organization-preparation-controller";

const steps = [{ id: "scope", label: "자료 범위" }, { id: "basis", label: "정리 기준" }, { id: "destination", label: "목적지" }, { id: "confirm", label: "자료 확인" }, { id: "review", label: "계획 검토" }, { id: "result", label: "결과" }];

export function OrganizationProgress({ state, completed = false, reviewing = false }: {
  state: OrganizationPreparationState; completed?: boolean; reviewing?: boolean;
}) {
  return <WorkflowStepper steps={steps} current={completed ? "result" : reviewing ? "review" : state.conversationStep === "coverage" ? "scope" : state.conversationStep ?? "confirm"} label="자료 정리 진행 단계" />;
}
