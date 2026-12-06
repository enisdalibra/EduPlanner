import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function collectSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (/\.(?:ts|tsx)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

describe("ENI-187 Retire Material Symbols, Purge Legacy CSS Debt, & Rewrite design.md", () => {
  it("removes legacy Material Symbols runtime component, subset font, and subsetting script", () => {
    expect(existsSync(path.resolve("src/components/ui/icon.tsx"))).toBe(false);
    expect(
      existsSync(path.resolve("src/assets/material-symbols-rounded-subset.woff2")),
    ).toBe(false);
    expect(existsSync(path.resolve("scripts/subset-material-icons.mjs"))).toBe(false);
  });

  it("removes material-symbols, subset-font, and icons:subset from package.json", () => {
    const pkg = JSON.parse(readFileSync(path.resolve("package.json"), "utf8")) as {
      scripts?: Record<string, string>;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };

    expect(pkg.scripts?.["icons:subset"]).toBeUndefined();
    expect(pkg.scripts?.build).not.toContain("icons:subset");
    expect(pkg.dependencies?.["material-symbols"]).toBeUndefined();
    expect(pkg.devDependencies?.["material-symbols"]).toBeUndefined();
    expect(pkg.dependencies?.["subset-font"]).toBeUndefined();
    expect(pkg.devDependencies?.["subset-font"]).toBeUndefined();
  });

  it("purges Material Symbols rules, temporary compatibility aliases, and legacy classes from src/index.css", () => {
    const css = readFileSync(path.resolve("src/index.css"), "utf8");

    expect(css).not.toMatch(/Material Symbols/i);
    expect(css).not.toContain("material-symbols-rounded");
    expect(css).not.toContain("--color-text:");
    expect(css).not.toContain("--color-primary-hover:");
    expect(css).not.toContain("--color-danger:");
    expect(css).not.toContain("--color-danger-hover:");
    expect(css).not.toContain("--color-success-hover:");

    for (const legacySelector of [
      ".page-title",
      ".page-description",
      ".panel",
      ".panel-lg",
      ".table-wrapper",
      ".btn-primary",
      ".btn-danger",
      ".btn-success",
      ".btn-ghost",
      ".nav-item-active",
      ".modal-overlay",
      ".modal-content",
      ".toast",
      ".icon-filled",
      ".icon-outline",
      ".icon-sm",
      ".icon-lg",
    ]) {
      expect(css, `src/index.css must not define ${legacySelector}`).not.toContain(
        legacySelector,
      );
    }

    expect(css).not.toMatch(/\b[a-z-]+-gray-\d+\b/);
    expect(css).not.toContain("rounded-3xl");
    expect(css).not.toMatch(/#6246ea/i);
    expect(css).toContain(".view-enter");
    expect(css).toContain("prefers-reduced-motion");
  });

  it("excludes Material Symbols, hardcoded gray/slate, #6246ea, rounded-3xl, and legacy CSS classes across all src/ TypeScript files", () => {
    const srcRoot = path.resolve("src");
    const files = collectSourceFiles(srcRoot);
    expect(files.length).toBeGreaterThan(0);

    for (const absPath of files) {
      const relPath = path.relative(process.cwd(), absPath);
      const content = readFileSync(absPath, "utf8");

      expect(content, `${relPath} must not import legacy Icon`).not.toMatch(
        /from\s+["']@\/components\/ui\/icon["']/,
      );
      expect(content, `${relPath} must not render <Icon />`).not.toMatch(/<Icon\b/);
      expect(content, `${relPath} must not reference material-symbols`).not.toContain(
        "material-symbols",
      );
      expect(content, `${relPath} must not contain *-gray-*`).not.toMatch(
        /\b[a-z-]+-gray-\d+\b/,
      );
      expect(content, `${relPath} must not contain *-slate-*`).not.toMatch(
        /\b[a-z-]+-slate-\d+\b/,
      );
      expect(content, `${relPath} must not contain #6246ea`).not.toMatch(/#6246ea/i);
      expect(content, `${relPath} must not contain rounded-3xl`).not.toContain(
        "rounded-3xl",
      );
      expect(content, `${relPath} must not contain legacy .panel class`).not.toMatch(
        /className\s*=\s*(?:["'`][^"'`]*\bpanel(?:-lg)?\b|\{[^}]*["'`][^"'`]*\bpanel(?:-lg)?\b)/,
      );
      expect(content, `${relPath} must not contain legacy .btn-*`).not.toMatch(
        /\bbtn-(?:primary|danger|success|ghost)\b/,
      );
      expect(content, `${relPath} must not contain .table-wrapper`).not.toContain(
        "table-wrapper",
      );
      expect(content, `${relPath} must not contain .nav-item-active`).not.toContain(
        "nav-item-active",
      );
      expect(content, `${relPath} must not contain shadow-primary/*`).not.toMatch(
        /shadow-primary(?:\/\d+|-glow)/,
      );
    }
  });

  it("rewrites design.md around Shadcn base-vega (b1Z5baiEa), Geist, Lucide, and oklch tokens", () => {
    const designMd = readFileSync(path.resolve("design.md"), "utf8");

    expect(designMd).toContain("base-vega");
    expect(designMd).toContain("b1Z5baiEa");
    expect(designMd).toContain("@fontsource-variable/geist");
    expect(designMd).toContain("lucide-react");
    expect(designMd).toContain("oklch(0.488 0.243 264.376)");
    expect(designMd).toContain("#1447E6");
    expect(designMd).toContain("PageHeader");
    expect(designMd).toContain("ChartContainer");
    expect(designMd).toContain("Content Viewport");
    expect(designMd).toContain("UI Chrome");
    expect(designMd).not.toContain("@fontsource/inter");
    expect(designMd).not.toContain("npm run icons:subset");
    expect(designMd).not.toContain("material-symbols-rounded-subset.woff2");
  });
});
