import React, { useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  AlertCircle,
  CheckCircle2,
  MoreVertical,
  Pencil,
  Trash2,
} from "lucide-react";

import { GradeService } from "@/services/GradeService";
import { INPUT_LIMITS } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface GradebookTableProps {
  students: { id: string; name: string }[];
  evaluations: string[];
  gradesMap: Record<string, Record<string, string>>;
  kkm: number;
  t: (key: string, variables?: Record<string, string | number>) => string;
  onScoreChange: (studentId: string, evalName: string, val: string) => void;
  onScoreBlur: (studentId: string, evalName: string, val: string) => void;
  onScoreFocus: (studentId: string, evalName: string, val: string) => void;
  onRenameEval: (oldName: string, newName: string) => Promise<boolean>;
  onDeleteEval: (name: string) => void;
}

export function GradebookTable({
  students,
  evaluations,
  gradesMap,
  kkm,
  t,
  onScoreChange,
  onScoreBlur,
  onScoreFocus,
  onRenameEval,
  onDeleteEval,
}: GradebookTableProps) {
  const parentRef = useRef<HTMLDivElement>(null);

  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [evalToRename, setEvalToRename] = useState("");
  const [newName, setNewName] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);

  const rowVirtualizer = useVirtualizer({
    count: students.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 56,
    overscan: 5,
  });

  const handleRename = async () => {
    const normalizedName = newName.trim();
    if (!normalizedName || normalizedName === evalToRename || isRenaming) {
      setIsRenameOpen(false);
      return;
    }

    setIsRenaming(true);
    try {
      const renamed = await onRenameEval(evalToRename, normalizedName);
      if (renamed) setIsRenameOpen(false);
    } catch (error) {
      console.error("Unexpected evaluation rename failure:", error);
    } finally {
      setIsRenaming(false);
    }
  };

  const navigateCell = (r: number, c: number) => {
    if (r < 0 || r >= students.length || c < 0 || c >= evaluations.length) return;
    rowVirtualizer.scrollToIndex(r, { align: "auto" });
    setTimeout(() => {
      const nextInput = document.querySelector(
        `input[data-rowindex="${r}"][data-colindex="${c}"]`,
      ) as HTMLInputElement | null;
      if (nextInput) {
        nextInput.focus();
        nextInput.select();
      }
    }, 50);
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    colIndex: number,
  ) => {
    switch (e.key) {
      case "ArrowUp":
        e.preventDefault();
        navigateCell(rowIndex - 1, colIndex);
        break;
      case "ArrowDown":
      case "Enter":
        e.preventDefault();
        navigateCell(rowIndex + 1, colIndex);
        break;
      case "Escape":
        e.currentTarget.blur();
        break;
    }
  };

  if (students.length === 0) {
    return (
      <div className="p-10 text-center text-sm text-muted-foreground">
        {t("gradebookPage.emptyStudents")}
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Table
        containerRef={parentRef}
        containerClassName="flex-1 overflow-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        containerProps={{ tabIndex: 0 }}
        className="w-max min-w-full border-collapse"
      >
        <TableHeader className="sticky top-0 z-20 block w-max min-w-full bg-muted/95 backdrop-blur-xs">
          <TableRow className="flex h-12 w-full items-center hover:bg-transparent">
            <TableHead className="flex h-full w-14 flex-none items-center justify-center bg-muted px-3 text-center md:sticky md:left-0 md:z-10">
              {t("gradebookPage.thNo")}
            </TableHead>
            <TableHead className="flex h-full w-[200px] flex-none items-center border-r border-border bg-muted px-4 md:sticky md:left-14 md:z-10">
              {t("gradebookPage.thName")}
            </TableHead>
            {evaluations.map((ev) => (
              <TableHead
                key={ev}
                className="group relative flex h-full w-[132px] flex-none items-center justify-center gap-1 border-r border-border px-2.5 text-center"
              >
                <span className="truncate" title={ev}>
                  {ev}
                </span>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={t("gradebookPage.columnMenuLabel", {
                          name: ev,
                        })}
                        className="shrink-0 text-muted-foreground opacity-75 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                      />
                    }
                  >
                    <MoreVertical className="size-3.5" aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onClick={() => {
                        setEvalToRename(ev);
                        setNewName(ev);
                        setIsRenameOpen(true);
                      }}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                      {t("gradebookPage.rename")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => onDeleteEval(ev)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      {t("gradebookPage.deleteColumn")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableHead>
            ))}
            <TableHead className="min-w-4 flex-1 p-0" aria-hidden="true" />
            <TableHead className="flex h-full w-[176px] flex-none items-center justify-center border-l border-border bg-muted px-3 text-center md:sticky md:right-0 md:z-10 md:shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.08)]">
              {t("gradebookPage.average")}
            </TableHead>
          </TableRow>
        </TableHeader>

        <TableBody
          className="relative block w-max min-w-full"
          style={{
            height: `${rowVirtualizer.getTotalSize()}px`,
          }}
        >
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const student = students[virtualRow.index];
            const studentGrades = gradesMap[student.id];
            const average = GradeService.calculateAverageForEvaluations(
              studentGrades,
              evaluations,
            );
            const meetsKkm = average !== null && average >= kkm;

            return (
              <TableRow
                key={student.id}
                className="absolute top-0 left-0 flex w-full items-center bg-card"
                style={{
                  height: `${virtualRow.size}px`,
                  transform: `translateY(${virtualRow.start}px)`,
                }}
              >
                <TableCell className="flex h-full w-14 flex-none items-center justify-center bg-card px-3 text-center font-mono text-xs text-muted-foreground tabular-nums md:sticky md:left-0 md:z-10">
                  {virtualRow.index + 1}
                </TableCell>
                <TableCell
                  className="flex h-full w-[200px] flex-none items-center truncate border-r border-border bg-card px-4 font-medium text-foreground md:sticky md:left-14 md:z-10"
                  title={student.name}
                >
                  <span className="truncate">{student.name}</span>
                </TableCell>
                {evaluations.map((ev, colIndex) => {
                  const val = studentGrades?.[ev] ?? "";
                  const parsed = val.trim() === "" ? Number.NaN : parseFloat(val);
                  const isBelowKkm = !Number.isNaN(parsed) && parsed < kkm;

                  return (
                    <TableCell
                      key={ev}
                      className="flex h-full w-[132px] flex-none items-center justify-center border-r border-border px-2 py-1.5"
                    >
                      <div className="relative flex w-full items-center">
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          aria-invalid={isBelowKkm || undefined}
                          title={
                            isBelowKkm
                              ? t("gradebookPage.scoreBelowKkmHint")
                              : undefined
                          }
                          aria-label={
                            isBelowKkm
                              ? `${t("gradebookPage.scoreInputLabel", {
                                  eval: ev,
                                  name: student.name,
                                })} (${t("gradebookPage.scoreBelowKkmHint")})`
                              : t("gradebookPage.scoreInputLabel", {
                                  eval: ev,
                                  name: student.name,
                                })
                          }
                          className={cn(
                            "h-8 border-transparent bg-transparent text-center font-mono text-sm tabular-nums shadow-none hover:border-border focus-visible:border-ring focus-visible:bg-background",
                            isBelowKkm
                              ? "pr-7 font-medium text-destructive"
                              : "text-foreground",
                          )}
                          value={val}
                          onChange={(e) =>
                            onScoreChange(student.id, ev, e.target.value)
                          }
                          onBlur={(e) =>
                            onScoreBlur(student.id, ev, e.target.value)
                          }
                          onFocus={() => onScoreFocus(student.id, ev, val)}
                          placeholder="-"
                          data-rowindex={virtualRow.index}
                          data-colindex={colIndex}
                          onKeyDown={(e) =>
                            handleKeyDown(e, virtualRow.index, colIndex)
                          }
                        />
                        {isBelowKkm && (
                          <AlertCircle
                            className="pointer-events-none absolute right-2 size-3.5 text-destructive"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    </TableCell>
                  );
                })}
                <TableCell className="h-full min-w-4 flex-1 p-0" aria-hidden="true" />
                <TableCell className="flex h-full w-[176px] flex-none items-center justify-between gap-2 border-l border-border bg-card px-3 md:sticky md:right-0 md:z-10 md:shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.08)]">
                  {average === null ? (
                    <>
                      <span className="text-sm text-muted-foreground tabular-nums">
                        -
                      </span>
                      <Badge variant="secondary">
                        {t("gradebookPage.kkmPending")}
                      </Badge>
                    </>
                  ) : meetsKkm ? (
                    <>
                      <span className="text-sm font-semibold text-success tabular-nums">
                        {average.toFixed(1)}
                      </span>
                      <Badge variant="success">
                        <CheckCircle2 className="size-3" aria-hidden="true" />
                        {t("gradebookPage.kkmPass")}
                      </Badge>
                    </>
                  ) : (
                    <>
                      <span className="text-sm font-semibold text-destructive tabular-nums">
                        {average.toFixed(1)}
                      </span>
                      <Badge variant="destructive">
                        <AlertCircle className="size-3" aria-hidden="true" />
                        {t("gradebookPage.kkmFail")}
                      </Badge>
                    </>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <Dialog open={isRenameOpen} onOpenChange={setIsRenameOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("gradebookPage.renameTitle")}</DialogTitle>
            <DialogDescription>{t("gradebookPage.renameDesc")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="rename-eval-input">
              {t("gradebookPage.evalName")}
            </Label>
            <Input
              id="rename-eval-input"
              value={newName}
              maxLength={INPUT_LIMITS.entityName}
              onChange={(e) => setNewName(e.target.value)}
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && void handleRename()}
              disabled={isRenaming}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsRenameOpen(false)}
              disabled={isRenaming}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              onClick={() => void handleRename()}
              disabled={isRenaming}
            >
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
