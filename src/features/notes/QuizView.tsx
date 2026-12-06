import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  FileSearch,
  HelpCircle,
  Loader2,
  Trophy,
  X,
  XCircle,
} from "lucide-react";
import { db } from "@/db/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ContentZoomControls } from "@/components/ui/ContentZoomControls";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import { useContentZoom } from "@/hooks/useContentZoom";
import { parseQuiz, type QuizQuestion } from "@/lib/quizParser";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";

// ─── Types ─────────────────────────────────────────────────────────────────────

type AnswerState = {
  selectedIndex: number; // which option was chosen (-1 = not answered)
  isCorrect: boolean;
};

function calculateQuizScore(
  questions: QuizQuestion[],
  answers: Record<number, AnswerState>,
): number {
  return Math.round(
    Object.entries(answers).reduce(
      (sum, [idx, ans]) => (ans.isCorrect ? sum + questions[Number(idx)].pointValue : sum),
      0,
    ),
  );
}

// ─── Option Button ──────────────────────────────────────────────────────────────

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

interface OptionButtonProps {
  letter: string;
  text: string;
  isCorrect: boolean;
  isSelected: boolean;
  isRevealed: boolean;
  onClick: () => void;
}

function OptionButton({
  letter,
  text,
  isCorrect,
  isSelected,
  isRevealed,
  onClick,
}: OptionButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        "flex w-full cursor-pointer items-center gap-4 rounded-xl border-2 px-5 py-3.5 text-left transition-all duration-200 active:scale-[0.99] sm:px-6 sm:py-4",
        !isRevealed &&
          "border-border bg-card hover:border-primary hover:bg-primary/5 hover:shadow-xs",
        isRevealed && isCorrect && "border-success bg-success/10",
        isRevealed && isSelected && !isCorrect && "border-destructive bg-destructive/10",
        isRevealed && !isCorrect && !isSelected && "border-border/60 bg-muted/40 opacity-50",
      )}
      onClick={onClick}
      disabled={isRevealed}
      aria-pressed={isSelected}
    >
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg text-base font-bold transition-colors sm:size-10 sm:text-lg",
          !isRevealed && "bg-muted text-foreground",
          isRevealed && isCorrect && "bg-success text-success-foreground",
          isRevealed && isSelected && !isCorrect && "bg-destructive text-destructive-foreground",
          isRevealed && !isCorrect && !isSelected && "bg-muted text-muted-foreground",
        )}
      >
        {letter}
      </span>
      <span className="text-base font-medium leading-snug text-foreground sm:text-lg">
        <MarkdownRenderer inline>{text}</MarkdownRenderer>
      </span>
      {isRevealed && isCorrect && (
        <CheckCircle2
          className="ml-auto size-6 shrink-0 text-success sm:size-7"
          aria-hidden="true"
        />
      )}
      {isRevealed && isSelected && !isCorrect && (
        <XCircle
          className="ml-auto size-6 shrink-0 text-destructive sm:size-7"
          aria-hidden="true"
        />
      )}
    </button>
  );
}

// ─── Results Screen ──────────────────────────────────────────────────────────────

interface ResultsScreenProps {
  questions: QuizQuestion[];
  answers: Record<number, AnswerState>;
  onReview: () => void;
  onBack: () => void;
  t: (key: string) => string;
}

