import { UNIT } from './ayat'
import type { Ayah } from './ayat'
import { ENGLISH } from './english'
import { ART, FRIEZE, QUICK, SETTLED, STILL } from './motions'
import type { Motion } from './motions'
import { PATTERN } from './pattern'

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const n = (value: number) => Math.round(value)

/** أضيق مكان تنقرا فيه الآية (أقل منه تختفي كلها)، وأوسع مكان نعطيها، بالبكسل. */
const ROOM = 240
const WIDEST = 860

/** أضيق مكان يشيل العذوق جنب الآية. أقل منه تبقى الآية لحالها. */
const ROOMY = 480

/** شريط العنوان يغطي أول ٤٨ بكسل، فالزخرفة تبدأ من تحته. */
const BAR = 46

/** عرض المحادثة بالبكسل: `near` أقرب تقدير (للزخرفة)، و`safe` المضمون مهما كان حجم الخط (للآية). */
export type Chat = { near: number; safe: number }

/** كل كم بكسل من عرض النافذة نحسب المكان من جديد. والشاشة العريضة خطوتها أكبر، عشان ما يطول الرسم. */
const STEP = 40
const SEATS = 30

/** ارتفاع الآية من فوق وحجمها، نسبة من ارتفاع النافذة. */
const TOP: Record<Motion, number> = { rutab: 15, naqsh: 16, daw: 9 }
const TALL = ENGLISH === null ? 38 : 45

type Look = {
  motion: Motion
  /** بعد أول رسالة: بلا مقدمة الحركة. */
  isSettled?: boolean
  /** الشخص أوقف الحركة. */
  isStill?: boolean
  isQuick?: boolean
}

/** الآية ورقمها، وتحتها الترجمة في نسخة الأجانب. وحولها فتحة الشباك لو الحركة ضوء. */
function subject(ayah: Ayah, motion: Motion): { defs: string; symbol: string } {
  const english = ENGLISH?.verses[ayah.id]
  // الترجمة بعرض الآية نفسها، وما تصغر عن حد ينقرا.
  const scale = english === undefined ? 1 : Math.max(ayah.width / english.width, 0.98)
  const width = english === undefined ? ayah.width : Math.max(ayah.width, english.width * scale)
  const top = ayah.verseHeight + 330
  const height = english === undefined ? ayah.height : top + english.height * scale
  const pad = UNIT / 2
  const box = [-pad, 0, n(width) + pad * 2, n(height)].join(' ')
  const mark = english === undefined ? `<path d="${ayah.mark}"/>` : ''
  const words =
    `<g class="v"><g transform="translate(${n((width - ayah.width) / 2)} 0)"><path d="${ayah.verse}"/>${mark}</g>` +
    (english === undefined ? '' : `<g class="e" transform="translate(${n((width - english.width * scale) / 2)} ${n(top)}) scale(${scale.toFixed(3)})">${english.markup}</g>`) +
    '</g>'

  const defs = english === undefined ? '' : english.glyphs.map(i => `<path id="g${i}" d="${ENGLISH?.glyphs[i] ?? ''}"/>`).join('')
  const open = (viewBox: string) => `<symbol id="t" overflow="visible" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet">`
  if (motion !== 'daw') return { defs, symbol: `${open(box)}${words}</symbol>` }

  const { width: w, height: h } = PATTERN
  const inside = `<svg x="${n(-w * 0.42)}" y="${n(-h * 0.44)}" width="${n(w * 0.84)}" height="${n(h * 0.88)}" viewBox="${box}" preserveAspectRatio="xMidYMid meet" overflow="visible">${words}</svg>`

  const frame = `${n(-w / 2 - 150)} ${n(-h / 2 - 420)} ${w + 300} ${h + 520}`
  // u: الشباك لحاله، للمحادثة الضيقة اللي ما تشيل الآية.
  return { defs, symbol: `${open(frame)}<use href="#n"/>${inside}</symbol>${open(frame).replace('id="t"', 'id="u"')}<use href="#n"/></symbol>` }
}

/**
 * الخلفية بمقاس النافذة كلها، والقوائم واللوحات تغطي جزء منها، والشخص يقدر يرتبها يمين أو يسار.
 * اللي نعرفه عرض المحادثة بس، مو مكانها. فنستخدم الجزء اللي من المحادثة في كل الترتيبات:
 * من (عرض النافذة − عرض المحادثة) إلى عرض المحادثة. ولو ضاق تختفي الآية كلها، لأن المقصوص ممكن ينقلب معناه.
 *
 * عرض النافذة ما يعرفه إلا الرسم نفسه (media query)، فنرسم مكان لكل عرض ممكن ويظهر واحد بس.
 * التأكد من كل المقاسات: build/check_seat.py
 */
