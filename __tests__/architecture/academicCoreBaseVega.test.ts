import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ENI_183_FILES = [
  "src/features/classes/ClassesView.tsx",
  "src/features/classes/ClassDetailView.tsx",
  "src/features/classes/components/ScheduleEditorDialog.tsx",
  "src/features/classes/hooks/useScheduleEditor.ts",
  "src/features/subjects/SubjectsView.tsx",
  "src/features/students/StudentsView.tsx",
  "src/features/students/StudentDetailView.tsx",
  "src/features/students/components/StudentTable.tsx",
];

describe("ENI-183 Academic Core (Classes, Subjects, & Students) base-vega architecture", () => {
  it("excludes legacy Material Symbols Icon, .panel, .btn-*, .table-wrapper, rounded-3xl, shadow-primary-glow, #6246ea, *-gray-*, and *-slate-*", () => {
    for (const relPath of ENI_183_FILES) {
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
    }
  });

  it("ensures all route views use PageHeader and AlertDialog for destructive actions", () => {
    const viewFiles = [
      "src/features/classes/ClassesView.tsx",
      "src/features/classes/ClassDetailView.tsx",
      "src/features/subjects/SubjectsView.tsx",
      "src/features/students/StudentsView.tsx",
      "src/features/students/StudentDetailView.tsx",
    ];
    for (const relPath of viewFiles) {
      const content = readFileSync(path.resolve(relPath), "utf8");
      expect(content, `${relPath} must use PageHeader`).toContain("PageHeader");
      expect(content, `${relPath} must use AlertDialog`).toContain("AlertDialog");
    }
  });

  it("ensures StudentTable preserves @tanstack/react-virtual, shadcn Table, and horizontal scroll safety", () => {
    const content = readFileSync(
      path.resolve("src/features/students/components/StudentTable.tsx"),
      "utf8",
    );
    expect(content).toContain("useVirtualizer");
    expect(content).toContain("TableHeader");
    expect(content).toContain("TableBody");
    expect(content).toContain("TableRow");
    expect(content).toContain("min-w-[640px]");
    expect(content).toContain("font-mono");
    expect(content).toContain("tabular-nums");
  });

  it("ensures StudentDetailView uses font-mono tabular-nums for NIS and summary numbers", () => {
    const content = readFileSync(
      path.resolve("src/features/students/StudentDetailView.tsx"),
      "utf8",
    );
    expect(content).toContain("font-mono");
    expect(content).toContain("tabular-nums");
    expect(content).toContain("TableHeader");
    expect(content).toContain("TableBody");
  });

  it("ensures StudentsView keeps Excel import/export lazy-loaded via StudentService", () => {
    const content = readFileSync(
      path.resolve("src/features/students/StudentsView.tsx"),
      "utf8",
    );
    expect(content).not.toContain("read-excel-file");
    expect(content).not.toContain("write-excel-file");
    expect(content).toContain("StudentService");
  });
});
