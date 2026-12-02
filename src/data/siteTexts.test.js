import { describe, expect, test } from 'vitest'
import { GRADES, getActivityLabel } from './learningTracks'
import { GENERAL_SECTIONS, GROUP_TITLES } from '../utils/topicDisplay'
import { MAX_TEXT_LENGTH, splitTemplate } from '../utils/siteTexts'
import { SCREEN_LABELS, screenOf, TEXTS } from './siteTexts'

const ids = Object.keys(TEXTS)

describe('מאגר הטקסטים הניתנים לעריכה', () => {
  test('כל מזהה בנוי ממקטעים מופרדים בנקודה, והמקטע הראשון הוא מסך מוכר', () => {
    for (const id of ids) {
      expect(id, id).toMatch(/^[a-z]+(\.[A-Za-z0-9-]+)+$/)
      expect(Object.keys(SCREEN_LABELS), id).toContain(id.split('.')[0])
    }
  })

  test('כל נוסח הוא טקסט פשוט באורך תקין, בלי HTML ובלי סוגריים מסולסלים שאינם משתנה', () => {
    for (const id of ids) {
      const text = TEXTS[id]
      expect(text.length, id).toBeGreaterThan(0)
      expect(text.length, id).toBeLessThanOrEqual(MAX_TEXT_LENGTH)
      expect(text, id).not.toMatch(/[<>]/)
      const withoutSlots = splitTemplate(text).filter(part => part.type === 'text').map(part => part.value).join('')
      expect(withoutSlots, id).not.toMatch(/[{}]/)
      expect(text, id).toBe(text.trim())
    }
  })

  test('נוסחי הקטגוריות, הפעילויות והקבוצות נלקחים מהנתונים הקיימים', () => {
    for (const grade of GRADES) {
      expect(TEXTS[`grade.${grade.value}.label`]).toBe(grade.label)
      expect(TEXTS[`grade.${grade.value}.description`]).toBe(grade.description)
    }
    expect(TEXTS['activity.practice']).toBe(getActivityLabel('practice'))
    expect(TEXTS['activity.exam']).toBe(getActivityLabel('exam'))
    for (const [key, title] of Object.entries(GROUP_TITLES)) expect(TEXTS[`subject.group.${key}`]).toBe(title)
    for (const section of GENERAL_SECTIONS.filter(item => item.title)) {
      expect(TEXTS[`subject.section.${section.key}`]).toBe(section.title)
    }
  })

  test('המשתנים בנוסחים הם אלה שהמסכים מעבירים', () => {
    expect(splitTemplate(TEXTS['age.resume.progress']).filter(part => part.type === 'slot').map(part => part.name)).toEqual(['done', 'total'])
    expect(splitTemplate(TEXTS['auth.terms']).filter(part => part.type === 'slot').map(part => part.name)).toEqual(['terms', 'privacy'])
    expect(splitTemplate(TEXTS['track.restart']).filter(part => part.type === 'slot').map(part => part.name)).toEqual(['activity'])
    expect(splitTemplate(TEXTS['auth.username.preview']).filter(part => part.type === 'slot').map(part => part.name)).toEqual(['username'])
  })

  test('נוסחים מרכזיים זהים לטקסט שהיה במסכים', () => {
    expect(TEXTS['age.offline.question']).toBe('אין אצלכם אינטרנט במחשב?')
    expect(TEXTS['header.nav.home']).toBe('דף הבית')
    expect(TEXTS['auth.submit.register']).toBe('יצירת חשבון והתחלה')
  })

  test('שם המסך של מזהה', () => {
    expect(screenOf('age.title')).toBe(SCREEN_LABELS.age)
    expect(screenOf('grade.grade-8.label')).toBe(SCREEN_LABELS.grade)
  })
})
