// The three layouts as icons (mockup N5): a window with text and code, one with a cube, one
// with the code sign. Their names are tooltips and what a screen reader says.
import { useTranslation } from "react-i18next";
import { Segmented } from "@/components/parts";
import { WORK_LAYOUTS, type WorkLayout } from "./layouts";

const FRAME = "M5 3.5h18a2.5 2.5 0 0 1 2.5 2.5v12a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 18V6A2.5 2.5 0 0 1 5 3.5z";
const DRAWN: Record<WorkLayout, string> = {
  text: "M13 3.5v17M6 8.5h4M6 12h4M6 15.5h2.5M18 9l-2 3 2 3M20.7 9l2 3-2 3",
  picture: "M9.5 3.5v17M17.5 6.8l4.5 2.6v5.2l-4.5 2.6-4.5-2.6V9.4zM13 9.4l4.5 2.6 4.5-2.6M17.5 12v5.2",
  code: "M10.5 8.5 7 12l3.5 3.5M17.5 8.5 21 12l-3.5 3.5M15 7.8l-2 8.4",
};

export function LayoutSwitch({ value, onChange }: { value: WorkLayout; onChange: (l: WorkLayout) => void }) {
  const { t } = useTranslation();
  return (
    <Segmented
      quiet
      label={t("workspace.layouts.label")}
      value={value}
      onChange={onChange}
      data-testid="layout-switch"
      options={WORK_LAYOUTS.map((l) => ({
        value: l,
        name: t(`workspace.layouts.${l}`) + (l === "picture" ? " (Ctrl+Shift+E)" : ""),
        testId: `layout-${l}`,
        label: (
          <svg width="28" height="24" viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d={`${FRAME}${DRAWN[l]}`} />
          </svg>
        ),
      }))}
    />
  );
}
