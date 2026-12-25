import { expect, test } from 'claude-code/testing'

import { AYAT } from '../hooks/ayat'
import { ENGLISH } from '../hooks/english'
import { MOTIONS } from '../hooks/motions'
import { isSeason } from '../hooks/season'
import * as W from '../hooks/words'

const CHRISTMAS = new Date(2026, 11, 25, 12).getTime()
const SUMMER = new Date(2026, 6, 1, 12).getTime()

const backdrop = (scene: string, plugin = 'tawhid-khafif') =>
  ({ plugin: 'tawhid-khafif', component: 'Backdrop', props: { scene, plugin, glass: false } }) as const

const PANE = {
  plugin: 'tawhid-khafif',
  component: 'Pane',
  requestId: 'tawhid',
  props: {
    title: W.TITLE,
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

/** يحاكي التطبيق: الساعة والتخزين والثيم واللوحة، ويسجل اللي طلبه المود. */
function app(on: any, now: number, store: Record<string, unknown> = {}, isPlaced = true, talk: unknown = []) {
  const seen = { now, theme: [] as any[], scenes: () => seen.theme.map(one => one.backdrop.scene), opened: 0, log: [] as string[], toasts: [] as string[], store }
  on('session.messages', () => ({ value: talk }))
  on('ui.toast', (_: unknown, e: any) => {
    seen.toasts.push(e.text)
    return { value: undefined }
  })
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'tawhid' } }))
  on('clock.now', () => ({ value: seen.now }))
  on('store.get', (_: unknown, e: any) => ({ value: store[e.key] }))
  on('store.set', (_: unknown, e: any) => {
    store[e.key] = e.value
    return { value: undefined }
  })
  on('theme.set', (_: unknown, e: any) => {
    seen.theme.push(e)
    return { value: { isDrawn: true, requestId: 'backdrop' } }
  })
  on('ui.open', () => {
    seen.opened++
    seen.log.push('open')
    return { value: isPlaced ? { isPlaced } : { isPlaced, reason: 'no-surface' } }
  })
  on('ui.close', () => {
    seen.log.push('close')
    return { value: undefined }
  })
  return seen
}

const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const

test('الموسم من ١ ديسمبر إلى ٧ يناير وبس', () => {
  const at = (y: number, m: number, d: number, h = 0) => isSeason(new Date(y, m - 1, d, h).getTime())
  expect([at(2026, 11, 30, 23), at(2026, 12, 1), at(2026, 12, 25), at(2027, 1, 7, 23), at(2027, 1, 8)]).toEqual([
    false,
    true,
    true,
    true,
    false,
  ])
})

for (const [i, ayah] of AYAT.entries()) {
  test(`${ayah.id}: كاملة ورا المحادثة بالحركات الثلاث، والمحادثة الجاية تاخذ اللي بعدها`, async ($, on) => {
    const seen = app(on, CHRISTMAS, { next: i, greeted: true })
    await $.session.start(START)
    expect(seen.scenes()).toEqual([`${ayah.id}-${MOTIONS[0]}`])
    expect(seen.store.next).toBe((i + 1) % AYAT.length)

    for (const motion of MOTIONS) {
      for (const scene of [`${ayah.id}-${motion}`, `${ayah.id}-${motion}-settled`]) {
        for (const [surface, columns] of [['desktop', 60], ['desktop', 150], ['desktop', 360], ['mobile', 60]] as const) {
          const ui = await $.ui.mount({ ...backdrop(scene), surface, viewport: { columns, rows: 40, isFullscreen: true } })
          const svg = await ui.find({ type: 'Svg' })
          const source = String(svg?.props.source)
          expect(source).toContain(ayah.verse)
          expect(source).toContain('xMidYMid meet')
          expect(source.length < 110_000).toBe(true)
          expect(svg?.props.alt).toContain(ayah.alt)
          const english = ENGLISH?.verses[ayah.id]
          expect(source).toContain(english === undefined ? ayah.mark : english.markup)
          if (english !== undefined) expect(svg?.props.alt).toContain(english.text)
          await ui.unmount()
        }
      }
    }
  })
}

