import { useRef } from "react";
import { Link } from "react-router";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Eye, Pencil, Trash2, Users } from "lucide-react";

import {
  type Class,
  type ClassEnrollment,
  type Student,
} from "@/db/database";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SimpleTooltip } from "@/components/ui/simple-tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

interface StudentTableProps {
  students: Student[] | undefined;
  classes: Class[] | undefined;
  enrollments: ClassEnrollment[] | undefined;
  t: (key: string) => string;
  onEdit: (student: Student) => void;
  onDelete: (student: Student) => void;
}

export function StudentTable({
  students,
  classes,
  enrollments,
  t,
  onEdit,
  onDelete,
}: StudentTableProps) {
  const parentRef = useRef<HTMLDivElement>(null);

  const isLoading = students === undefined;
  const studentList = students ?? [];

  const rowVirtualizer = useVirtualizer({
    count: studentList.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 64,
    overscan: 5,
  });

  if (isLoading) {
    return (
      <Card className="overflow-hidden py-0">
        <div className="divide-y divide-border p-4">
          {[1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="flex items-center gap-4 py-3">
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-8 w-24" />
            </div>
          ))}
        </div>
      </Card>
    );
  }

  return (
    <Card className="flex h-[600px] max-h-[70vh] flex-col overflow-hidden py-0">
      <Table
        containerRef={parentRef}
        containerClassName="flex-1 overflow-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        containerProps={{ tabIndex: 0 }}
        className="min-w-[640px] table-fixed border-collapse"
      >
          <TableHeader className="sticky top-0 z-10 bg-muted/80 backdrop-blur-xs">
            <TableRow className="flex w-full hover:bg-transparent">
              <TableHead className="flex flex-1 items-center px-4">
                {t("studentsPage.thName")}
              </TableHead>
              <TableHead className="flex w-36 items-center px-4">
                {t("studentsPage.thNis")}
              </TableHead>
              <TableHead className="flex w-52 items-center px-4">
                {t("studentsPage.thClass")}
              </TableHead>
              <TableHead className="flex w-32 items-center justify-end px-4 text-right">
                {t("studentsPage.thAction")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody
            className="relative block"
            style={{
              height:
                studentList.length === 0
                  ? "auto"
                  : `${rowVirtualizer.getTotalSize()}px`,
            }}
          >
            {studentList.length === 0 ? (
              <TableRow className="flex w-full hover:bg-transparent">
                <TableCell
                  colSpan={4}
                  className="flex w-full flex-col items-center justify-center gap-2 py-14 text-center text-muted-foreground"
                >
                  <Users
                    className="size-8 text-muted-foreground/40"
                    aria-hidden="true"
                  />
                  <span>{t("studentsPage.noStudentsFound")}</span>
                </TableCell>
              </TableRow>
            ) : (
              rowVirtualizer.getVirtualItems().map((virtualRow) => {
                const student = studentList[virtualRow.index];
                const studentClasses = (enrollments ?? [])
                  .filter(
                    (item) => item.studentId === student.id && !item.endedAt,
                  )
                  .map((item) =>
                    classes?.find((cls) => cls.id === item.classId),
                  )
                  .filter((cls): cls is Class => Boolean(cls));

                return (
                  <TableRow
                    key={student.id}
                    className="absolute top-0 left-0 flex w-full items-center"
                    style={{
                      height: `${virtualRow.size}px`,
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                  >
                    <TableCell className="flex-1 truncate px-4 font-medium text-foreground">
                      {student.name}
                    </TableCell>
                    <TableCell className="w-36 truncate px-4 font-mono text-xs text-muted-foreground tabular-nums">
                      {student.nis}
                    </TableCell>
                    <TableCell className="w-52 truncate px-4">
                      <div className="flex flex-wrap gap-1">
                        {studentClasses.length > 0 ? (
                          studentClasses.map((cls) => (
                            <Badge key={cls.id} variant="secondary">
                              {cls.name}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {t("studentsPage.deletedClass")}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="flex w-32 items-center justify-end gap-1 px-4 text-right">
                      <SimpleTooltip content={t("studentsPage.tooltipProfile")}>
                        <Link
                          to={`/students/${student.id}`}
                          aria-label={`${t("studentsPage.tooltipProfile")} ${student.name}`}
                          className={cn(
                            buttonVariants({ variant: "ghost", size: "icon-sm" }),
                            "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <Eye className="size-4" aria-hidden="true" />
                        </Link>
                      </SimpleTooltip>
                      <SimpleTooltip content={t("studentsPage.tooltipEdit")}>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`${t("studentsPage.tooltipEdit")} ${student.name}`}
                          className="text-muted-foreground hover:text-foreground"
                          onClick={() => onEdit(student)}
                        >
                          <Pencil className="size-4" aria-hidden="true" />
                        </Button>
                      </SimpleTooltip>
                      <SimpleTooltip content={t("studentsPage.tooltipDelete")}>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`${t("studentsPage.tooltipDelete")} ${student.name}`}
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => onDelete(student)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </SimpleTooltip>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
    </Card>
  );
}
