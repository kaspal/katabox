// Practice (ADR 0052): the hub of Kata, Interview, Classroom and the focus timer.
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Page, SideBox } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { FocusCard } from "@/practice/focus";

export function Practice() {
  const { t } = useTranslation();
  const places = [
    { to: "/kata", title: t("kata.title"), text: t("kata.intro") },
    { to: "/interview", title: t("practice.interview.title"), text: t("practice.interview.intro") },
    { to: "/classroom", title: t("classroom.title"), text: t("classroom.intro") },
  ] as const;
  return (
    <Page title={t("practice.hub.title")} lead={t("practice.hub.lead")}>
      <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,20rem),1fr))]">
        {places.map((p) => (
          <SideBox key={p.to} title={p.title}>
            <p className="flex-1 text-muted-foreground">{p.text}</p>
            <Button asChild variant="outline" className="self-start">
              <Link to={p.to} aria-label={`${t("practice.hub.open")}: ${p.title}`}>
                {t("practice.hub.open")}
              </Link>
            </Button>
          </SideBox>
        ))}
      </div>
      <SideBox title={t("focus.title")}>
        <FocusCard />
      </SideBox>
    </Page>
  );
}