function ResultsScreen({ questions, answers, onReview, onBack, t }: ResultsScreenProps) {
  const totalAnswered = Object.keys(answers).length;
  const correctCount = Object.values(answers).filter((a) => a.isCorrect).length;
  const wrongCount = totalAnswered - correctCount;
  const totalScore = calculateQuizScore(questions, answers);

  const grade =
    totalScore >= 90
      ? { label: "Luar Biasa!", color: "text-success" }
      : totalScore >= 75
        ? { label: "Bagus!", color: "text-primary" }
        : totalScore >= 60
          ? { label: "Cukup Baik", color: "text-warning" }
          : { label: "Perlu Latihan", color: "text-destructive" };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-8 text-foreground">
      {/* Score circle */}
      <div className="relative mb-8 size-52">
        <svg className="size-full -rotate-90" viewBox="0 0 100 100">
          <circle
            cx="50"
            cy="50"
            r="42"
            fill="none"
            stroke="currentColor"
            strokeWidth="8"
            className="text-muted"
          />
          <circle
            cx="50"
            cy="50"
            r="42"
            fill="none"
            strokeWidth="8"
            strokeDasharray={`${(2 * Math.PI * 42 * totalScore) / 100} ${2 * Math.PI * 42 * (1 - totalScore / 100)}`}
            strokeLinecap="round"
            className={
              totalScore >= 75
                ? "text-success"
                : totalScore >= 60
                  ? "text-primary"
                  : "text-destructive"
            }
            stroke="currentColor"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-heading text-5xl font-black text-foreground tabular-nums">
            {totalScore}
          </span>
          <span className="text-lg font-medium text-muted-foreground tabular-nums">/ 100</span>
        </div>
      </div>

      {/* Title */}
      <h1 className="mb-2 font-heading text-4xl font-black tracking-tight text-foreground">
        {t("quizView.finishTitle")}
      </h1>
      <p className={cn("mb-10 text-2xl font-bold", grade.color)}>{grade.label}</p>

      {/* Stats */}
      <div className="mb-12 grid w-full max-w-xl grid-cols-3 gap-4 sm:gap-6">
        <Card className="text-center">
          <CardContent className="py-6">
            <div className="mb-1 font-heading text-4xl font-black text-success tabular-nums">
              {correctCount}
            </div>
            <div className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
              {t("quizView.totalCorrect")}
            </div>
          </CardContent>
        </Card>
        <Card className="text-center">
          <CardContent className="py-6">
            <div className="mb-1 font-heading text-4xl font-black text-destructive tabular-nums">
              {wrongCount}
            </div>
            <div className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
              {t("quizView.totalWrong")}
            </div>
          </CardContent>
        </Card>
        <Card className="text-center">
          <CardContent className="py-6">
            <div className="mb-1 font-heading text-4xl font-black text-primary tabular-nums">
              {questions.length}
            </div>
            <div className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
              {t("quizView.totalQuestions")}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap justify-center gap-3">
        <Button type="button" variant="outline" size="lg" onClick={onReview}>
          <FileSearch className="size-5" aria-hidden="true" />
          {t("quizView.reviewBtn")}
        </Button>
        <Button type="button" size="lg" onClick={onBack}>
          <ArrowLeft className="size-5" aria-hidden="true" />
          {t("quizView.backBtn")}
        </Button>
      </div>
    </div>
  );
}

// ─── Main QuizView Component ────────────────────────────────────────────────────

