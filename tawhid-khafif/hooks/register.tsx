import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { AYAT, REMINDER } from './ayat'
import type { Ayah } from './ayat'
import { backdrop, preview, verse } from './drawing'
import { ENGLISH } from './english'
import { MOTIONS, isMotion } from './motions'
import type { Motion } from './motions'
import { isSeason } from './season'
import * as W from './words'

const WHICH = atom({ plugin: 'tawhid-khafif', key: 'which' } as const, null)
const IS_NEW = atom({ plugin: 'tawhid-khafif', key: 'isNew' } as const, false)

const MOTION = atom({ plugin: 'tawhid-khafif', key: 'motion' } as const, MOTIONS[0])
const IS_STILL = atom({ plugin: 'tawhid-khafif', key: 'isStill' } as const, false)

const PANE = 'tawhid'

/** بداية السطر: يمين للعربي ويسار للإنجليزي. */
const ROW = W.DIR === 'rtl' ? 'row-reverse' : 'row'
const START = W.DIR === 'rtl' ? 'flex-end' : 'flex-start'

/** عرض مربع المعاينة الواحد بالبكسل. */
const CARD = 176

/**
 * التطبيق يعطينا العرض بالأعمدة مو بالبكسل. انقاس في تطبيق الكمبيوتر: ٥١ عمود = ٤٦٦، ٦٦ = ٥٧٩، ١٢٠ = ٩٦١، ١٥٠ = ١١٩٢.
 * `near` أقرب خط لهالأرقام من تحت، و`safe` يبقى أقل من العرض الحقيقي حتى مع خط أصغر، وهو اللي يضمن إن الآية ما تنقص.
 */
const COLUMN = 6.5
const chatOf = (columns: number) => ({ near: columns * 7 + 105, safe: columns * COLUMN + 80 })

/** أكبر حجم للآية في صفحة الترحيب، وأعرض سطر فيها. */
const FONT = 30
const PAGE = 78
/** أقل عرض يكفي الشطرين جنب بعض. تحته كل الأبيات شطر تحت شطر، عشان ما ينكسر بيت لحاله. */
const BAYT = 420

const WIDEST = Math.max(...AYAT.map(ayah => verse(ayah, FONT).width))

/**
 * الآيتين اللي أولها «لقد كفر الذين قالوا»: لو غطت رسالة أول السطر يبقى القول المردود لحاله.
 * فتطلع في المحادثة الفاضية بس، وأول ما يبدأ الكلام تحل محلها سورة الإخلاص.
 */
const OPENING = ['maida73', 'maida72']
const IKHLAS = AYAT.findIndex(ayah => ayah.id === 'ikhlas')

/** اسم المشهد فيه كل شي يغيّره، لأن التطبيق ما يعيد الرسم إلا لو تغيّر الاسم. */
const sceneOf = (ayah: Ayah, motion: Motion, state?: 'settled' | 'still') => [ayah.id, motion, ...(state === undefined ? [] : [state])].join('-')

function lookOf(scene: string): { ayah: Ayah; motion: Motion; isSettled: boolean; isStill: boolean } | undefined {
  const [id, motion, state] = scene.split('-')
  const ayah = AYAT.find(one => one.id === id)

  return ayah === undefined || !isMotion(motion) ? undefined : { ayah, motion, isSettled: state === 'settled', isStill: state === 'still' }
}

/** glass: false يخلي كل لوحات التطبيق بلونها الأصلي. */
async function paint($: EngineInterface, ayah: Ayah, isSettled = false): Promise<void> {
  const state = (await read($, IS_STILL)) ? 'still' : isSettled ? 'settled' : undefined
  await $.theme.set({ backdrop: { scene: sceneOf(ayah, await read($, MOTION), state), glass: false } })
}

/** آية هذي المحادثة، أو undefined لو ما فيه آية أو انتهى الموسم وهي مفتوحة. */
async function current($: EngineInterface): Promise<Ayah | undefined> {
  const which = await read($, WHICH)

  return which === null || !isSeason(await $.clock.now()) ? undefined : AYAT[which]
}