test('اللي اختارها الشخص تبقى في المحادثات الجاية، والاسم الغلط يرجع للافتراضية', async ($, on) => {
  const seen = app(on, CHRISTMAS, { next: 3, greeted: true, motion: 'daw' })
  await $.session.start(START)
  expect(seen.scenes()).toEqual(['ikhlas-daw'])
})

for (const next of [true, 'x', -1, 1.5, { toString: null }]) {
  test(`رقم آية تالف في التخزين (${JSON.stringify(next)}) يبدأ من الأولى وما يطيح`, async ($, on) => {
    const seen = app(on, CHRISTMAS, { next, greeted: true })
    await $.session.start(START)
    expect(seen.scenes()).toEqual([`${AYAT[0]?.id}-${MOTIONS[0]}`])
  })
}

test('لو التطبيق ما عطانا رسايل المحادثة، تطلع الإخلاص مو بداية المائدة', async ($, on) => {
  const seen = app(on, CHRISTMAS, { next: 0, greeted: true }, true, { deny: 'x' })
  await $.session.start(START)
  expect(seen.scenes()).toEqual([`ikhlas-${MOTIONS[0]}`])
})

test('إيقاف الحركة: ينحفظ، والآية كاملة، وتبديل الحركة ما يرجّعها، وزر ثاني يرجّعها', async ($, on) => {
  const seen = app(on, CHRISTMAS, { next: 2, greeted: true })
  await $.session.start(START)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'still' })
  expect(seen.store.still).toBe(true)
  expect(seen.scenes().at(-1)).toBe(`maryam30-${MOTIONS[0]}-still`)
  expect(seen.log).toEqual([])
  await ui.press({ key: 'daw' })
  expect(seen.scenes().at(-1)).toBe('maryam30-daw-still')
  await ui.press({ key: 'still' })
  expect(seen.store.still).toBe(false)
  expect(seen.scenes().at(-1)).toBe('maryam30-daw')
  await ui.unmount()

  for (const ayah of AYAT) {
    for (const motion of MOTIONS) {
      const drawn = await $.ui.mount({ ...backdrop(`${ayah.id}-${motion}-still`), surface: 'desktop', viewport: { columns: 150, rows: 40, isFullscreen: true } })
      const source = String((await drawn.find({ type: 'Svg' }))?.props.source)
      expect(source).toContain(ayah.verse)
      expect(source).toContain('*{animation:none!important}')
      await drawn.unmount()
    }
  }
})

test('اللي أوقف الحركة تبقى واقفة في المحادثات الجاية', async ($, on) => {
  const seen = app(on, CHRISTMAS, { next: 3, greeted: true, still: true })
  await $.session.start(START)
  expect(seen.scenes()).toEqual([`ikhlas-${MOTIONS[0]}-still`])
})

test('انتهى الموسم والمحادثة مفتوحة: ما نرسم ولا نلمس الثيم بعدها', async ($, on) => {
  const seen = app(on, new Date(2027, 0, 7, 23).getTime(), { next: 0, greeted: true })
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
  await $.session.start(START)
  expect(seen.theme.length).toBe(1)

  seen.now = new Date(2027, 0, 8, 0, 1).getTime()
  await $.prompt.submit({ text: 'السلام عليكم', wait: false, origin: { kind: 'composer' } })
  const ui = await $.ui.mount({ ...backdrop(`${AYAT[0]?.id}-${MOTIONS[0]}`), surface: 'desktop' })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()

  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await pane.press({ key: 'naqsh' })
  await pane.press({ key: 'still' })
  await pane.unmount()
  expect(seen.theme.length).toBe(1)
  expect(seen.toasts).toEqual([W.SAVED])
})

test('اسم حركة غلط في التخزين يرجع للافتراضية', async ($, on) => {
  const seen = app(on, CHRISTMAS, { next: 3, greeted: true, motion: 'x' })
  await $.session.start(START)
  expect(seen.scenes()).toEqual([`ikhlas-${MOTIONS[0]}`])
})

