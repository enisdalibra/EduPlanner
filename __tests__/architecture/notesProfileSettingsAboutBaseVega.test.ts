import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ENI_185_FILES = [
  "src/features/notes/MaterialsView.tsx",
  "src/features/notes/JournalsView.tsx",
  "src/features/notes/components/JournalsSection.tsx",
  "src/features/notes/EvaluationsView.tsx",
  "src/features/notes/components/EvaluationsSection.tsx",
  "src/features/notes/components/NotesHubShared.tsx",
  "src/features/notes/hooks/useNotesFilter.ts",
  "src/features/profile/ProfileView.tsx",
  "src/features/settings/SettingsView.tsx",
  "src/features/settings/components/RestorePreviewDialog.tsx",
  "src/features/about/AboutView.tsx",
];

describe("ENI-185 Notes Hubs, Profile, Settings, & About base-vega architecture", () => {
  it("excludes legacy Material Symbols Icon, .panel, .btn-*, .table-wrapper, rounded-3xl, shadow-primary-glow, #6246ea, *-gray-*, *-slate-*, legacy danger token, and window confirm()", () => {
    for (const relPath of ENI_185_FILES) {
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

  it("ensures Notes Hubs use PageHeader, shared NotesFilterBar, Badge, and NoteDeleteDialog", () => {
    for (const relPath of [
      "src/features/notes/MaterialsView.tsx",
      "src/features/notes/components/JournalsSection.tsx",
      "src/features/notes/components/EvaluationsSection.tsx",
    ]) {
      const content = readFileSync(path.resolve(relPath), "utf8");
      expect(content, `${relPath} should use PageHeader`).toContain("PageHeader");
      expect(content, `${relPath} should use NoteDeleteDialog`).toContain("NoteDeleteDialog");
      expect(content, `${relPath} should use NotesFilterBar`).toContain("NotesFilterBar");
      expect(content, `${relPath} should use Badge`).toContain("Badge");
    }

    const shared = readFileSync(
      path.resolve("src/features/notes/components/NotesHubShared.tsx"),
      "utf8",
    );
    expect(shared).toContain("AlertDialog");
    expect(shared).toContain("Select");
    expect(shared).toContain("Input");
  });

  it("ensures ProfileView, SettingsView, RestorePreviewDialog, and AboutView use base-vega primitives", () => {
    const profile = readFileSync(
      path.resolve("src/features/profile/ProfileView.tsx"),
      "utf8",
    );
    expect(profile).toContain("PageHeader");
    expect(profile).toContain("Avatar");
    expect(profile).toContain("Card");

    const settings = readFileSync(
      path.resolve("src/features/settings/SettingsView.tsx"),
      "utf8",
    );
    expect(settings).toContain("PageHeader");
    expect(settings).toContain("Card");
    expect(settings).toContain("Switch");
    expect(settings).toContain("Select");
    expect(settings).toContain("Separator");
    expect(settings).toContain("Alert");

    const restore = readFileSync(
      path.resolve("src/features/settings/components/RestorePreviewDialog.tsx"),
      "utf8",
    );
    expect(restore).toContain("Checkbox");
    expect(restore).toContain("Alert");
    expect(restore).toContain("Badge");
    expect(restore).toContain("Separator");
    expect(restore).toContain("tabular-nums");

    const about = readFileSync(
      path.resolve("src/features/about/AboutView.tsx"),
      "utf8",
    );
    expect(about).toContain("PageHeader");
    expect(about).toContain("TableHeader");
    expect(about).toContain("Kbd");
    expect(about).toContain("Alert");
    expect(about).toContain("Avatar");
    expect(about).toContain("Separator");
  });
});
