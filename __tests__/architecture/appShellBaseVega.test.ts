import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ENI_181_SHELL_FILES = [
  "src/components/layout/AppLayout.tsx",
  "src/components/layout/Sidebar.tsx",
  "src/components/layout/Topbar.tsx",
  "src/components/layout/navigation.ts",
  "src/components/shared/SyncIndicator.tsx",
  "src/components/shared/TimeTrackerWidget.tsx",
  "src/components/shared/TimeTrackerPopoverBody.tsx",
  "src/components/pwa/PwaUpdateBanner.tsx",
];

describe("ENI-181 App Shell & Global Widgets base-vega architecture", () => {
  it("excludes hardcoded gray classes, .nav-item-active, #6246ea, and legacy Material Symbols Icon", () => {
    for (const relPath of ENI_181_SHELL_FILES) {
      const content = readFileSync(path.resolve(relPath), "utf8");
      expect(content, `${relPath} must not contain *-gray-*`).not.toMatch(/\b[a-z-]+-gray-\d+\b/);
      expect(content, `${relPath} must not contain .nav-item-active`).not.toContain("nav-item-active");
      expect(content, `${relPath} must not contain #6246ea`).not.toMatch(/#6246ea/i);
      expect(content, `${relPath} must not import legacy Icon`).not.toMatch(
        /from\s+["']@\/components\/ui\/icon["']/
      );
      expect(content, `${relPath} must not render <Icon />`).not.toMatch(/<Icon\b/);
    }
  });

  it("keeps Sidebar offline indicator calm without animate-pulse", () => {
    const sidebarContent = readFileSync(
      path.resolve("src/components/layout/Sidebar.tsx"),
      "utf8"
    );
    expect(sidebarContent).not.toContain("animate-pulse");
  });
});
