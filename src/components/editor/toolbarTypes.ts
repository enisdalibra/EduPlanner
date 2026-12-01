export type TextStyleValue = 'paragraph' | 'h1' | 'h2' | 'h3';

export type ImageEmbedLayout = 'default' | 'kiri' | 'kanan';

export interface ImageEmbedValues {
  url: string;
  alt: string;
  layout: ImageEmbedLayout;
  width: string;
}

export interface ToolbarSnapshot {
  canUndo: boolean;
  canRedo: boolean;
  textStyle: TextStyleValue;
  isBold: boolean;
  isItalic: boolean;
  isStrike: boolean;
  isCode: boolean;
  isLink: boolean;
  activeLinkHref: string;
  selectedText: string;
  isBulletList: boolean;
  isOrderedList: boolean;
  isTaskList: boolean;
  isBlockquote: boolean;
  isCodeBlock: boolean;
  isInTable: boolean;
  canAddRow: boolean;
  canDeleteRow: boolean;
  canAddColumn: boolean;
  canDeleteColumn: boolean;
  canDeleteTable: boolean;
}

export const DEFAULT_TOOLBAR_SNAPSHOT: ToolbarSnapshot = {
  canUndo: false,
  canRedo: false,
  textStyle: 'paragraph',
  isBold: false,
  isItalic: false,
  isStrike: false,
  isCode: false,
  isLink: false,
  activeLinkHref: '',
  selectedText: '',
  isBulletList: false,
  isOrderedList: false,
  isTaskList: false,
  isBlockquote: false,
  isCodeBlock: false,
  isInTable: false,
  canAddRow: false,
  canDeleteRow: false,
  canAddColumn: false,
  canDeleteColumn: false,
  canDeleteTable: false,
};

export interface ToolbarActions {
  undo: () => void;
  redo: () => void;
  setTextStyle: (style: TextStyleValue) => void;
  toggleBold: () => void;
  toggleItalic: () => void;
  toggleStrike: () => void;
  toggleCode: () => void;
  applyLink: (url: string, label?: string) => void;
  removeLink: () => void;
  toggleBulletList: () => void;
  toggleOrderedList: () => void;
  toggleTaskList: () => void;
  toggleBlockquote: () => void;
  toggleCodeBlock: () => void;
  insertHorizontalRule: () => void;
  insertTable: () => void;
  addRowAfter: () => void;
  deleteRow: () => void;
  addColumnAfter: () => void;
  deleteColumn: () => void;
  deleteTable: () => void;
  insertInlineMath: () => void;
  insertBlockMath: () => void;
  insertMermaid: () => void;
  insertImageMarkdown: (markdown: string) => void;
  insertQuizTemplate: () => void;
  focusEditor: () => void;
}
