import { NoteEditView } from "./components/NoteEditView";

export function EvaluationEditView() {
  return (
    <NoteEditView
      noteType="evaluasi"
      basePath="/evaluations"
      classDetailTab="evaluations"
      backLabelKey="evaluationsPage.title"
      titlePlaceholderKey="evaluationsPage.placeholderTitle"
      contentPlaceholderKey="evaluationsPage.placeholderContent"
      enableQuizTemplate
      showQuizFormatHint
    />
  );
}
