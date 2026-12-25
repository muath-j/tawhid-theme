import type { Motion } from '../types'
import { PATTERN } from './pattern'

export type { Motion }

/** الحركات الثلاث، والأولى هي الافتراضية. */
export const MOTIONS = ['rutab', 'naqsh', 'daw'] as const satisfies readonly Motion[]

export const isMotion = (value: unknown): value is Motion => MOTIONS.some(one => one === value)

const n = (value: number) => Math.round(value)

/* ───────────── رُطَب: عذوق وسعف من فوق، وحبات تفك وتنزل ───────────── */

/** حبة منصّفة: فوق أصفر، ومن راسها بدت تستوي بني. والقمع حلقة صغيرة فوقها. */
const DATE =
  '<linearGradient id="q" x1="0" y1="0" x2=".25" y2="1"><stop offset=".3" class="q1"/><stop offset=".52" class="q2"/><stop offset=".78" class="q3"/></linearGradient>' +
  '<g id="d"><path fill="url(#q)" d="M0-19C6.500-19 9.500-12 9.500-2C9.500 10 5.500 19 0 19C-5.500 19-9.500 10-9.500-2C-9.500-12-6.500-19 0-19Z"/>' +
  '<path class="d3" d="M-5-10C-6.200-5-6.200 1-5 7"/><path class="d4" d="M-5-17.500C-3-20.500 3-20.500 5-17.500C3-15.800-3-15.800-5-17.500Z"/></g>'

/** عذق: أعواد تنزل من فوق، والحب راكب عليها من الجنبين. كل عود: ميله، طوله، وكم حبة. */
function bunch(id: string, stems: [number, number, number][]): string {
  let sticks = ''
  const dates: [number, number, number, number][] = []
  stems.forEach(([dx, length, count], s) => {
    const curve = (t: number): [number, number] => {
      const u = 1 - t
      return [
        3 * u * u * t * dx * 0.55 + 3 * u * t * t * dx + t * t * t * dx * 1.02,
        -20 + 3 * u * u * t * length * 0.12 + 3 * u * t * t * length * 0.4 + t * t * t * length,
      ]
    }
    sticks += `M0-20C${n(dx * 0.55)} ${n(length * 0.12 - 20)} ${n(dx)} ${n(length * 0.4 - 20)} ${n(dx * 1.02)} ${n(length - 20)}`
    for (let i = 0; i < count; i++) {
      const [x, y] = curve(0.5 + (0.5 * (i + 0.7)) / count)
      const side = (i + s) % 2 ? 1 : -1
      dates.push([x + side * 5.5, y + 8, side * -24 + ((i * 37) % 13) - 6, 0.6 + ((i * 7 + s * 3) % 5) * 0.025])
    }
  })
  dates.sort((a, b) => a[1] - b[1])

  return `<g id="${id}"><path class="st" d="${sticks}"/>${dates.map(([x, y, a, k]) => `<use href="#d" transform="translate(${n(x)} ${n(y)}) rotate(${n(a)}) scale(${k.toFixed(2)})"/>`).join('')}</g>`
}

/** سعفة: عود مقوّس وخوص رفيع من الجنبين، من (0,0) إلى (dx,dy) وتتدلى من طرفها. */
function frond(dx: number, dy: number, drop: number): string {
  const [mx, my] = [dx * 0.5, dy * 0.5 - drop]
  const point = (t: number): [number, number] => [2 * (1 - t) * t * mx + t * t * dx, 2 * (1 - t) * t * my + t * t * dy]
  const slope = (t: number) => Math.atan2(2 * (1 - t) * my + 2 * t * (dy - my), 2 * (1 - t) * mx + 2 * t * (dx - mx))
  let d = `M0 0Q${n(mx)} ${n(my)} ${n(dx)} ${n(dy)}Q${n(mx)} ${n(my + 4)} 0 4Z`
  const size = Math.hypot(dx, dy)
  const count = Math.round(size / 7.5)
  for (let i = 3; i <= count; i++) {
    const t = i / count
    const [x, y] = point(t)
    const length = size * 0.3 * Math.sin(Math.PI * (0.2 + t * 0.72)) + 8
    for (const side of [1, -1]) {
      const a = slope(t) + side * (0.95 - t * 0.5)
      const [ex, ey] = [x + length * Math.cos(a), y + length * Math.sin(a) + length * 0.16]
      const [nx, ny] = [-Math.sin(a) * 2.3, Math.cos(a) * 2.3]
      const [hx, hy] = [x + length * 0.45 * Math.cos(a), y + length * 0.45 * Math.sin(a)]
      d += `M${n(x)} ${n(y)}Q${n(hx + nx)} ${n(hy + ny)} ${n(ex)} ${n(ey)}Q${n(hx - nx)} ${n(hy - ny)} ${n(x)} ${n(y)}Z`
    }
  }

  return `<path d="${d}"/>`
}

