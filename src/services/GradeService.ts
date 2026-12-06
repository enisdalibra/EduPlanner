import type { SheetData } from "write-excel-file/browser";

export interface GradebookExportLabels {
  sheetName: string;
  filePrefix: string;
  no: string;
  studentName: string;
  average: string;
  status: string;
  pass: string;
  fail: string;
  pending: string;
}

export interface GradebookExportParams {
  className: string;
  subjectName: string;
  students: { id: string; name: string }[];
  evaluations: string[];
  gradesMap: Record<string, Record<string, string>>;
  kkm: number;
  labels: GradebookExportLabels;
}

export class GradeService {
  static calculateAverage(grades: Record<string, string>): number {
    const values = Object.values(grades)
      .map((g) => parseFloat(g))
      .filter((g) => !Number.isNaN(g));
    if (values.length === 0) return 0;
    const sum = values.reduce((acc, curr) => acc + curr, 0);
    return sum / values.length;
  }

  static calculateAverageForEvaluations(
    grades: Record<string, string> | undefined,
    evaluations: string[],
  ): number | null {
    if (!grades || evaluations.length === 0) return null;
    const values = evaluations
      .map((ev) => grades[ev])
      .filter((raw): raw is string => typeof raw === "string" && raw.trim() !== "")
      .map((raw) => parseFloat(raw))
      .filter((num) => !Number.isNaN(num));
    if (values.length === 0) return null;
    return values.reduce((acc, curr) => acc + curr, 0) / values.length;
  }

  static async exportGradebookToExcel({
    className,
    subjectName,
    students,
    evaluations,
    gradesMap,
    kkm,
    labels,
  }: GradebookExportParams): Promise<void> {
    const { default: writeXlsxFile } = await import("write-excel-file/browser");

    const headerRow = [
      { value: labels.no, fontWeight: "bold" as const },
      { value: labels.studentName, fontWeight: "bold" as const },
      ...evaluations.map((ev) => ({ value: ev, fontWeight: "bold" as const })),
      { value: labels.average, fontWeight: "bold" as const },
      { value: labels.status, fontWeight: "bold" as const },
    ];

    const dataRows = students.map((student, index) => {
      const studentGrades = gradesMap[student.id];
      const average = GradeService.calculateAverageForEvaluations(
        studentGrades,
        evaluations,
      );
      const statusText =
        average === null
          ? labels.pending
          : average >= kkm
            ? labels.pass
            : labels.fail;

      return [
        index + 1,
        student.name,
        ...evaluations.map((ev) => {
          const raw = studentGrades?.[ev];
          if (!raw || raw.trim() === "") return null;
          const parsed = parseFloat(raw);
          return Number.isNaN(parsed) ? null : parsed;
        }),
        average === null ? null : Number(average.toFixed(1)),
        statusText,
      ];
    });

    const data: SheetData = [headerRow, ...dataRows];
    const safePrefix = labels.filePrefix
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    const safeSlug = `${className}_${subjectName}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    const fileName = `${safePrefix || "gradebook"}${safeSlug ? `_${safeSlug}` : ""}.xlsx`;

    await writeXlsxFile(data, {
      sheet: labels.sheetName,
      columns: [
        { width: 6 },
        { width: 28 },
        ...evaluations.map(() => ({ width: 14 })),
        { width: 14 },
        { width: 16 },
      ],
    }).toFile(fileName);
  }
}
