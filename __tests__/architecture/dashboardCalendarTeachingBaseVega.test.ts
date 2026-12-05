import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ENI_182_FILES = [
  "src/features/dashboard/DashboardView.tsx",
  "src/features/dashboard/components/TeachingStatsChart.tsx",
  "src/features/dashboard/hooks/useDashboardStats.ts",
  "src/features/calendar/CalendarView.tsx",
  "src/features/calendar/TaskDialog.tsx",
  "src/features/calendar/hooks/useCalendarModel.ts",
  "src/features/teaching/TeachingLogsView.tsx",
];

describe("ENI-182 Dashboard, Calendar, & Teaching Logs base-vega architecture", () => {
  it("excludes legacy Material Symbols Icon, .panel, .btn-*, .table-wrapper, rounded-3xl, shadow-primary-glow, #6246ea, and *-gray-*", () => {
    for (const relPath of ENI_182_FILES) {
      const content = readFileSync(path.resolve(relPath), "utf8");
      expect(content, `${relPath} must not import legacy Icon`).not.toMatch(
        /from\s+["']@\/components\/ui\/icon["']/,
      );
      expect(content, `${relPath} must not render <Icon />`).not.toMatch(/<Icon\b/);
      expect(content, `${relPath} must not contain *-gray-*`).not.toMatch(
        /\b[a-z-]+-gray-\d+\b/,
      );
      expect(content, `${relPath} must not contain .panel class`).not.toMatch(
        /\bpanel(?:-lg)?\b/,
      );
      expect(content, `${relPath} must not contain .btn-* class`).not.toMatch(
        /\bbtn-(?:primary|danger|success|ghost|sm)\b/,
      );
      expect(content, `${relPath} must not contain .table-wrapper`).not.toContain(
        "table-wrapper",
      );
      expect(content, `${relPath} must not contain rounded-3xl`).not.toContain(
        "rounded-3xl",
      );
      expect(content, `${relPath} must not contain shadow-primary-glow`).not.toContain(
        "shadow-primary-glow",
      );
      expect(content, `${relPath} must not contain #6246ea`).not.toMatch(/#6246ea/i);
    }
  });

  it("ensures DashboardView and TeachingLogsView have no gradient KPI cards", () => {
    for (const relPath of [
      "src/features/dashboard/DashboardView.tsx",
      "src/features/teaching/TeachingLogsView.tsx",
    ]) {
      const content = readFileSync(path.resolve(relPath), "utf8");
      expect(content, `${relPath} must not contain bg-gradient-to-br`).not.toContain(
        "bg-gradient-to-br",
      );
      expect(content, `${relPath} must use PageHeader`).toContain("PageHeader");
      expect(content, `${relPath} must use tabular-nums`).toContain("tabular-nums");
    }
  });

  it("ensures TeachingStatsChart uses shadcn ChartContainer, ChartTooltip, and --chart-* tokens", () => {
    const chartContent = readFileSync(
      path.resolve("src/features/dashboard/components/TeachingStatsChart.tsx"),
      "utf8",
    );
    expect(chartContent).toContain("ChartContainer");
    expect(chartContent).toContain("ChartTooltip");
    expect(chartContent).toContain("ChartTooltipContent");
    expect(chartContent).toMatch(/--chart-[1-5]/);
  });

  it("ensures TeachingLogsView uses shadcn Table and AlertDialog", () => {
    const teachingContent = readFileSync(
      path.resolve("src/features/teaching/TeachingLogsView.tsx"),
      "utf8",
    );
    expect(teachingContent).toContain("AlertDialog");
    expect(teachingContent).toContain("TableHeader");
    expect(teachingContent).toContain("TableBody");
  });

  it("ensures CalendarView uses PageHeader and base-vega primitives", () => {
    const calendarContent = readFileSync(
      path.resolve("src/features/calendar/CalendarView.tsx"),
      "utf8",
    );
    expect(calendarContent).toContain("PageHeader");
    expect(calendarContent).toContain("CardHeader");
    expect(calendarContent).toContain("CardContent");
  });
});
