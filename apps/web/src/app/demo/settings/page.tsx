import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSampleAccess, SAMPLE_COOKIE } from "../../../server/demo/sample-session";
import { WorkspaceShell } from "../../../components/layout/WorkspaceShell";
import styles from "../../../styles/workspace-layout.module.css";
import { QuickSwitchSettings } from "../../../features/quick-switch/QuickSwitchSettings";
import { SettingsTabs } from "../../../components/layout/SettingsTabs";
import { SettingRow } from "../../../components/ui/SettingRow";
import { ActionLink } from "../../../components/ui/ActionLink";

export default async function SampleSettingsPage() {
  if (!readSampleAccess((await cookies()).get(SAMPLE_COOKIE)?.value)) redirect("/demo/start");

  return <WorkspaceShell title="설정" active="settings" mode="sample">
    <div className={styles.settingsBody}>
      <div className={styles.settingsCanvas}>
        <SettingsTabs
          panels={{
            account: <p>샘플 체험 중입니다. 개인 계정 설정은 정식 사용에서 관리할 수 있어요.</p>,
            folders: <>
              <p>실제 문서 분류 사례의 대표 16개를 체험합니다. 채팅은 준비된 답변을 선택하며 진행하고 외부 AI를 호출하지 않습니다. 파일 작업은 이 탭의 가상 자료에만 적용됩니다.</p>
              <a href="/demo">대화로 돌아가기</a>
            </>,
            editor: <p>샘플 문서는 미리보기로 확인할 수 있어요. 실제 문서 편집 설정은 정식 사용에서 관리합니다.</p>,
            controls: <><SettingRow title="사용 안내" description="실제 화면을 따라 폴더·채팅·기록함 사용 방법을 다시 확인합니다.">
              <ActionLink href="/demo?guide=1" variant="secondary">사용 방법 다시 보기</ActionLink>
            </SettingRow><QuickSwitchSettings /></>,
          }}
        />
      </div>
    </div>
  </WorkspaceShell>;
}