/** الحبات اللي تفك من كل عذق: بعدها عنه بالبكسل، حجمها، مدتها بالثواني، تأخيرها، وكم مرة تنزل. كلها تهدا قبل الدقيقة. */
const FALLING = {
  R: [
    { x: -16, size: 1, time: 13, wait: 0.4, times: 3 },
    { x: 18, size: 0.7, time: 17, wait: 5, times: 2 },
    { x: -42, size: 0.66, time: 18, wait: 10, times: 2 },
    { x: -24, size: 0.85, time: 15, wait: 6.5, times: 2 },
  ],
  L: [
    { x: 6, size: 0.78, time: 16, wait: 2.2, times: 2 },
    { x: 30, size: 1.05, time: 12.5, wait: 7.5, times: 3 },
    { x: -16, size: 0.6, time: 19, wait: 9, times: 2 },
  ],
} as const

/** عذق وسعفه وحباته، ومكانه من فوق عند الصفر. */
const cluster = (side: 'R' | 'L') =>
  `<symbol id="o${side}" overflow="visible"><g class="k"><g class="b b2"><use class="fr" href="#p${side}"/></g><g class="b r"><use href="#b${side}"/></g>` +
  FALLING[side]
    .map(
      (date, i) =>
        `<g transform="translate(${date.x} 0)"><g class="f" style="animation-duration:${date.time}s;animation-delay:${date.wait}s;animation-iteration-count:${date.times}">` +
        `<g class="w" style="animation-delay:-${(i * 1.7).toFixed(1)}s"><use href="#d" transform="scale(${date.size})"/></g></g></g>`,
    )
    .join('') +
  '</g></symbol>'

const RUTAB = {
  css:
    '.q1{stop-color:#e8b04a}.q2{stop-color:#c67a2a}.q3{stop-color:#8d4419}.d3{fill:none;stroke:#fff6df;stroke-width:2;stroke-linecap:round;stroke-opacity:.7}.d4{fill:#8a6a35}.st{fill:none;stroke:#c49a4a;stroke-width:2.4;stroke-linecap:round}' +
    '.r{opacity:.62}.fr{fill:#5f8357;fill-opacity:.5}.b{animation:hang 5s ease-in-out 9 alternate}.b2{animation-duration:6.5s}' +
    '.f{opacity:0;animation:fall linear backwards}.w{animation:sway 3.4s ease-in-out 17 alternate}' +
    '@keyframes hang{from{transform:rotate(-1.4deg)}to{transform:rotate(1.4deg)}}' +
    '@keyframes fall{0%{transform:translateY(96px);opacity:0}7%{transform:translateY(104px);opacity:.75}48%{opacity:.7}76%{opacity:0}to{transform:translateY(860px);opacity:0}}' +
    '@keyframes sway{from{transform:translateX(-7px) rotate(-14deg)}to{transform:translateX(7px) rotate(14deg)}}',
  dark: '.fr{fill:#7fa476;fill-opacity:.3}.r{opacity:.4}.w{opacity:.5}',
  defs:
    DATE +
    bunch('bR', [[-40, 118, 7], [-20, 150, 9], [0, 168, 10], [19, 146, 9], [36, 112, 6]]) +
    bunch('bL', [[-24, 84, 5], [-6, 112, 7], [13, 104, 6], [26, 76, 4]]) +
    `<g id="pR">${frond(-190, 26, 40)}${frond(-70, 116, 8)}${frond(70, 120, 20)}</g><g id="pL">${frond(130, 20, 30)}${frond(62, 108, 8)}${frond(-60, 96, 12)}</g>` +
    cluster('R') +
    cluster('L'),
}

/* ───────────── نقش: إفريز ذهبي ينرسم من طرفي الشاشة لنصها ───────────── */

