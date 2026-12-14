import { describe, expect, test } from 'vitest'
import seedQuestions from '../data/seedQuestions'
import { getCatalogTracksForGrade } from '../data/subjectCatalog'
import { displayLevel, displaySubject, displayTitle, groupSubjectTracks, primarySubject, topicTiles, TOPIC_MERGES } from './topicDisplay'

const GRADE = 'grade-8'
const tracks = getCatalogTracksForGrade(GRADE)
const tilesOf = subject => topicTiles({ grade: GRADE, subject, tracks, questions: seedQuestions })

describe('איחוד נושאים בתצוגה', () => {
  test('שם התצוגה של נושא מאוחד, בלי לשנות קטגוריות אחרות', () => {
    expect(displaySubject(GRADE, 'תנך חדש')).toBe('תנ"ך')
    expect(displaySubject(GRADE, 'תנ"ך')).toBe('תנ"ך')
    expect(displaySubject('grade-12', 'אינטליגנציה כללית חדש')).toBe('אינטליגנציה כללית חדש')
    expect(displayTitle(GRADE, 'תנך חדש', 'מתי')).toBe('תנ"ך | מתי')
  })

  test('השלמת סדרות מוצגת בשם השלמת צורות, בלי לשנות את שם הנושא בנתונים', () => {
    expect(displaySubject(GRADE, 'השלמת סדרות')).toBe('השלמת צורות')
    expect(displayTitle('grade-12', 'השלמת סדרות', null)).toBe('השלמת צורות')
    expect(displaySubject(GRADE, 'מתמטיקה: סדרות מספרים')).toBe('מתמטיקה: סדרות מספרים')
  })

  test('שאלות ישנות בלי תת-נושא מקבלות כותרת, בלי להתנגש בתת-נושא קיים', () => {
    expect(displayLevel(GRADE, 'תנ"ך', null)).toBe('שאלות כלליות נוספות')
    expect(displayLevel(GRADE, 'דינים', null)).toBe('שאלות כלליות')
    expect(displayLevel(GRADE, 'מתמטיקה: סדרות מספרים', null)).toBe(null)
    expect(displayLevel('grade-12', 'דינים', null)).toBe(null)
  })

  test('כל שאלה של נושא מאוחד נמצאת בדיוק במשבצת אחת, עם הנושא המקורי שלה', () => {
    for (const [primary, old] of Object.entries(TOPIC_MERGES)) {
      const tiles = tilesOf(primary)
      expect(new Set(tiles.map(tile => tile.label)).size, primary).toBe(tiles.length)
      const mine = seedQuestions.filter(question => question.grade === GRADE
        && (question.subject === primary || question.subject === old) && question.activityType === 'practice')
      for (const question of mine) {
        const matches = tiles.filter(tile => tile.subject === question.subject && (tile.level || null) === (question.level || null))
        expect(matches.length, `${primary} ← ${question.id}`).toBe(1)
      }
    }
  })

  test('נושא ישן בלי שאלות לא מוסיף משבצת ריקה', () => {
    const only = topicTiles({ grade: GRADE, subject: 'שבת חדש', tracks, questions: seedQuestions.filter(question => question.subject !== 'שבת') })
    expect(only.every(tile => tile.subject === 'שבת חדש')).toBe(true)
  })

  test('מנושא ישן חוזרים למסך של הנושא המאוחד', () => {
    expect(primarySubject(GRADE, 'תנ"ך', tracks)).toBe('תנך חדש')
    expect(primarySubject(GRADE, 'תנ"ך', [{ subject: 'תנ"ך' }])).toBe('תנ"ך')
    expect(primarySubject(GRADE, 'השלמת סדרות', tracks)).toBe('השלמת סדרות')
  })

  test('חלוקת מסך הנושאים: יהדות ואינטליגנציה כללית, בלי כפילויות ובלי נושא שנעלם', () => {
    const groups = groupSubjectTracks([{ subject: 'מבחן כללי' }, ...tracks, { subject: 'נושא שנוסף בניהול' }])
    // המבחן המסכם בתחתית, אחרי כל הנושאים
    expect(groups.map(group => group.title)).toEqual(['יהדות', 'אינטליגנציה כללית', 'נושאים נוספים', 'מבחן מסכם'])
    expect(groups[0].sections[0].items.map(card => card.title)).toEqual(
      ['תנ"ך', 'דינים', 'פרקי אבות', 'מעגל השנה', 'שבת', 'תפילה וברכות', 'אינטליגנציה יהודית'],
    )
    // אינטליגנציה כללית והשלמת צורות בראש הקבוצה, מעל שפה ומתמטיקה
    expect(groups[1].sections.map(section => section.title)).toEqual([null, 'שפה', 'מתמטיקה'])
    expect(groups[1].sections[0].items.map(card => card.title)).toEqual(['אינטליגנציה כללית', 'השלמת צורות'])
    expect(groups[1].sections[2].items.map(card => card.title)).toEqual(['מתמטיקה: סדרות מספרים', 'מתמטיקה: שאלות מילוליות'])
    const cards = groups.flatMap(group => group.sections.flatMap(section => section.items))
    expect(new Set(cards.map(card => card.title)).size).toBe(cards.length)
    expect(cards.map(card => card.title)).toContain('נושא שנוסף בניהול')
    expect(cards.some(card => card.title.endsWith(' חדש'))).toBe(false)
  })
})
