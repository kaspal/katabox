import {
  BarChart3,
  Clock3,
  Code2,
  Dumbbell,
  FlaskConical,
  GraduationCap,
  Home,
  List,
  School,
  Settings2,
  Timer,
} from "lucide-react";

type Path =
  | "/"
  | "/learn"
  | "/library"
  | "/practice"
  | "/kata"
  | "/interview"
  | "/classroom"
  | "/progress"
  | "/settings"
  | "/dev/smoke";

export type NavItem = {
  to: Path;
  labelKey:
    | "nav.home"
    | "nav.learn"
    | "nav.problems"
    | "nav.practice"
    | "nav.kata"
    | "nav.interview"
    | "nav.classroom"
    | "nav.progress"
    | "nav.settings"
    | "nav.smoke";
  icon: typeof Home;
  /** Other places that belong to this menu item: it is lit there too. */
  also?: readonly string[];
};

/** The side menu (ADR 0052). */
export const NAV: NavItem[] = [
  { to: "/", labelKey: "nav.home", icon: Home },
  { to: "/learn", labelKey: "nav.learn", icon: GraduationCap },
  { to: "/library", labelKey: "nav.problems", icon: List, also: ["/problems", "/create"] },
  { to: "/practice", labelKey: "nav.practice", icon: Clock3, also: ["/kata", "/interview", "/classroom"] },
  { to: "/progress", labelKey: "nav.progress", icon: BarChart3 },
];

/** At the bottom of the side menu, under Search. */
export const NAV_SETTINGS: NavItem = { to: "/settings", labelKey: "nav.settings", icon: Settings2, also: ["/help"] };

/** Development only: the temporary smoke screen. */
export const DEV_NAV: NavItem[] = import.meta.env.DEV
  ? [{ to: "/dev/smoke", labelKey: "nav.smoke", icon: FlaskConical }]
  : [];

/** Every page the Search window can open: the menu's, and the ones behind Practice. */
export const PAGES: NavItem[] = [
  ...NAV,
  { to: "/kata", labelKey: "nav.kata", icon: Dumbbell },
  { to: "/interview", labelKey: "nav.interview", icon: Timer },
  { to: "/classroom", labelKey: "nav.classroom", icon: School },
  NAV_SETTINGS,
  ...DEV_NAV,
];

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

/** Whether the menu item is lit at this address. */
export const isLit = (item: NavItem, path: string): boolean =>
  item.to === "/" ? path === "/" : [item.to, ...(item.also ?? [])].some((b) => under(path, b));

export const WORKSPACE_ICON = Code2;