/** محادثة قديمة انفتحت من جديد: فيها رسايل من قبل. ولو التطبيق ما عطانا الجواب نعتبر فيها، عشان ما تنغطى بداية الآية. */
async function hasTalk($: EngineInterface): Promise<boolean> {
  const rows = await $.session.messages({ last: 1 })

  return !Array.isArray(rows) || rows.length > 0
}

/** آية وحدة لكل محادثة، والمحادثة الجاية تاخذ اللي بعدها. */
async function choose($: EngineInterface): Promise<Ayah | undefined> {
  const chosen = await read($, WHICH)
  let which = chosen
  if (which === null) {
    const stored = await $.store.get('next')
    which = typeof stored === 'number' && Number.isSafeInteger(stored) && stored >= 0 ? stored % AYAT.length : 0
    await $.store.set('next', (which + 1) % AYAT.length)
  }
  if (OPENING.includes(AYAT[which]?.id ?? '') && (await hasTalk($))) which = IKHLAS
  if (which !== chosen) await update($, WHICH, () => which)

  return AYAT[which]
}

/** سطر الترحيب يبقى لين الشخص يفتحه أو يقفله، وبعدها ما يرجع. */
async function greeted($: EngineInterface): Promise<void> {
  await $.store.set('greeted', true)
  await update($, IS_NEW, () => false)
}

/**
 * الصفحة بعرض النافذة كلها، ولما تنقفل ترجع المحادثة زي ما كانت. ترجّع هل طلعت قدام الشخص.
 * نقفلها أول: لو كانت مفتوحة واللوحة الجانبية مخفية، الفتح لحاله يغيّر عنوانها بس وما تطلع.
 */
async function show($: EngineInterface): Promise<boolean> {
  await $.ui.close({ id: PANE })
  const { isPlaced } = await $.ui.open({ id: PANE, title: W.TITLE, placement: 'full', closeOnEscape: true })

  return isPlaced
}

/**
 * يبدّل الحركة على طول ويقفل الصفحة، عشان يشوفها من أولها ورا محادثته.
 * اللوحة الجانبية تبقى مفتوحة بعدها وما نقدر نقفلها، فالتنبيه يقول له يقفلها لو ما شاف الآية.
 */
async function pick($: EngineInterface, motion: Motion): Promise<void> {
  await $.store.set('motion', motion)
  await update($, MOTION, () => motion)
  const ayah = await current($)
  if (ayah !== undefined) await paint($, ayah)
  await $.ui.close({ id: PANE })
  if (await read($, IS_NEW)) await greeted($)
  $.ui.toast(ayah === undefined ? W.SAVED : W.CHANGED)
}

/** يوقف الحركة أو يرجّعها، والصفحة تبقى مفتوحة: مربعات الاختيار نفسها توقف قدامه. */
async function setStill($: EngineInterface, isStill: boolean): Promise<void> {
  await $.store.set('still', isStill)
  await update($, IS_STILL, () => isStill)
  const ayah = await current($)
  if (ayah !== undefined) await paint($, ayah)
}

