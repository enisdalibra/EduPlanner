import { useMemo, useState } from "react";
import type { Note } from "@/db/database";

export const ALL_FILTER = "__all__" as const;
export const GENERAL_CLASS_FILTER = "__general__" as const;

export type ClassFilterValue =
  | typeof ALL_FILTER
  | typeof GENERAL_CLASS_FILTER
  | (string & {});

export type SubjectFilterValue = typeof ALL_FILTER | (string & {});

export interface UseNotesFilterOptions {
  /** When set, the list is already scoped to a single class so class filtering is disabled. */
  scopedClassId?: string;
  /** When true, matches multi-class `classIds` (used by Materials) and supports `__general__`. */
  multiClass?: boolean;
}

export function useNotesFilter(
  notes: Note[] | undefined,
  options: UseNotesFilterOptions = {},
) {
  const { scopedClassId, multiClass = false } = options;

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedClassId, setSelectedClassId] = useState<ClassFilterValue>(ALL_FILTER);
  const [selectedSubjectId, setSelectedSubjectId] =
    useState<SubjectFilterValue>(ALL_FILTER);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    (!scopedClassId && selectedClassId !== ALL_FILTER) ||
    selectedSubjectId !== ALL_FILTER;

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedClassId(ALL_FILTER);
    setSelectedSubjectId(ALL_FILTER);
  };

  const filteredNotes = useMemo(() => {
    if (!notes) return undefined;
    const query = searchQuery.trim().toLowerCase();

    return notes.filter((note) => {
      if (query) {
        const titleMatch = note.title.toLowerCase().includes(query);
        const contentMatch = note.content.toLowerCase().includes(query);
        if (!titleMatch && !contentMatch) return false;
      }

      if (!scopedClassId && selectedClassId !== ALL_FILTER) {
        if (multiClass) {
          const noteClassIds =
            note.classIds ?? (note.classId ? [note.classId] : []);
          if (selectedClassId === GENERAL_CLASS_FILTER) {
            if (noteClassIds.length > 0) return false;
          } else if (!noteClassIds.includes(selectedClassId)) {
            return false;
          }
        } else if (note.classId !== selectedClassId) {
          return false;
        }
      }

      if (
        selectedSubjectId !== ALL_FILTER &&
        note.subjectId !== selectedSubjectId
      ) {
        return false;
      }

      return true;
    });
  }, [notes, searchQuery, scopedClassId, selectedClassId, selectedSubjectId, multiClass]);

  return {
    searchQuery,
    setSearchQuery,
    selectedClassId,
    setSelectedClassId,
    selectedSubjectId,
    setSelectedSubjectId,
    hasActiveFilters,
    resetFilters,
    filteredNotes,
  };
}
