/** موسم الكريسماس: من ١ ديسمبر إلى نهاية ٧ يناير (كريسماس الكنائس الشرقية)، بتوقيت الجهاز. */
export function isSeason(ms: number): boolean {
  const now = new Date(ms)

  return now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 7)
}