/** اللوحة الجانبية تبقى مفتوحة بعد الصفحة وتضيّق المحادثة، فنقول له كيف تبان الآية. */
async function hint($: EngineInterface): Promise<void> {
  if ((await current($)) !== undefined) $.ui.toast(W.SIDE_PANEL)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'tawhid', description: W.COMMAND })
    const stored = await $.store.get('motion')
    if (isMotion(stored)) await update($, MOTION, () => stored)
    if ((await $.store.get('still')) === true) await update($, IS_STILL, () => true)

    // برّا الموسم ما نلمس الثيم أبدًا، عشان ما نمسح ثيم ثاني عند الشخص.
    if (isSeason(await $.clock.now())) {
      const ayah = await choose($)
      if (ayah !== undefined) await paint($, ayah)
    }

    if ((await $.store.get('greeted')) !== true) await update($, IS_NEW, () => true)

    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    const which = await read($, WHICH)
    const ikhlas = AYAT[IKHLAS]
    if (e.isMeta !== true && which !== null) {
      if (!isSeason(await $.clock.now())) {
        // انتهى الموسم والمحادثة مفتوحة: نطلب الرسم من جديد، وBackdrop تحت ما يرسم شي.
        $.ui.invalidate('ui.render')
      } else if (ikhlas !== undefined && OPENING.includes(AYAT[which]?.id ?? '')) {
        await paint($, ikhlas, true)
        await update($, WHICH, () => IKHLAS)
      }
    }

    return next(e)
  })

  // قفلها بـEsc أو بعلامة القفل.
  on('ui.close', async ($, e, next) => {
    const result = await next(e)
    if (e.id === PANE && e.origin.kind === 'person') await hint($)

    return result
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    const look = lookOf(e.props.scene)
    if (look === undefined || e.props.plugin !== $.plugin.name) return next(e)
    if (e.surface !== 'desktop' && e.surface !== 'mobile') return next(e)
    if (!isSeason(await $.clock.now())) return next(e)

    const { Svg } = $.ui.resolve(e)
    // التطبيق يعيد السؤال كل ما تغيّر عرض المحادثة.
    const chat = e.surface === 'mobile' ? undefined : chatOf(e.viewport?.columns ?? 0)

    const { ayah } = look
    const english = ENGLISH?.verses[ayah.id]?.text

    return <Svg source={backdrop(ayah, look, chat)} alt={[`${ayah.alt} (${ayah.ref})`, english].filter(Boolean).join(' ')} />
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') return next(e)
    if (e.props.hasSurvey || !(await read($, IS_NEW))) return next(e)

    const { Box, Button, Text } = $.ui.resolve(e)
    const open = async () => {
      if (await show($)) await greeted($)
    }

    return (
      <Box flexDirection={ROW} alignItems="center" justifyContent="space-between" gap="md" width="100%">
        <Text dir={W.DIR}>{W.INVITE}</Text>
        <Box flexDirection={ROW} alignItems="center" gap="sm">
          <Button key="open" variant="primary" onPress={open}>
            {W.OPEN}
          </Button>
          <Button key="dismiss" role="dismiss" label={W.DISMISS} onPress={() => greeted($)} />
        </Box>
      </Box>
    )
  })

  on('command.run', { command: 'tawhid' }, async $ => {
    return { text: (await show($)) ? W.OPENED : W.NOT_OPENED }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const close = () => $.ui.close({ id: PANE })
    const done = async () => {
      await close()
      await hint($)
    }
    const ask = async () => {
      await close()
      await $.prompt.fill({ text: W.ASK })
    }

    // الـterminal ما يرسم الخط ويقلب العربي، فنعطيه روابط الآيات بدل نصها.
    if (e.surface === 'terminal') {
      const { Box, Button, Link, Text } = $.ui.resolve(e)

      return (
        <Box flexDirection="column">
          <Text>The theme shows in the Claude desktop app (Code tab). Read the verses here:</Text>
          {W.MEANINGS.map(meaning => (
            <Link href={AYAT.find(ayah => ayah.id === meaning.id)?.url ?? 'https://quran.com'} />
          ))}
          <Button key="close" onPress={close}>
            Close
          </Button>
        </Box>
      )
    }

    const { Box, Button, Link, Svg, Text } = $.ui.resolve(e)
    // كل الآيات بنفس حجم الخط، والأعرض هي اللي تحدده.
    const columns = Math.min(e.props.bodyColumns, PAGE)
    const room = Math.max(160, columns * COLUMN - 24)
    const fontSize = FONT * Math.min(1, room / WIDEST)

    const isWide = room >= BAYT

    const chosen = await read($, MOTION)
    const isStill = await read($, IS_STILL)
    const shown = AYAT[IKHLAS] ?? REMINDER // أقصر آية، فتبان كاملة في المربع الصغير مع كل حركة
    const reminder = verse(REMINDER, fontSize)

    return (
      <Box flexDirection="column" alignItems="center" width="100%">
        <Box flexDirection="column" alignItems={START} width={columns} gap="xl" padding="md">
          <Box flexDirection="column" alignItems={START} width="100%" gap="sm">
            <Text size="title" weight="semibold" dir={W.DIR}>
              {W.PICK}
            </Text>
            <Box flexDirection={ROW} flexWrap="wrap" gap="md">
              {MOTIONS.map(motion => {
                const drawing = preview(shown, motion, CARD, isStill)
                const isChosen = motion === chosen
                const name = W.NAMES[motion]

                return (
                  <Button key={motion} plain label={isChosen ? `${name} (${W.PICKED})` : name} onPress={() => pick($, motion)}>
                    <Box flexDirection="column" alignItems="center" gap="xs" padding="xs" borderStyle="round" borderColor={isChosen ? 'claude' : 'promptBorder'}>
                      <Svg source={drawing.source} alt={name} width={drawing.width} height={drawing.height} />
                      <Text weight={isChosen ? 'semibold' : 'regular'}>{isChosen ? `${name} ✓` : name}</Text>
                    </Box>
                  </Button>
                )
              })}
            </Box>
            <Text dimColor dir={W.DIR}>
              {W.PICK_HINT} <Text dir="ltr">/tawhid</Text>
            </Text>
            <Button key="still" onPress={() => setStill($, !isStill)}>
              {isStill ? W.MOVE : W.STOP}
            </Button>
          </Box>
          <Box flexDirection="column" alignItems={START} width="100%" gap="sm">
            <Text size="title" weight="semibold" dir={W.DIR}>
              {W.TITLE}
            </Text>
            <Svg source={reminder.source} alt={REMINDER.alt} width={reminder.width} height={reminder.height} />
            {W.REMINDER_MEANING === null ? null : <Text dir={W.DIR}>{W.REMINDER_MEANING}</Text>}
            <Link href={REMINDER.url} label={W.REMINDER_REF} />
            {W.INTRO.map((line, i) => (
              <Text key={`intro${i}`} dir={W.DIR}>
                {line}
              </Text>
            ))}
          </Box>
          <Text size="title" weight="semibold" dir={W.DIR}>
            {W.VERSES}
          </Text>
          {W.MEANINGS.map(meaning => {
            const ayah = AYAT.find(one => one.id === meaning.id)
            if (ayah === undefined) return null
            const drawing = verse(ayah, fontSize)
            const english = ENGLISH?.verses[ayah.id]?.text

            return (
              <Box key={meaning.id} flexDirection="column" alignItems={START} width="100%" gap="sm">
                <Svg source={drawing.source} alt={ayah.alt} width={drawing.width} height={drawing.height} />
                {english === undefined ? null : <Text dir={W.DIR}>{english}</Text>}
                <Link href={ayah.url} label={W.REFS[ayah.id] ?? ayah.ref} />
                <Text dir={W.DIR}>{meaning.quote}</Text>
              </Box>
            )
          })}
          {W.POEM === null ? null : (
            <Box flexDirection="column" alignItems={START} width="100%" gap="sm">
              <Text size="title" weight="semibold" dir={W.DIR}>
                {W.POEM.title}
              </Text>
              {W.POEM.lines.map(([first, second], i) => (
                <Box key={`bayt${i}`} flexDirection={isWide ? ROW : 'column'} alignItems={isWide ? 'center' : START} columnGap="xl" width="100%">
                  <Text size="heading" dir={W.DIR}>
                    {first}
                  </Text>
                  <Text size="heading" dir={W.DIR}>
                    {second}
                  </Text>
                </Box>
              ))}
              <Text dir={W.DIR}>{W.POEM.source}</Text>
              <Link href={W.POEM.url} label={W.POEM.link} />
            </Box>
          )}
          <Box flexDirection="column" alignItems={START} width="100%" gap="sm">
            {W.NOTES.map((line, i) => (
              <Text key={`note${i}`} dimColor dir={W.DIR}>
                {line}
              </Text>
            ))}
          </Box>
          <Box flexDirection={ROW} gap="sm">
            <Button key="close" variant="primary" onPress={done}>
              {W.DONE}
            </Button>
            <Button key="ask" onPress={ask}>
              {W.ASK_LABEL}
            </Button>
          </Box>
        </Box>
      </Box>
    )
  })
}