/** عرض النجمة الوحدة بالبكسل، وكم نجمة تطلع من كل طرف. */
const TILE = 112
const REACH = 5

/** كل مضلع أشعته تطلع مع بعض وتوقف لما تلتقي، نفس رسم النقش باليد. الدور من الطرف لبرّا. */
function frieze(): string {
  const side: string[] = []
  for (const tile of PATTERN.corner) {
    // الصف اللي فوق يتكرر لنص الشاشة، والنازل يبقى في الركن.
    const repeats = tile.row === 0 && tile.far < 1 ? REACH : 1
    for (let i = 0; i < repeats; i++) {
      const far = tile.far + i
      const fade = tile.row === 0 ? 0.92 - far * 0.155 : 0.9 - tile.far * 0.28
      side.push(
        `<path class="l" pathLength="${tile.n}" style="stroke-opacity:${Math.max(0.16, fade).toFixed(2)};animation-delay:${(0.3 + far * 1.9).toFixed(1)}s"${i === 0 ? '' : ` transform="translate(${-TILE * i} 0)"`} d="${tile.d}"/>`,
      )
    }
  }

  return `<g id="z">${side.join('')}</g>`
}

const NAQSH = {
  css:
    '.l{fill:none;stroke:#a87a25;stroke-width:1.5;stroke-dasharray:1.02 3;animation:pen 3.2s cubic-bezier(.4,.1,.3,1) backwards}' +
    '@keyframes pen{0%{stroke-dashoffset:1.04;opacity:0}4%{opacity:1}to{stroke-dashoffset:0}}',
  dark: '.l{stroke:#dcb75f}',
  defs: frieze(),
}

/** الإفريز لاصق في طرفي النافذة، فأي طرف مكشوف يبان. وكل طرف يوقف عند نص النافذة، عشان ما يتراكبون في الضيقة. */
export const FRIEZE =
  '<svg width="50%" height="100%"><g class="c"><use href="#z" transform="translate(-20 6) scale(-1 1)"/></g></svg>' +
  '<svg x="50%" width="50%" height="100%"><svg x="100%" overflow="visible"><g class="c"><use href="#z" transform="translate(20 6)"/></g></svg></svg>'

/* ───────────── ضوء: شمس من شباك منقوش، وفتحته توصل للآية ───────────── */

const DAW = {
  css:
    '.v{animation:come 3.5s ease-out 6.2s backwards}@keyframes come{from{opacity:0}}' + // بعد ما الفتحة تحيط بها كلها (build/check_light.py)
    '.s{fill:#e0a03a}.a{fill-opacity:.09}.s0{fill-opacity:.3}.s1{fill-opacity:.14}.s2{fill-opacity:.05}.s3{fill-opacity:.02}' +
    '.sun{transform:skewX(-5deg);animation:sun 30s cubic-bezier(.12,.8,.2,1) backwards}' +
    '@keyframes sun{0%{transform:translate(-1700px,-300px) skewX(-26deg);opacity:0}6%{opacity:.7}66%{opacity:1}76%{opacity:.45}88%{opacity:1}to{transform:skewX(-5deg);opacity:1}}',
  dark: '.s{fill:#e9b456}.a{fill-opacity:.08}.s0{fill-opacity:.34}.s1{fill-opacity:.14}.s2{fill-opacity:.05}.s3{fill-opacity:.02}',
  defs: `<g id="n" class="sun"><path class="s a" d="${PATTERN.arch}"/>${PATTERN.rings.map((d, i) => `<path class="s s${i}" d="${d}"/>`).join('')}</g>`,
}

export const ART: Record<Motion, { css: string; dark: string; defs: string }> = { rutab: RUTAB, naqsh: NAQSH, daw: DAW }

/** بعد أول رسالة: النقش والضوء يطلعون مكتملين، والآية تدخل بهدوء. الرطب يكمّل نزوله عادي. */
export const SETTLED = '.l,.sun{animation:none}.v{animation:come 2s ease-out backwards}@keyframes come{from{opacity:0}}'

/** بلا حركة: كل مشهد في شكله الأخير، والرطب بلا حبات نازلة. */
export const STILL = '*{animation:none!important}'

/** مربعات المعاينة في الصفحة: نفس الحركة بس أسرع، عشان تنشاف كلها وهو يختار. */
export const QUICK = '.sun{animation-duration:10s}.v{animation-duration:1.5s;animation-delay:2.2s}'
