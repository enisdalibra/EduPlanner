import { NoteEditView } from "./components/NoteEditView";

export function JournalEditView() {
  return (
    <NoteEditView
      noteType="guru"
      basePath="/journals"
      classDetailTab="journals"
      backLabelKey="journalsPage.title"
      titlePlaceholderKey="journalsPage.placeholderTitle"
      contentPlaceholderKey="journalsPage.placeholderContent"
    />
  );
}
