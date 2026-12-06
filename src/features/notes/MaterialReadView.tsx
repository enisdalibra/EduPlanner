import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, Loader2, Pencil, Presentation, Trash2 } from "lucide-react";
import { db } from "@/db/database";
import { deleteNote } from "./api";
import { NoteDeleteDialog } from "./components/NotesHubShared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ContentZoomControls } from "@/components/ui/ContentZoomControls";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import { Separator } from "@/components/ui/separator";
import { useContentZoom } from "@/hooks/useContentZoom";
import { useIsDark } from "@/hooks/useTheme";
import { useTranslation } from "@/hooks/useTranslation";
import { format } from "date-fns";
import { id as localeId, enUS as localeEn } from "date-fns/locale";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

// ─── Component ────────────────────────────────────────────────────────────────

export function MaterialReadView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isDark = useIsDark();
  const { t, language } = useTranslation();
  const currentLocale = language === "id" ? localeId : localeEn;

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const note = useLiveQuery(
    () => (id ? db.notes.get(id) : Promise.resolve(undefined)),
    [id]
  );
  const classes = useLiveQuery(() => db.classes.toArray());
  const subjects = useLiveQuery(() => db.subjects.toArray());
  const contentZoom = useContentZoom("reader", { enabled: Boolean(note) });

  // Redirect if note not found after load
  useEffect(() => {
    if (note === null) navigate("/materials", { replace: true });
  }, [note, navigate]);

  // Keyboard: Esc → back (unless a dialog/lightbox is open)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (
          e.defaultPrevented ||
          deleteDialogOpen ||
          document.querySelector('[data-slot="alert-dialog-content"], dialog.mermaid-lightbox[open]')
        ) {
          return;
        }
        navigate("/materials");
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [deleteDialogOpen, navigate]);

  const assignedClasses = (note?.classIds ?? (note?.classId ? [note.classId] : []))
    .map((classId) => classes?.find((c) => c.id === classId))
    .filter(Boolean);
  const subj = note?.subjectId ? subjects?.find((s) => s.id === note.subjectId) : null;

  const handleConfirmDelete = async () => {
    if (!note || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteNote(note.id);
      toast.success(t("notesPage.successDelete"));
      navigate("/materials");
    } catch {
      toast.error(t("notesPage.errorSave"));
    } finally {
      setIsDeleting(false);
      setDeleteDialogOpen(false);
    }
  };

  // ── Loading ─────────────────────────────────────────────────────────────────
  if (note === undefined) {
    return (
      <div className={cn("flex min-h-screen items-center justify-center bg-background", isDark && "dark")}>
        <Loader2 className="size-8 text-primary motion-safe:animate-spin" aria-hidden="true" />
      </div>
    );
  }

  if (!note) return null;

  return (
    <div className={cn("flex min-h-screen flex-col bg-background text-foreground", isDark && "dark")}>

      {/* ── Top HUD (UI Chrome) ── */}
      <header className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b border-border bg-background/85 px-4 py-2.5 backdrop-blur-md">
        {/* Back */}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => navigate("/materials")}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{t("materialsPage.title")}</span>
        </Button>

        {/* Center: title */}
        <span className="hidden max-w-xs truncate text-center text-sm font-medium text-muted-foreground md:block">
          {note.title}
        </span>

        {/* Right: Content Zoom + Edit + Presentasikan (single source of truth) */}
        <div className="flex items-center gap-2">
          <ContentZoomControls
            controller={contentZoom}
            variant="surface"
            isDark={isDark}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => navigate(`/materials/${note.id}/edit`)}
            aria-label={t("notesPage.btnEdit")}
          >
            <Pencil className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t("notesPage.btnEdit")}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => navigate(`/materials/${note.id}/present`)}
            aria-label={t("materialsPage.presentBtn")}
          >
            <Presentation className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t("materialsPage.presentBtn")}</span>
          </Button>
        </div>
      </header>

      {/* ── Main content ── */}
      <main className="flex-1 overflow-y-auto">
        <article
          data-testid="material-content-viewport"
          data-content-zoom={contentZoom.zoom}
          style={contentZoom.viewportStyle}
          className="content-zoom-viewport mx-auto max-w-3xl px-6 py-12 sm:px-10"
        >

          {/* Meta badges */}
          <div className="mb-6 flex flex-wrap items-center gap-2">
            <Badge variant="secondary">
              {format(note.createdAt, "d MMMM yyyy", { locale: currentLocale })}
            </Badge>
            {assignedClasses.map((cls) => cls && (
              <Badge key={cls.id} variant="outline" className="border-primary/30 text-primary">
                {cls.name}
              </Badge>
            ))}
            {assignedClasses.length === 0 && (
              <Badge variant="outline">
                {t("materialsPage.generalAccess")}
              </Badge>
            )}
            {subj && (
              <Badge variant="success">
                {subj.name}
              </Badge>
            )}
          </div>

          {/* Title */}
          <h1 className="mb-8 font-heading text-3xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl">
            {note.title}
          </h1>

          {/* Divider */}
          <Separator className="mb-10" />

          {/* Markdown content */}
          <div className={cn(
            "prose md:prose-lg dark:prose-invert max-w-none markdown-body",
            isDark && "prose-invert"
          )}>
            <MarkdownRenderer isDark={isDark}>
              {note.content || ""}
            </MarkdownRenderer>
          </div>

          {/* Bottom padding */}
          <div className="h-24" />
        </article>
      </main>

      {/* ── Footer — only destructive + back; primary actions live in header ── */}
      <footer className="sticky bottom-0 z-40 flex items-center justify-between border-t border-border bg-background/90 px-4 py-2.5 backdrop-blur-md">
        {/* Delete */}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setDeleteDialogOpen(true)}
          aria-label={t("notesPage.btnDelete")}
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">{t("notesPage.btnDelete")}</span>
        </Button>

        {/* Close */}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => navigate("/materials")}
        >
          {t("notesPage.btnClose")}
        </Button>
      </footer>

      <NoteDeleteDialog
        open={deleteDialogOpen}
        isDeleting={isDeleting}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
