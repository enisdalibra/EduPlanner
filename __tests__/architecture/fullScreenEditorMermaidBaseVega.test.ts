import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ENI_186_FILES = [
  "src/features/notes/MaterialEditView.tsx",
  "src/features/notes/MaterialReadView.tsx",
  "src/features/notes/PresentationView.tsx",
  "src/features/notes/QuizView.tsx",
  "src/components/editor/DocumentEditor.tsx",
  "src/components/editor/FormattingToolbar.tsx",
  "src/components/editor/VisualEditorPane.tsx",
  "src/components/editor/ImageEmbedDialog.tsx",
  "src/components/editor/LinkPopover.tsx",
  "src/components/editor/EduImageExtension.tsx",
  "src/components/ui/ContentZoomControls.tsx",
  "src/components/ui/MarkdownRenderer.tsx",
  "src/components/ui/MarkdownImage.tsx",
  "src/components/ui/MermaidDiagram.tsx",
  "src/components/ui/MermaidLightbox.tsx",
  "src/lib/mermaidRenderer.ts",
];

describe("ENI-186 Full-Screen Views, Hybrid Document Editor, & Mermaid Surfaces base-vega architecture", () => {
  it("excludes legacy Material Symbols Icon, .panel, .btn-*, .table-wrapper, rounded-3xl, shadow-primary-glow, #6246ea, *-gray-*, *-slate-*, legacy danger token, and window confirm()", () => {
    for (const relPath of ENI_186_FILES) {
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

  it("preserves ADR-0002 scoped Content Zoom on Content Viewport and ADR-0004 lazy VisualEditorPane", () => {
    const readView = readFileSync(
      path.resolve("src/features/notes/MaterialReadView.tsx"),
      "utf8",
    );
    expect(readView).toContain("content-zoom-viewport");
    expect(readView).toContain("ContentZoomControls");
    expect(readView).toContain("NoteDeleteDialog");

    const presView = readFileSync(
      path.resolve("src/features/notes/PresentationView.tsx"),
      "utf8",
    );
    expect(presView).toContain("content-zoom-viewport");
    expect(presView).toContain("ContentZoomControls");
    expect(presView).not.toContain("Inter, sans-serif");

    const quizView = readFileSync(
      path.resolve("src/features/notes/QuizView.tsx"),
      "utf8",
    );
    expect(quizView).toContain("content-zoom-viewport");
    expect(quizView).toContain("ContentZoomControls");
    expect(quizView).toContain("Card");

    const docEditor = readFileSync(
      path.resolve("src/components/editor/DocumentEditor.tsx"),
      "utf8",
    );
    expect(docEditor).toContain("React.lazy(() => import('./VisualEditorPane'))");
  });

  it("uses semantic CSS tokens in .edu-visual-editor .tiptap without hardcoded rgb(98 70 234) or gray rgb()", () => {
    const indexCss = readFileSync(path.resolve("src/index.css"), "utf8");
    const tiptapSection = indexCss.slice(indexCss.indexOf("/* Hybrid Document Editor"));
    expect(tiptapSection).toContain("var(--muted-foreground)");
    expect(tiptapSection).toContain("var(--border)");
    expect(tiptapSection).toContain("var(--muted)");
    expect(tiptapSection).toContain("var(--primary)");
    expect(tiptapSection).not.toMatch(/rgb\(\s*98\s+70\s+234/i);
    expect(tiptapSection).not.toMatch(/rgb\(\s*(?:156|209|243)\b/);
  });
});
