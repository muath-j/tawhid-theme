export type English = {
  /** كل حرف مرة وحدة، والآيات تشير له برقمه. */
  glyphs: readonly string[]
  verses: Readonly<Record<string, { text: string; markup: string; glyphs: readonly number[]; width: number; height: number }>>
}

/** النسخة العربية بلا ترجمة. والإنجليزية تنكتب من build/make_store.py. */
export const ENGLISH: English | null = null