test('الاختيار من الصفحة: كل حركة تتبدل على طول وتنحفظ والصفحة تنقفل', async ($, on) => {
  const seen = app(on, CHRISTMAS, { next: 2 })
  await $.session.start(START)
  for (const motion of [...MOTIONS].reverse()) {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    await ui.press({ key: motion })
    expect(seen.scenes().at(-1)).toBe(`maryam30-${motion}`)
    expect(seen.store.motion).toBe(motion)
    expect(seen.log.at(-1)).toBe('close')
    expect(seen.toasts.at(-1)).toBe(W.CHANGED)
    await ui.unmount()

    // المختارة وحدها عليها علامة.
    const again = await $.ui.mount({ ...PANE, surface: 'desktop' })
    expect((await again.find({ type: 'Button', key: motion }))?.props.label).toContain(W.PICKED)
    for (const other of MOTIONS.filter(one => one !== motion)) {
      expect((await again.find({ type: 'Button', key: other }))?.props.label).toBe(W.NAMES[other])
    }
    await again.unmount()
  }
  // اللي اختار من الصفحة ما يحتاج سطر الترحيب.
  expect(seen.store.greeted).toBe(true)
})

test('زر «تم» يقفل الصفحة ويقول كيف تبان الآية', async ($, on) => {
  const seen = app(on, CHRISTMAS, { next: 2, greeted: true })
  await $.session.start(START)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'close' })
  await ui.unmount()
  expect(seen.log).toEqual(['close'])
  expect(seen.toasts).toEqual([W.SIDE_PANEL])
})

test('زر «تم» برّا الموسم بلا تنبيه، لأن ما فيه آية', async ($, on) => {
  const seen = app(on, SUMMER, { greeted: true })
  await $.session.start(START)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'close' })
  await ui.unmount()
  expect(seen.toasts).toEqual([])
})

test('الاختيار برّا الموسم ينحفظ وما يلمس الثيم', async ($, on) => {
  const seen = app(on, SUMMER, { greeted: true })
  await $.session.start(START)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'naqsh' })
  await ui.unmount()
  expect(seen.theme.length).toBe(0)
  expect(seen.store.motion).toBe('naqsh')
  expect(seen.toasts).toEqual([W.SAVED])
})

for (const [i, ayah] of AYAT.entries()) {
  const isOpening = ayah.alt.includes('كَفَرَ')
  test(`${ayah.id}: ${isOpening ? 'تتبدل بالإخلاص بعد أول رسالة' : 'تبقى بعد أول رسالة'}، والرسالة توصل زي ما هي`, async ($, on) => {
    const seen = app(on, CHRISTMAS, { next: i, greeted: true, motion: 'naqsh' })
    const sent: string[] = []
    on('prompt.submit', (_: unknown, e: any) => {
      sent.push(e.text)
      return { text: e.text }
    })
    await $.session.start(START)
    await $.prompt.submit({ text: 'السلام عليكم', wait: false, origin: { kind: 'composer' } })
    await $.prompt.submit({ text: 'ثانية', wait: false, origin: { kind: 'composer' } })
    expect(sent).toEqual(['السلام عليكم', 'ثانية'])
    expect(seen.scenes()).toEqual(isOpening ? [`${ayah.id}-naqsh`, 'ikhlas-naqsh-settled'] : [`${ayah.id}-naqsh`])
  })

  test(`${ayah.id}: محادثة قديمة فيها كلام ${isOpening ? 'تاخذ الإخلاص' : 'تاخذها عادي'}`, async ($, on) => {
    const seen = app(on, CHRISTMAS, { next: i, greeted: true }, true, [{ type: 'user' }])
    await $.session.start(START)
    expect(seen.scenes()).toEqual([`${isOpening ? 'ikhlas' : ayah.id}-${MOTIONS[0]}`])
  })
}

test('برّا الموسم ما نلمس الثيم ولا نرسم شي', async ($, on) => {
  const seen = app(on, SUMMER, { greeted: true })
  await $.session.start(START)
  expect(seen.theme.length).toBe(0)
  expect(seen.store.next).toBe(undefined)
  expect(seen.opened).toBe(0)
})

