import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const repositoryRoot = process.cwd();

describe("Design System Foundation (ADR-0005 / base-vega)", () => {
  it("configures components.json for preset b1Z5baiEa (base-vega)", () => {
    const config = JSON.parse(
      readFileSync(resolve(repositoryRoot, "components.json"), "utf8"),
    ) as {
      style: string;
      iconLibrary: string;
      menuAccent: string;
      tailwind: { baseColor: string; css: string; cssVariables: boolean };
    };

    expect(config.style).toBe("base-vega");
    expect(config.tailwind.baseColor).toBe("neutral");
    expect(config.tailwind.css).toBe("src/index.css");
    expect(config.tailwind.cssVariables).toBe(true);
    expect(config.iconLibrary).toBe("lucide");
    expect(config.menuAccent).toBe("bold");
  });

  it("defines oklch tokens, domain semantics, sidebar/chart tokens, and removes legacy purple glow in src/index.css", () => {
    const css = readFileSync(
      resolve(repositoryRoot, "src/index.css"),
      "utf8",
    );

    expect(css).toContain("--primary: oklch(0.488 0.243 264.376);");
    expect(css).toContain("--accent: oklch(0.488 0.243 264.376);");
    expect(css).toContain("--radius: 0.875rem;");
    expect(css).toContain("--sidebar:");
    expect(css).toContain("--sidebar-primary:");
    expect(css).toContain("--sidebar-accent:");
    expect(css).toContain("--chart-1:");
    expect(css).toContain("--chart-5:");
    expect(css).toContain("--success:");
    expect(css).toContain("--success-foreground:");
    expect(css).toContain("--warning:");
    expect(css).toContain("--warning-foreground:");
    expect(css).toContain("'Geist Variable'");
    expect(css).toContain("'Geist Mono Variable'");

    expect(css.toLowerCase()).not.toContain("#6246ea");
    expect(css).not.toContain("--shadow-primary-glow");
    expect(css).not.toContain("--shadow-danger-glow");
    expect(css).not.toContain("--shadow-success-glow");
  });

  it("loads local Geist variable fonts and lucide-react without Inter or external font CDNs", () => {
    const mainTsx = readFileSync(
      resolve(repositoryRoot, "src/main.tsx"),
      "utf8",
    );
    const indexHtml = readFileSync(
      resolve(repositoryRoot, "index.html"),
      "utf8",
    );
    const css = readFileSync(
      resolve(repositoryRoot, "src/index.css"),
      "utf8",
    );
    const pkg = JSON.parse(
      readFileSync(resolve(repositoryRoot, "package.json"), "utf8"),
    ) as { dependencies: Record<string, string> };

    expect(mainTsx).toContain("@fontsource-variable/geist");
    expect(mainTsx).toContain("@fontsource-variable/geist-mono");
    expect(mainTsx).not.toContain("@fontsource/inter");

    expect(indexHtml).not.toContain("fonts.googleapis.com");
    expect(indexHtml).not.toContain("fonts.gstatic.com");
    expect(css).not.toContain("fonts.googleapis.com");
    expect(css).not.toContain("fonts.gstatic.com");

    expect(pkg.dependencies["@fontsource-variable/geist"]).toBeDefined();
    expect(pkg.dependencies["@fontsource-variable/geist-mono"]).toBeDefined();
    expect(pkg.dependencies["lucide-react"]).toBeDefined();
    expect(pkg.dependencies["@fontsource/inter"]).toBeUndefined();
  });
});