function seats(motion: Motion, { near, safe }: Chat): { css: string; drawn: string } {
  const step = Math.max(STEP, Math.ceil((near - ROOM) / SEATS))
  const isTree = motion === 'rutab'
  let css = '.seat{display:none}'
  let drawn = ''
  let from = 0

  for (let left = step, i = 0; ; left += step, i++) {
    const room = near - left
    const sure = room - 2 * (near - safe)
    if (sure < ROOM) break
    // الشباك أوسع من الآية اللي داخله، فالمضمون لازم يكفي الآية مو أطراف الشباك.
    const width = n(motion === 'daw' ? Math.min(room * 0.95, sure * 1.15, WIDEST * 1.15) : Math.min(room * 0.82, sure, WIDEST))
    const size = Math.max(0.6, Math.min(1, room / 760)).toFixed(2)
    css += `@media ${i === 0 ? '' : `(min-width:${from}px) and `}(max-width:${near + left - 0.02}px){.w${i}{display:inline}}`
    from = near + left
    drawn +=
      `<g class="seat w${i}"${isTree ? ` style="--k:${size}"` : ''}>` +
      (isTree && room >= ROOMY ? `<use href="#oL" x="${left - 8}" y="${BAR}"/><use href="#oR" x="${near}" y="${BAR}"/>` : '') +
      `<use href="#t" x="${n(left + (room - width) / 2)}" y="${TOP[motion]}%" width="${width}" height="${TALL + (motion === 'daw' ? 8 : 0)}%"/></g>`
  }

  // لوحة جانبية ضيّقت المحادثة: الآية ما لها مكان مضمون، فتبقى الحركة لحالها. نص النافذة وطرفها المكشوف يبانون.
  css += `.slim{display:none}@media (min-width:${from}px){.slim{display:inline}}`
  drawn += `<g class="slim" style="--k:.8">${SLIM[motion]}</g>`

  return { css, drawn }
}

const SLIM: Record<Motion, string> = {
  rutab: `<use href="#oL" x="26" y="${BAR}"/><use href="#oR" x="50%" y="${BAR}"/><use href="#oL" x="100%" y="${BAR}" transform="translate(-26 0)"/>`,
  naqsh: '',
  daw: `<use href="#u" x="50%" y="${TOP.daw}%" width="560" height="50%" transform="translate(-280 0)"/>`,
}

function sheet({ motion, isSettled, isStill, isQuick }: Look): string {
  const { css, dark } = ART[motion]

  return (
    '.v{fill:#1f1e1d;fill-opacity:.13}.e{fill-opacity:.45}.k{transform:scale(var(--k,.6))}' +
    css +
    (isSettled ? SETTLED : '') +
    (isQuick ? QUICK : '') +
    (isStill ? STILL : '') +
    `@media (prefers-color-scheme:dark){.v{fill:#f3f1ea;fill-opacity:.17}${dark}}`
  )
}

/** الآية كاملة ورا المحادثة ومعها الحركة. `chat` عرض المحادثة، وبدونه (الجوال) الشاشة كلها محادثة. */
export function backdrop(ayah: Ayah, look: Look, chat?: Chat): string {
  const { motion } = look
  const { defs, symbol } = subject(ayah, motion)
  const art = ART[motion]
  const { css, drawn } = chat === undefined ? { css: '', drawn: whole(motion) } : seats(motion, chat)

  return (
    `<svg ${NS} width="100%" height="100%"><style>${sheet(look)}${motion === 'naqsh' ? '.c{transform:scale(.68)}@media (min-width:900px){.c{transform:none}}' : ''}${css}</style>` +
    `<defs>${defs}${art.defs}${symbol}</defs>` +
    (motion === 'naqsh' ? `<svg y="${look.isQuick ? 0 : BAR}" overflow="visible">${FRIEZE}</svg>` : '') +
    `${drawn}</svg>`
  )
}

/** الشاشة كلها محادثة: الجوال، ومربع المعاينة. */
function whole(motion: Motion): string {
  const side = motion === 'daw' ? 8 : 16

  return (
    (motion === 'rutab' ? '<use href="#oL" x="7%"/><use href="#oR" x="91%"/>' : '') +
    `<use href="#t" x="${side}%" y="${TOP[motion] + 3}%" width="${100 - side * 2}%" height="${TALL}%"/>`
  )
}

/** معاينة صغيرة لصفحة الاختيار: محادثة عرضها ٤٠٠ مصغّرة. */
export function preview(ayah: Ayah, motion: Motion, width: number, isStill = false): { source: string; width: number; height: number } {
  const height = n(width * 0.62)
  const inside = backdrop(ayah, { motion, isStill, isQuick: true }).replace('width="100%" height="100%"', `width="${width}" height="${height}" viewBox="0 0 400 248"`)

  return { source: inside, width, height }
}

/** الآية لحالها بحبر كامل، لصفحة الترحيب. */
export function verse(ayah: Pick<Ayah, 'verse' | 'width' | 'verseHeight'>, fontSize: number): { source: string; width: number; height: number } {
  const pad = UNIT / 10
  const [w, h] = [ayah.width + pad * 2, ayah.verseHeight + pad * 2]
  const [width, height] = [n((w * fontSize) / UNIT), n((h * fontSize) / UNIT)]

  return {
    source:
      `<svg ${NS} width="${width}" height="${height}" viewBox="${-pad} ${-pad} ${w} ${h}">` +
      '<style>path{fill:#1f1e1d}@media (prefers-color-scheme:dark){path{fill:#f3f1ea}}</style>' +
      `<path d="${ayah.verse}"/></svg>`,
    width,
    height,
  }
}
