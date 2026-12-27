// Progress (ADR 0019, 0021, 0052), in tabs so none needs a long scroll:
// - Overview: the map, what is solved, the year, the review queue and the languages;
// - By pattern: each pattern with its next problem;
// - By topic: solved by tag, and Learn topics viewed per subject;
// - Plan, Katas, Mistakes; History: past mock interviews.
// The tab is in the URL (`?tab=`) and the last one is remembered (`progress.tab`).
import { useCallback } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Page, SideBox } from "@/components/parts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PROGRESS_TABS, useRememberedTab, type ProgressTab } from "@/lib/pageTabs";
import { KatasTab } from "@/practice/kata";
import { MistakesTab } from "@/practice/journal";
import { PastInterviews } from "@/practice/PastInterviews";
import { PlanTab } from "@/practice/plan";
import { Overview } from "@/practice/progress/Overview";
import { Patterns } from "@/practice/progress/Patterns";
import { Topics } from "@/practice/progress/Topics";

export function Progress() {
  const { t } = useTranslation();
  const navigate = useNavigate({ from: "/progress" });
  const search = useSearch({ from: "/progress" });
  const toUrl = useCallback((tab: ProgressTab) => void navigate({ search: { tab }, replace: true }), [navigate]);
  const [tab, setTab] = useRememberedTab("progress.tab", PROGRESS_TABS, "overview", search.tab, toUrl);
  return (
    <Tabs value={tab} onValueChange={setTab} className="min-h-full gap-0">
      <Page
        title={t("progress.title")}
        className="min-h-0 flex-1 gap-4"
        actions={
          <TabsList variant="page" aria-label={t("progress.tabs.label")} className="h-auto flex-wrap justify-start" data-testid="progress-tabs">
            {PROGRESS_TABS.map((id) => (
              <TabsTrigger key={id} value={id} data-testid={`progress-tab-${id}`}>
                {t(`progress.tabs.${id}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        }
      >
        <TabsContent value="overview" className="flex flex-1 flex-col">
          <Overview />
        </TabsContent>
        <TabsContent value="patterns">
          <Patterns />
        </TabsContent>
        <TabsContent value="topics">
          <Topics />
        </TabsContent>
        <TabsContent value="plan">
          <PlanTab />
        </TabsContent>
        <TabsContent value="katas">
          <KatasTab />
        </TabsContent>
        <TabsContent value="mistakes">
          <MistakesTab />
        </TabsContent>
        <TabsContent value="history">
          <SideBox title={t("practice.interview.history")}>
            <PastInterviews />
          </SideBox>
        </TabsContent>
      </Page>
    </Tabs>
  );
}
