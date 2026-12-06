import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ENI_184_FILES = [
  "src/features/attendance/AttendanceView.tsx",
  "src/features/attendance/components/AttendanceSection.tsx",
  "src/features/attendance/hooks/useAttendanceEditor.ts",
  "src/features/attendance/api.ts",
  "src/features/grades/GradebookView.tsx",
  "src/features/grades/components/GradebookTable.tsx",
  "src/features/grades/api.ts",
];

describe("ENI-184 Assessment Flows (Attendance & Gradebook) base-vega architecture", () => {
  it("excludes legacy Material Symbols Icon, .panel, .btn-*, .table-wrapper, rounded-3xl, shadow-primary-glow, #6246ea, *-gray-*, *-slate-*, and window confirm()", () => {
    for (const relPath of ENI_184_FILES) {
      const content = readFileSync(path.resolve(relPath), "utf8");
      expect(content, `${relPath} must not import legacy Icon`).not.toMatch(
        /from\s+["']@\/components\/ui\/icon["']/,
      );
      expect(content, `${relPath} must not render <Icon />`).not.toMatch(/<Icon\b/);
      expect(content, `${relPath} must not contain *-gray-*`).not.toMatch(
        /\b[a-z-]+-gray-\d+\b/,
      );
      expect(content, `${relPath} must not contain *-slate-*`).not.toMatch(
        /\b[a-z-]+-slate-\d+\b/,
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
      expect(content, `${relPath} must not use window confirm()`).not.toMatch(
        /\bconfirm\s*\(/,
      );
      expect(content, `${relPath} must not use legacy danger token`).not.toMatch(
        /\b(?:text|bg|border)-danger\b/,
      );
    }
  });

  it("ensures AttendanceSection uses PageHeader, ChartContainer, shadcn Table, tabular-nums, and semantic tokens", () => {
    const content = readFileSync(
      path.resolve("src/features/attendance/components/AttendanceSection.tsx"),
      "utf8",
    );
    expect(content).toContain("PageHeader");
    expect(content).toContain("ChartContainer");
    expect(content).toContain("TableHeader");
    expect(content).toContain("TableBody");
    expect(content).toContain("tabular-nums");
    expect(content).toContain("var(--success)");
    expect(content).toContain("var(--warning)");
    expect(content).toContain("var(--destructive)");
    expect(content).toContain("var(--muted-foreground)");
    expect(content).toContain("aria-pressed");
  });

  it("ensures GradebookView uses PageHeader, AlertDialog, tabular-nums, and keeps Excel export lazy-loaded via GradeService", () => {
    const content = readFileSync(
      path.resolve("src/features/grades/GradebookView.tsx"),
      "utf8",
    );
    expect(content).toContain("PageHeader");
    expect(content).toContain("AlertDialog");
    expect(content).toContain("tabular-nums");
    expect(content).toContain("GradeService");
    expect(content).not.toContain("write-excel-file");
  });

  it("ensures GradebookTable preserves @tanstack/react-virtual, shadcn Table, sticky headers, tabular-nums, and KKM semantic badges", () => {
    const content = readFileSync(
      path.resolve("src/features/grades/components/GradebookTable.tsx"),
      "utf8",
    );
    expect(content).toContain("useVirtualizer");
    expect(content).toContain("TableHeader");
    expect(content).toContain("TableBody");
    expect(content).toContain("TableRow");
    expect(content).toContain("TableHead");
    expect(content).toContain("TableCell");
    expect(content).toContain("sticky top-0");
    expect(content).toContain("md:sticky");
    expect(content).not.toContain("z-30");
    expect(content).toContain("tabular-nums");
    expect(content).toContain("aria-invalid");
    expect(content).toContain('variant="success"');
    expect(content).toContain('variant="destructive"');
  });
});
