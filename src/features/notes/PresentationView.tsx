import { useState, useCallback, useEffect } from "react";
import { useParams, useNavigate } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Loader2,
  Presentation,
  X,
  XCircle,
} from "lucide-react";
import { db } from "@/db/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ContentZoomControls } from "@/components/ui/ContentZoomControls";
import { Kbd } from "@/components/ui/kbd";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import { useContentZoom } from "@/hooks/useContentZoom";
import { useTranslation } from "@/hooks/useTranslation";
import { useIsDark } from "@/hooks/useTheme";
import { cn } from "@/lib/utils";
import { parsePresentation, type PresentationSlide } from "@/lib/presentationParser";

type AnswerState = {
  selectedIndex: number;
  isCorrect: boolean;
};

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

// ─── Main PresentationView ──────────────────────────────────────────────────────

export function PresentationView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const isDark = useIsDark();

  const note = useLiveQuery(() => (id ? db.notes.get(id) : undefined), [id]);
  const [slides, setSlides] = useState<PresentationSlide[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isThumbsOpen, setIsThumbsOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<number, AnswerState>>({});
  const contentZoom = useContentZoom("presentation", { enabled: slides.length > 0 });

  useEffect(() => {
    if (note?.content) {
      const parsed = parsePresentation(note.content, note.title);
      setSlides(parsed);
      setCurrentIndex(0);
      setAnswers({});
    }
  }, [note?.content, note?.title]);

  const goNext = useCallback(() => {
    setCurrentIndex((i) => {
      const currentSlide = slides[i];
      if (currentSlide?.kind === "quiz" && answers[currentSlide.questionIndex] === undefined) {
        return i;
      }
      return Math.min(i + 1, slides.length - 1);
    });
  }, [answers, slides]);

  const goPrev = useCallback(() => {
    setCurrentIndex((i) => Math.max(i - 1, 0));
  }, []);

  // Keyboard navigation
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === " ") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "Escape") {
        if (e.defaultPrevented || document.querySelector("dialog.mermaid-lightbox[open]")) {
          return;
        }
        navigate("/materials");
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [goNext, goPrev, navigate]);

  const proseClass = cn(
    "prose prose-lg md:prose-xl max-w-none",
    isDark ? "prose-invert" : "prose-neutral",
    "prose-headings:font-heading prose-headings:font-bold prose-headings:text-foreground",
    "prose-h3:mb-4 prose-h3:text-2xl prose-h3:text-primary",
    "prose-h4:text-xl prose-h4:text-foreground/85",
    "prose-p:text-lg prose-p:leading-relaxed prose-p:text-foreground/90 md:prose-p:text-xl",
    "prose-strong:font-bold prose-strong:text-foreground",
    "prose-em:text-muted-foreground",
    "prose-code:rounded prose-code:bg-primary/10 prose-code:px-1.5 prose-code:py-0.5 prose-code:text-base prose-code:text-primary",
    "prose-pre:rounded-xl prose-pre:border prose-pre:border-border prose-pre:bg-muted/60",
    "prose-blockquote:border-l-4 prose-blockquote:border-l-primary prose-blockquote:pl-6 prose-blockquote:italic prose-blockquote:text-muted-foreground",
    "prose-ul:text-foreground/90 prose-ol:text-foreground/90",
    "prose-li:my-2 prose-li:text-lg prose-li:leading-relaxed md:prose-li:text-xl",
    "prose-table:text-foreground/90",
    "prose-th:bg-muted prose-th:text-base prose-th:font-bold prose-th:text-foreground",
    "prose-td:border-border prose-td:text-base prose-td:text-foreground/85",
    "prose-hr:border-border",
    "prose-a:text-primary prose-a:no-underline hover:prose-a:underline",
  );

  // ── Loading ──
  if (!note) {
    return (
      <div className={cn("flex min-h-screen items-center justify-center bg-background", isDark && "dark")}>
        <Loader2 className="size-10 text-primary motion-safe:animate-spin" aria-hidden="true" />
      </div>
    );
  }

  // ── No slides ──
  if (slides.length === 0) {
    return (
      <div className={cn("flex min-h-screen flex-col items-center justify-center bg-background p-8 text-center text-foreground", isDark && "dark")}>
        <div className="mb-4 flex size-16 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <Presentation className="size-8" aria-hidden="true" />
        </div>
        <h2 className="mb-2 font-heading text-2xl font-bold text-foreground">
          {t("presentationView.noSlides")}
        </h2>
        <p className="mb-8 max-w-sm text-sm text-muted-foreground">
          {t("presentationView.noSlidesHint")}
        </p>
        <Button type="button" variant="outline" onClick={() => navigate("/materials")}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("presentationView.backBtn")}
        </Button>
      </div>
    );
  }

  const slide = slides[currentIndex];
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === slides.length - 1;
  const progressPercent = slides.length > 1 ? (currentIndex / (slides.length - 1)) * 100 : 100;
  const quizSlides = slides.filter((candidate) => candidate.kind === "quiz");
  const answeredCount = Object.keys(answers).length;
  const correctCount = Object.values(answers).filter((answer) => answer.isCorrect).length;
  const quizScore = quizSlides.reduce(
    (score, quizSlide) =>
      answers[quizSlide.questionIndex]?.isCorrect ? score + quizSlide.question.pointValue : score,
    0,
  );
  const currentAnswer = slide.kind === "quiz" ? answers[slide.questionIndex] : undefined;

  const handleSelectOption = (optionIndex: number) => {
    if (slide.kind !== "quiz" || currentAnswer !== undefined) return;
    setAnswers((previous) => ({
      ...previous,
      [slide.questionIndex]: {
        selectedIndex: optionIndex,
        isCorrect: slide.question.options[optionIndex].isCorrect,
      },
    }));
  };

  return (
    <div
      className={cn(
        "flex min-h-screen select-none flex-col overflow-hidden bg-background text-foreground transition-colors duration-300",
        isDark && "dark",
      )}
    >
      {/* ── Progress bar ── */}
      <div className="fixed top-0 right-0 left-0 z-50 h-1 bg-muted">
        <div
          className="h-full bg-primary transition-all duration-500 ease-out"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* ── Top HUD (UI Chrome) ── */}
      <header className="pointer-events-none fixed top-1 right-0 left-0 z-40 flex items-center justify-between px-6 py-3">
        {/* Exit button */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="pointer-events-auto bg-card/85 shadow-xs backdrop-blur-md"
          onClick={() => navigate("/materials")}
          title={t("presentationView.exitBtn")}
        >
          <X className="size-4" aria-hidden="true" />
          {t("presentationView.exitBtn")}
        </Button>

        {/* Center: title + slide counter */}
        <div className="pointer-events-auto flex flex-col items-center gap-0.5">
          <span className="max-w-xs truncate text-center text-sm font-semibold text-muted-foreground">
            {note.title}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setIsThumbsOpen((p) => !p)}
            className="text-xs text-muted-foreground tabular-nums"
          >
            {t("presentationView.slide")} {currentIndex + 1} / {slides.length}
          </Button>
        </div>

        {/* Right: content zoom controls + quiz progress or keyboard hint */}
        <div className="pointer-events-auto flex items-center gap-2.5">
          <ContentZoomControls
            controller={contentZoom}
            variant="hud"
            isDark={isDark}
          />
          {quizSlides.length > 0 ? (
            <Badge variant="outline" className="h-7 gap-1.5 border-primary/25 bg-primary/10 px-2.5 text-primary tabular-nums">
              <HelpCircle className="size-3.5" aria-hidden="true" />
              {answeredCount === quizSlides.length
                ? `${t("presentationView.quizScore")} ${quizScore}/100`
                : `${t("presentationView.quizProgress")} ${correctCount}/${answeredCount}`}
            </Badge>
          ) : (
            <div className="hidden items-center gap-1.5 text-xs text-muted-foreground lg:flex">
              <Kbd>←</Kbd>
              <Kbd>→</Kbd>
              <span>{t("presentationView.navigate")}</span>
              <span aria-hidden="true">·</span>
              <Kbd>Esc</Kbd>
              <span>{t("presentationView.exit")}</span>
            </div>
          )}
        </div>
      </header>

      {/* ── Slide thumbnails dropdown ── */}
      {isThumbsOpen && (
        <div className="fixed top-16 left-1/2 z-50 mx-4 w-full max-w-sm -translate-x-1/2 rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-xl">
          <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
            {slides.map((s, i) => (
              <Button
                key={i}
                type="button"
                variant={i === currentIndex ? "default" : "ghost"}
                size="sm"
                onClick={() => {
                  setCurrentIndex(i);
                  setIsThumbsOpen(false);
                }}
                className="w-full justify-start gap-2 text-left text-xs"
              >
                <span className="w-5 text-center font-mono text-[10px] opacity-70 tabular-nums">
                  {i + 1}
                </span>
                <span className="truncate">{s.heading || t("presentationView.coverSlide")}</span>
              </Button>
            ))}
          </div>
        </div>
      )}

      {/* ── Main Slide Content ── */}
      <main className="relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-8 py-24 md:px-16">
        <div
          key={currentIndex}
          data-testid="presentation-content-viewport"
          data-content-zoom={contentZoom.zoom}
          style={contentZoom.viewportStyle}
          className="content-zoom-viewport w-full max-w-5xl animate-[viewFadeIn_0.3s_ease-out]"
        >
          {/* Non-cover slide heading */}
          {!slide.isCover && slide.heading && (
            <div className="mb-8">
              <div className="mb-4 inline-flex items-center gap-3">
                <div className="h-0.5 w-8 rounded-full bg-primary" />
                <span className="text-sm font-bold tracking-widest text-primary uppercase tabular-nums">
                  {currentIndex + 1} / {slides.length}
                </span>
              </div>
              <h2 className="font-heading text-4xl font-black leading-tight tracking-tight text-foreground md:text-5xl">
                <MarkdownRenderer inline isDark={isDark}>{slide.heading}</MarkdownRenderer>
              </h2>
            </div>
          )}

          {/* Cover slide */}
          {slide.isCover && (
            <div className="mb-10 text-center">
              <div className="mx-auto mb-6 flex size-20 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 text-primary">
                <BookOpen className="size-10" aria-hidden="true" />
              </div>
              <h1 className="mb-2 font-heading text-5xl font-black leading-tight tracking-tight text-foreground md:text-6xl">
                <MarkdownRenderer inline isDark={isDark}>{slide.heading}</MarkdownRenderer>
              </h1>
            </div>
          )}

          {/* Slide body — Markdown rendered */}
          {slide.kind === "material" && slide.body && (
            <div className={proseClass}>
              <MarkdownRenderer isDark={isDark} presentationMode>
                {slide.body}
              </MarkdownRenderer>
            </div>
          )}

          {/* Interactive quiz embedded in the material sequence */}
          {slide.kind === "quiz" && (
            <div className="space-y-5 pb-20">
              {slide.question.questionMarkdown && (
                <div className={cn(proseClass, "mb-7 max-w-none")}>
                  <MarkdownRenderer isDark={isDark} presentationMode>
                    {slide.question.questionMarkdown}
                  </MarkdownRenderer>
                </div>
              )}

              <div className="grid gap-3">
                {slide.question.options.map((option, optionIndex) => {
                  const isSelected = currentAnswer?.selectedIndex === optionIndex;
                  const isRevealed = currentAnswer !== undefined;
                  return (
                    <button
                      key={optionIndex}
                      type="button"
                      disabled={isRevealed}
                      aria-pressed={isSelected}
                      onClick={() => handleSelectOption(optionIndex)}
                      className={cn(
                        "flex w-full items-center gap-4 rounded-xl border-2 px-5 py-4 text-left transition-all",
                        !isRevealed &&
                          "border-border bg-card hover:border-primary hover:bg-primary/5",
                        isRevealed && option.isCorrect && "border-success bg-success/10",
                        isRevealed && isSelected && !option.isCorrect && "border-destructive bg-destructive/10",
                        isRevealed && !option.isCorrect && !isSelected && "border-border/60 opacity-50",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-10 flex-none items-center justify-center rounded-lg font-bold",
                          isRevealed && option.isCorrect
                            ? "bg-success text-success-foreground"
                            : isRevealed && isSelected
                              ? "bg-destructive text-destructive-foreground"
                              : "bg-muted text-foreground",
                        )}
                      >
                        {OPTION_LETTERS[optionIndex] || optionIndex + 1}
                      </span>
                      <span className="text-lg font-medium text-foreground">
                        <MarkdownRenderer inline isDark={isDark}>
                          {option.text}
                        </MarkdownRenderer>
                      </span>
                      {isRevealed && option.isCorrect && (
                        <CheckCircle2 className="ml-auto size-7 shrink-0 text-success" aria-hidden="true" />
                      )}
                      {isRevealed && isSelected && !option.isCorrect && (
                        <XCircle className="ml-auto size-7 shrink-0 text-destructive" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>

              {currentAnswer && (
                <div
                  className={cn(
                    "flex items-center gap-3 rounded-xl border-2 px-5 py-4 text-lg font-bold",
                    currentAnswer.isCorrect
                      ? "border-success/30 bg-success/10 text-success"
                      : "border-destructive/30 bg-destructive/10 text-destructive",
                  )}
                >
                  {currentAnswer.isCorrect ? (
                    <CheckCircle2 className="size-7 shrink-0" aria-hidden="true" />
                  ) : (
                    <XCircle className="size-7 shrink-0" aria-hidden="true" />
                  )}
                  <span className="flex flex-wrap items-center gap-1.5">
                    {currentAnswer.isCorrect ? (
                      t("quizView.answeredCorrectly").replace(
                        "{{pts}}",
                        String(slide.question.pointValue),
                      )
                    ) : (
                      <>
                        <span>{t("quizView.answeredWrong")}</span>
                        <MarkdownRenderer inline isDark={isDark}>
                          {slide.question.options.find((option) => option.isCorrect)?.text || ""}
                        </MarkdownRenderer>
                      </>
                    )}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Cover: start prompt */}
          {slide.isCover && !slide.body && (
            <p className="mt-8 text-center text-lg text-muted-foreground">
              {t("presentationView.clickToStart")}
            </p>
          )}
        </div>
      </main>

      {/* Viewport-fixed edge gutters — outside slide content so zoom/scale cannot enlarge them. */}
      {slide.kind === "material" && (
        <div className="pointer-events-none fixed inset-0 z-30">
          {!isFirst && (
            <button
              type="button"
              aria-label={t("presentationView.prev")}
              onClick={goPrev}
              className={cn(
                "group pointer-events-auto absolute top-12 bottom-0 left-0 cursor-w-resize",
                "w-[clamp(3rem,4.5vw,4.5rem)]",
                "border-0 bg-transparent outline-none focus:outline-none",
              )}
            >
              <div className="absolute top-1/2 left-2 -translate-y-1/2 text-muted-foreground opacity-0 transition-opacity duration-300 group-hover:opacity-50">
                <ChevronLeft className="size-8" aria-hidden="true" />
              </div>
            </button>
          )}
          <button
            type="button"
            aria-label={isLast ? t("presentationView.finish") : t("presentationView.next")}
            onClick={isLast ? () => navigate("/materials") : goNext}
            className={cn(
              "group pointer-events-auto absolute top-12 right-0 bottom-0 cursor-e-resize",
              "w-[clamp(3rem,4.5vw,4.5rem)]",
              "border-0 bg-transparent outline-none focus:outline-none",
            )}
          >
            <div className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground opacity-0 transition-opacity duration-300 group-hover:opacity-50">
              {isLast ? (
                <CheckCheck className="size-8" aria-hidden="true" />
              ) : (
                <ChevronRight className="size-8" aria-hidden="true" />
              )}
            </div>
          </button>
        </div>
      )}

      {slide.kind === "quiz" && (
        <footer className="fixed right-0 bottom-0 left-0 z-40 flex items-center justify-between border-t border-border bg-background/90 px-6 py-4 backdrop-blur-md">
          <Button
            type="button"
            variant="outline"
            onClick={goPrev}
            disabled={isFirst}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t("presentationView.prev")}
          </Button>
          {!currentAnswer && (
            <span className="text-sm text-muted-foreground">
              {t("presentationView.answerToContinue")}
            </span>
          )}
          <Button
            type="button"
            disabled={!currentAnswer}
            onClick={isLast ? () => navigate("/materials") : goNext}
          >
            {isLast ? t("presentationView.finish") : t("presentationView.next")}
            {isLast ? (
              <CheckCheck className="size-4" aria-hidden="true" />
            ) : (
              <ArrowRight className="size-4" aria-hidden="true" />
            )}
          </Button>
        </footer>
      )}
    </div>
  );
}
