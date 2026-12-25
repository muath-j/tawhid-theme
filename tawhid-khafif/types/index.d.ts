/** رقم الآية في AYAT لهذي المحادثة، أو null قبل ما تنختار (أو برّا الموسم). */
export type Which = number | null

/** الحركة المختارة. نفس MOTIONS في hooks/motions.ts، ومكتوبة هنا لأن العقد لازم يكتفي بنفسه. */
export type Motion = 'rutab' | 'naqsh' | 'daw'

declare module 'claude-code' {
  interface PluginState {
    'tawhid-khafif': { which: Which; isNew: boolean; motion: Motion; isStill: boolean }
  }
}