export function QuizView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const note = useLiveQuery(() => (id ? db.notes.get(id) : undefined), [id]);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, AnswerState>>({});
  const [showResults, setShowResults] = useState(false);
  const [isReviewMode, setIsReviewMode] = useState(false);

  // Parse quiz from note content
  useEffect(() => {
    if (note?.content) {
      setQuestions(parseQuiz(note.content));
    }
  }, [note?.content]);

  const goNext = useCallback(() => {
    setCurrentIndex((i) => (i < questions.length - 1 ? i + 1 : i));
  }, [questions.length]);

  const goPrev = useCallback(() => {
    setCurrentIndex((i) => (i > 0 ? i - 1 : i));
  }, []);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (showResults) return;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") goNext();
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") goPrev();
      if (e.key === "Escape") {
        if (e.defaultPrevented || document.querySelector("dialog.mermaid-lightbox[open]")) {
          return;
        }
        navigate("/evaluations");
      }
    },
    [goNext, goPrev, navigate, showResults],
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const handleSelectOption = (optionIndex: number) => {
    if (answers[currentIndex] !== undefined) return; // already answered

    const isCorrect = questions[currentIndex].options[optionIndex].isCorrect;
    setAnswers((prev) => ({
      ...prev,
      [currentIndex]: { selectedIndex: optionIndex, isCorrect },
    }));
  };

  const handleFinish = () => {
    setShowResults(true);
    setIsReviewMode(false);
  };

  const handleReview = () => {
    setShowResults(false);
    setIsReviewMode(true);
    setCurrentIndex(0);
  };

  const [isHeaderHovered, setIsHeaderHovered] = useState(false);
  const [isFooterHovered, setIsFooterHovered] = useState(false);
  const [isNearTop, setIsNearTop] = useState(false);
  const [isNearBottom, setIsNearBottom] = useState(false);
  const [isFocusedTop, setIsFocusedTop] = useState(false);
  const [isFocusedBottom, setIsFocusedBottom] = useState(false);

  // Auto-hide mouse proximity detection
  useEffect(() => {
    if (showResults) return;
    const handleMouseMove = (e: MouseEvent) => {
      setIsNearTop(e.clientY <= 64);
      setIsNearBottom(e.clientY >= window.innerHeight - 72);
    };
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, [showResults]);

  const showHeader = isNearTop || isHeaderHovered || isFocusedTop;
  const showFooter = isNearBottom || isFooterHovered || isFocusedBottom;
  const contentZoom = useContentZoom("quiz", { enabled: !showResults && questions.length > 0 });

  // Loading state
  if (!note) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="size-10 text-primary motion-safe:animate-spin" aria-hidden="true" />
      </div>
    );
  }

  // No quiz questions found
  if (questions.length === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background p-8 text-center text-foreground">
        <div className="mb-6 flex size-20 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <HelpCircle className="size-10" aria-hidden="true" />
        </div>
        <h2 className="mb-3 font-heading text-2xl font-bold text-foreground">
          {t("quizView.noQuestions")}
        </h2>
        <p className="mb-8 max-w-md text-sm leading-relaxed text-muted-foreground">
          {t("quizView.noQuestionsHint")}
        </p>
        <Button type="button" size="lg" onClick={() => navigate("/evaluations")}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("quizView.backBtn")}
        </Button>
      </div>
    );
  }

  // Results screen
  if (showResults) {
    return (
      <ResultsScreen
        questions={questions}
        answers={answers}
        onReview={handleReview}
        onBack={() => navigate("/evaluations")}
        t={t}
      />
    );
  }

  // ── Quiz screen ──
  const question = questions[currentIndex];
  const answer = answers[currentIndex];
  const isRevealed = answer !== undefined;
  const answeredCount = Object.keys(answers).length;
  const isLastQuestion = currentIndex === questions.length - 1;
  const canFinish = answeredCount === questions.length;
  const progressPercent = questions.length > 0 ? ((currentIndex + 1) / questions.length) * 100 : 0;
  const currentScore = calculateQuizScore(questions, answers);

  return (
    <div className="relative flex min-h-screen select-none flex-col overflow-x-hidden bg-background text-foreground">
      {/* ── Top Progress Line (Consistent with PresentationView) ── */}
      <div
        className="fixed top-0 right-0 left-0 z-50 h-1 cursor-pointer bg-muted"
        onMouseEnter={() => setIsHeaderHovered(true)}
        onClick={() => setIsHeaderHovered((p) => !p)}
        title={t("quizView.questionProgress")
          ?.replace("{{current}}", String(currentIndex + 1))
          .replace("{{total}}", String(questions.length))}
      >
        <div
          className="h-full bg-primary transition-all duration-500 ease-out"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* ── Top Floating Header HUD (Auto-hide on hover, UI Chrome) ── */}
      <header
        onMouseEnter={() => setIsHeaderHovered(true)}
        onMouseLeave={() => setIsHeaderHovered(false)}
        onFocus={() => setIsFocusedTop(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) {
            setIsFocusedTop(false);
          }
        }}
        className={cn(
          "fixed top-2 right-0 left-0 z-40 px-4 transition-all duration-300 ease-out sm:px-6",
          showHeader
            ? "pointer-events-auto translate-y-0 opacity-100"
            : "pointer-events-none -translate-y-4 opacity-0",
        )}
      >
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          {/* Left: Exit button */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate("/evaluations")}
            className="bg-card/85 shadow-xs backdrop-blur-md"
            title={t("quizView.exitQuiz")}
          >
            <X className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t("quizView.exitQuiz")}</span>
          </Button>

          {/* Center: Title + Question Dots */}
          <div className="flex max-w-xs flex-col items-center gap-1 rounded-xl border border-border bg-card/85 px-4 py-1.5 shadow-xs backdrop-blur-md sm:max-w-md">
            <span className="max-w-[160px] truncate text-center text-xs font-bold text-foreground sm:max-w-xs sm:text-sm">
              {note.title}
            </span>
            <div className="no-scrollbar flex max-w-[220px] items-center gap-1 overflow-x-auto py-0.5 sm:max-w-sm">
              {questions.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setCurrentIndex(i)}
                  className={cn(
                    "shrink-0 cursor-pointer rounded-full transition-all duration-200",
                    i === currentIndex
                      ? "h-2 w-5 bg-primary"
                      : answers[i] !== undefined
                        ? answers[i].isCorrect
                          ? "size-2 bg-success"
                          : "size-2 bg-destructive"
                        : "size-2 bg-muted-foreground/35 hover:opacity-80",
                  )}
                  title={`${t("quizView.question")} ${i + 1}`}
                />
              ))}
            </div>
          </div>

          {/* Right: Content Zoom + Score badge */}
          <div className="flex shrink-0 items-center gap-2">
            <ContentZoomControls controller={contentZoom} variant="hud" />
            <Badge
              variant="outline"
              className="h-7 shrink-0 gap-1.5 border-primary/25 bg-primary/10 px-2.5 text-primary shadow-xs backdrop-blur-md tabular-nums"
            >
              <Award className="size-3.5" aria-hidden="true" />
              <span>{currentScore} / 100</span>
            </Badge>
          </div>
        </div>
      </header>

      {/* ── Question Area ── */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-6 px-4 pt-14 pb-20 sm:px-6 sm:pt-16 sm:pb-24">
        <div
          key={currentIndex}
          data-testid="quiz-content-viewport"
          data-content-zoom={contentZoom.zoom}
          style={contentZoom.viewportStyle}
          className="content-zoom-viewport flex flex-col gap-5 animate-[viewFadeIn_0.25s_ease-out] sm:gap-6"
        >
          {/* Question number + points */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Badge className="h-7 px-3 text-sm font-semibold tabular-nums">
                {t("quizView.question")} {currentIndex + 1}
              </Badge>
              {isReviewMode && (
                <span className="text-xs font-medium text-muted-foreground sm:text-sm tabular-nums">
                  ({t("quizView.of")} {questions.length})
                </span>
              )}
            </div>
            <span className="text-xs font-semibold text-muted-foreground sm:text-sm tabular-nums">
              +{question.pointValue} {t("quizView.points")}
            </span>
          </div>

          {/* Question text */}
          <Card>
            <CardContent className="p-5 md:p-7">
              <div className="prose prose-lg md:prose-xl dark:prose-invert max-w-none [&_p:not(.not-prose_p)]:text-xl [&_p:not(.not-prose_p)]:font-bold [&_p:not(.not-prose_p)]:leading-relaxed [&_p:not(.not-prose_p)]:text-foreground md:[&_p:not(.not-prose_p)]:text-2xl">
                <MarkdownRenderer>
                  {question.questionMarkdown || question.heading}
                </MarkdownRenderer>
              </div>
            </CardContent>
          </Card>

          {/* Options */}
          <div className="flex flex-col gap-3 sm:gap-3.5">
            {question.options.map((option, idx) => (
              <OptionButton
                key={idx}
                letter={OPTION_LETTERS[idx] || String(idx + 1)}
                text={option.text}
                isCorrect={option.isCorrect}
                isSelected={answer?.selectedIndex === idx}
                isRevealed={isRevealed}
                onClick={() => handleSelectOption(idx)}
              />
            ))}
          </div>

          {/* Feedback message */}
          {isRevealed && (
            <div
              className={cn(
                "flex items-center gap-3 rounded-xl border-2 px-5 py-3.5 text-base font-bold animate-[viewFadeIn_0.2s_ease-out] sm:px-6 sm:py-4 sm:text-lg",
                answer.isCorrect
                  ? "border-success/30 bg-success/10 text-success"
                  : "border-destructive/30 bg-destructive/10 text-destructive",
              )}
            >
              {answer.isCorrect ? (
                <CheckCircle2 className="size-6 shrink-0 sm:size-7" aria-hidden="true" />
              ) : (
                <XCircle className="size-6 shrink-0 sm:size-7" aria-hidden="true" />
              )}
              <span>
                {answer.isCorrect
                  ? t("quizView.answeredCorrectly").replace(
                      "{{pts}}",
                      String(question.pointValue),
                    )
                  : t("quizView.answeredWrong") +
                    " " +
                    question.options.find((o) => o.isCorrect)?.text}
              </span>
            </div>
          )}
        </div>
      </main>

      {/* ── Bottom Navigation Bar (Auto-hide on hover, UI Chrome) ── */}
      <footer
        onMouseEnter={() => setIsFooterHovered(true)}
        onMouseLeave={() => setIsFooterHovered(false)}
        onFocus={() => setIsFocusedBottom(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) {
            setIsFocusedBottom(false);
          }
        }}
        className={cn(
          "fixed right-0 bottom-2 left-0 z-40 flex justify-center px-4 transition-all duration-300 ease-out sm:bottom-3 sm:px-6",
          showFooter
            ? "pointer-events-auto translate-y-0 opacity-100"
            : "pointer-events-none translate-y-4 opacity-0",
        )}
      >
        <div className="flex w-full max-w-4xl items-center justify-between gap-4 rounded-xl border border-border bg-card/90 px-4 py-2.5 shadow-lg backdrop-blur-md sm:px-6">
          {/* Prev */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={goPrev}
            disabled={currentIndex === 0}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>{t("quizView.prev")}</span>
          </Button>

          {/* Center: question counter */}
          <span className="text-xs font-semibold text-muted-foreground tabular-nums sm:text-sm">
            {currentIndex + 1} / {questions.length}
          </span>

          {/* Next / Finish */}
          {isLastQuestion ? (
            <Button
              type="button"
              variant={canFinish ? "default" : "outline"}
              size="sm"
              onClick={canFinish ? handleFinish : goNext}
            >
              {canFinish ? (
                <>
                  <Trophy className="size-4" aria-hidden="true" />
                  <span>{t("quizView.finish")}</span>
                </>
              ) : (
                <>
                  <span>{t("quizView.next")}</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </>
              )}
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={goNext}>
              <span>{t("quizView.next")}</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </footer>

      {/* Subtle bottom edge trigger for touchscreens / quick hover */}
      <div
        className="fixed right-0 bottom-0 left-0 z-30 h-1.5 cursor-pointer"
        onMouseEnter={() => setIsFooterHovered(true)}
        onClick={() => setIsFooterHovered((p) => !p)}
      />
    </div>
  );
}
