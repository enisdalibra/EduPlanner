import type { ComponentType } from "react";
import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  FileSpreadsheet,
  History,
  Info,
  LayoutDashboard,
  Library,
  NotebookPen,
  Presentation,
  Settings,
  Users,
} from "lucide-react";

export interface NavItem {
  icon: ComponentType<{ className?: string }>;
  labelKey: string;
  href: string;
}

export interface NavGroup {
  labelKey: string;
  items: NavItem[];
}

export interface RouteMeta {
  groupKey?: string;
  labelKey: string;
}

export const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: "sidebar.groupOverview",
    items: [
      { icon: LayoutDashboard, labelKey: "sidebar.dashboard", href: "/" },
      { icon: CalendarDays, labelKey: "sidebar.calendar", href: "/calendar" },
    ],
  },
  {
    labelKey: "sidebar.groupAcademic",
    items: [
      { icon: Presentation, labelKey: "sidebar.classes", href: "/classes" },
      { icon: Library, labelKey: "sidebar.subjects", href: "/subjects" },
      { icon: Users, labelKey: "sidebar.students", href: "/students" },
      { icon: ClipboardCheck, labelKey: "sidebar.attendance", href: "/attendance" },
      { icon: FileSpreadsheet, labelKey: "sidebar.gradebook", href: "/grades" },
    ],
  },
  {
    labelKey: "sidebar.groupTeaching",
    items: [
      { icon: BookOpen, labelKey: "sidebar.materials", href: "/materials" },
      { icon: NotebookPen, labelKey: "sidebar.journals", href: "/journals" },
      { icon: ClipboardList, labelKey: "sidebar.evaluations", href: "/evaluations" },
      { icon: History, labelKey: "sidebar.teachingLogs", href: "/teaching-logs" },
    ],
  },
];

export const FOOTER_NAV_ITEMS: NavItem[] = [
  { icon: Settings, labelKey: "sidebar.settings", href: "/settings" },
  { icon: Info, labelKey: "sidebar.about", href: "/about" },
];

export const STATIC_ROUTE_META: Record<string, RouteMeta> = {
  ...Object.fromEntries(
    NAV_GROUPS.flatMap((group) =>
      group.items.map((item) => [
        item.href,
        item.href === "/"
          ? { labelKey: item.labelKey }
          : { groupKey: group.labelKey, labelKey: item.labelKey },
      ])
    )
  ),
  ...Object.fromEntries(
    FOOTER_NAV_ITEMS.map((item) => [item.href, { labelKey: item.labelKey }])
  ),
  "/profile": { labelKey: "sidebar.profile" },
};
