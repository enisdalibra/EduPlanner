import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const ENI_180_PRIMITIVES = [
  "src/components/ui/alert.tsx",
  "src/components/ui/alert-dialog.tsx",
  "src/components/ui/avatar.tsx",
  "src/components/ui/badge.tsx",
  "src/components/ui/breadcrumb.tsx",
  "src/components/ui/button.tsx",
  "src/components/ui/calendar.tsx",
  "src/components/ui/card.tsx",
  "src/components/ui/chart.tsx",
  "src/components/ui/checkbox.tsx",
  "src/components/ui/date-picker.tsx",
  "src/components/ui/dialog.tsx",
  "src/components/ui/dropdown-menu.tsx",
  "src/components/ui/ErrorBoundary.tsx",
  "src/components/ui/input.tsx",
  "src/components/ui/kbd.tsx",
  "src/components/ui/label.tsx",
  "src/components/ui/popover.tsx",
  "src/components/ui/RouteLoader.tsx",
  "src/components/ui/scroll-area.tsx",
  "src/components/ui/select.tsx",
  "src/components/ui/separator.tsx",
  "src/components/ui/sheet.tsx",
  "src/components/ui/sidebar.tsx",
  "src/components/ui/simple-tooltip.tsx",
  "src/components/ui/skeleton.tsx",
  "src/components/ui/sonner.tsx",
  "src/components/ui/switch.tsx",
  "src/components/ui/table.tsx",
  "src/components/ui/tabs.tsx",
  "src/components/ui/textarea.tsx",
  "src/components/ui/time-picker.tsx",
  "src/components/ui/tooltip.tsx",
  "src/components/shared/PageHeader.tsx",
]

describe("ENI-180 base-vega UI primitives architecture", () => {
  it("excludes legacy purple hex, rounded-3xl, glow shadows, bouncy press scale, and Material Symbols Icon imports", () => {
    for (const relPath of ENI_180_PRIMITIVES) {
      const content = readFileSync(path.resolve(relPath), "utf8")
      expect(content, `${relPath} must not contain #6246ea`).not.toMatch(/#6246ea/i)
      expect(content, `${relPath} must not contain rounded-3xl`).not.toContain("rounded-3xl")
      expect(content, `${relPath} must not contain shadow-*-glow`).not.toMatch(/shadow-[a-z-]+-glow/)
      expect(content, `${relPath} must not contain active:scale-95`).not.toContain("active:scale-95")
      expect(content, `${relPath} must not import legacy Icon`).not.toMatch(/from\s+["']@\/components\/ui\/icon["']/)
    }
  })

  it("does not use pill rounded-full as the default Button shape", () => {
    const buttonContent = readFileSync(
      path.resolve("src/components/ui/button.tsx"),
      "utf8"
    )
    expect(buttonContent).not.toContain("rounded-full")
  })
})