test('خلفية مود ثاني ما نرسم عليها', async ($, on) => {
  app(on, CHRISTMAS, { greeted: true })
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  await $.session.start(START)
  const ui = await $.ui.mount({ ...backdrop(`maida73-${MOTIONS[0]}`, 'other'), surface: 'desktop' })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()
})

const band = (hasSurvey = false) =>
  ({
    plugin: 'tawhid-khafif',
    component: 'AbovePrompt',
    props: { hasSurvey, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 72, scroll: { offset: 0, bodyRows: 20 }, view: {} },
  }) as const

for (const key of ['open', 'dismiss'] as const) {
  test(`سطر الترحيب أول مرة بس، ويروح بعد ${key}`, async ($, on) => {
    const seen = app(on, CHRISTMAS)
    on('ui.render', ($: any, e: any) => {
      const { Text } = $.ui.resolve(e)
      return <Text>engine</Text>
    })
    await $.session.start(START)

    for (const [surface, survey] of [['terminal', false], ['vscode', false], ['desktop', true]] as const) {
      const ui = await $.ui.mount({ ...band(survey), surface })
      expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
      await ui.unmount()
    }

    const ui = await $.ui.mount({ ...band(), surface: 'desktop' })
    expect((await ui.find({ type: 'Text' }))?.text).toBe(W.INVITE)
    expect(seen.opened).toBe(0)
    await ui.press({ key })
    // تنقفل قبل ما تنفتح، عشان تطلع حتى لو كانت مفتوحة ومخفية.
    expect(seen.log).toEqual(key === 'open' ? ['close', 'open'] : [])
    expect(seen.store.greeted).toBe(true)
    expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
    await ui.unmount()
  })
}

test('لو الصفحة ما طلعت، سطر الترحيب يبقى', async ($, on) => {
  const seen = app(on, CHRISTMAS, {}, false)
  await $.session.start(START)
  const ui = await $.ui.mount({ ...band(), surface: 'desktop' })
  await ui.press({ key: 'open' })
  expect(seen.opened).toBe(1)
  expect(seen.store.greeted).toBe(undefined)
  expect((await ui.find({ type: 'Text' }))?.text).toBe(W.INVITE)
  await ui.unmount()
})

test('الأبيات في نسخة العرب بس، بشطريها ومصدرها', async $ => {
  expect(W.POEM === null).toBe(W.DIR === 'ltr')
  if (W.POEM === null) return

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  for (const text of [W.POEM.title, W.POEM.source, ...W.POEM.lines.flat()]) {
    expect((await ui.find({ type: 'Text', text }))?.text).toBe(text)
  }
  await ui.unmount()
})

test('صفحة الترحيب فيها كل آية ومعناها ورابطها، وزر السؤال ما يرسل شي', async ($, on) => {
  let filled = ''
  let closed = 0
  on('prompt.fill', (_: unknown, e: any) => {
    filled = e.text
    return { isFilled: true }
  })
  on('ui.close', () => {
    closed++
    return { value: undefined }
  })
  expect(W.MEANINGS.map(one => one.id).sort()).toEqual(AYAT.map(one => one.id).sort())

  for (const surface of ['desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    for (const meaning of W.MEANINGS) {
      expect((await ui.find({ type: 'Text', text: meaning.quote }))?.text).toBe(meaning.quote)
    }
    await ui.press({ key: 'ask' })
    expect(filled).toBe(W.ASK)
    expect((await ui.find({ type: 'Text', text: W.INTRO[0] }))?.text).toBe(W.INTRO[0])
    await ui.press({ key: 'close' })
    await ui.unmount()
  }
  // «اسأل أكثر» يقفل الصفحة كمان، عشان خانة الكتابة تبان.
  expect(closed).toBe(6)

  const terminal = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await terminal.find({ type: 'Text' }))?.text).toContain('desktop app')
  await terminal.unmount()
})
