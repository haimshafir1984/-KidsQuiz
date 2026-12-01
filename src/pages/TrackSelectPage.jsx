import { Navigate, useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { GENERAL_EXAM_SUBJECT, getActivityLabel, SUBJECT_TONES } from '../data/learningTracks'
import { displaySubject, primarySubject, topicTiles } from '../utils/topicDisplay'

export default function TrackSelectPage() {
  const navigate = useNavigate()
  const {
    selectedGrade,
    selectedSubject,
    selectedLevel,
    setSelectedLevel,
    prepareQuiz,
    getSavedQuizProgress,
    clearQuizProgress,
    beginHollandQuestionnaire,
    trackCatalog,
    placedQuestions,
    userResults,
  } = useApp()

  if (!selectedGrade || !selectedSubject) {
    return <Navigate to="/subject" replace />
  }

  const gradeTracks = trackCatalog[selectedGrade] || []
  // מנושא ישן שאוחד (למשל אחרי תרגול שלו) חוזרים למסך הנושא המאוחד
  const shownSubject = primarySubject(selectedGrade, selectedSubject, gradeTracks)
  const track = gradeTracks.find(item => item.subject === shownSubject)

  if (!track) {
    return <Navigate to="/subject" replace />
  }

  const isHolland = selectedSubject === 'שאלון הולנד'
  const isGeneralExam = selectedSubject === GENERAL_EXAM_SUBJECT
  const styling = SUBJECT_TONES[selectedSubject] || {
    tone: 'bg-slate-100 text-slate-700',
    hover: 'hover:border-slate-300',
    emoji: '📚',
  }
  const tiles = topicTiles({ grade: selectedGrade, subject: shownSubject, tracks: gradeTracks, questions: placedQuestions || [] })
  const hasLevels = tiles.length > 0
  // כשיש רק תרגול (בלי מבחן), לחיצה על רמה או תת-נושא מתחילה ישר, בלי צעד נוסף
  const levelsStartDirectly = !isHolland && !isGeneralExam && hasLevels && track.activities.length === 1 && track.activities[0] === 'practice'
  const options = hasLevels ? tiles : [{ key: 'none', label: 'ללא רמה', subject: selectedSubject, level: null }]
  const activeTile = options.find(tile => tile.subject === selectedSubject && tile.level === selectedLevel) || options[0]
  const normalizedLevel = activeTile.level
  const activeSubject = activeTile.subject

  // נתוני המשבצות בטלפון: כמה שאלות בכל תת-נושא ומה כבר תורגל (אותו כלל כמו במסך הסיכום)
  const levelCount = tile => new Set(
    (placedQuestions || [])
      .filter(question => question.grade === selectedGrade && question.subject === tile.subject
        && (question.level || null) === tile.level && question.activityType === 'practice')
      .map(question => question.id),
  ).size
  const isTileDone = tile => (userResults || []).some(result => {
    const resultGrade = result.age || result.grade
    return result.subject === tile.subject && (result.level || null) === tile.level && result.activityType !== 'exam'
      && (!resultGrade || resultGrade === selectedGrade)
  })
  const doneCount = tiles.filter(isTileDone).length
  const levelUnit = track.levelsKind === 'subtopic' ? 'תתי-נושאים' : 'רמות'

  // טקסט עזר: חישוב זול, ולכן בלי useMemo (כדי שלא ייקרא Hook אחרי return מוקדם)
  const helperText = (() => {
    if (isHolland) {
      return 'השאלון בנוי כסדרת היגדים בדירוג 0 עד 3, ובסיומו יופיע ניתוח של הטיפוס המוביל והשילוב הדומיננטי.'
    }

    if (isGeneralExam) {
      return 'זהו מבחן מסכם כללי לכיתה ח׳. המערכת בוחרת 20 שאלות באקראי מתוך כלל נושאי הכיתה ומציגה 5 שאלות בכל עמוד.'
    }

    if (levelsStartDirectly) {
      return track.levelsKind === 'subtopic'
        ? 'לחצו על אחד התתי-נושאים כדי להתחיל.'
        : 'לחצו על אחת הרמות כדי להתחיל.'
    }

    if (track.activities.length > 1) {
      return hasLevels
        ? 'בחרו רמה ולאחר מכן החליטו אם להתחיל תרגול או מבחן. אם קיימת שמירה, המערכת תחזיר אתכם לאותו מקום.'
        : 'בחרו אם להתחיל תרגול או מבחן.'
    }

    return 'לחצו על "תרגול" כדי להתחיל.'
  })()

  const currentPracticeProgress = !isHolland && !isGeneralExam
    ? getSavedQuizProgress({
        grade: selectedGrade,
        subject: activeSubject,
        level: normalizedLevel,
        activityType: 'practice',
      })
    : null

  function handleStart(activityType, tile = activeTile) {
    if (isHolland) {
      beginHollandQuestionnaire(selectedGrade)
      navigate('/holland-questionnaire')
      return
    }

    setSelectedLevel(tile.level)
    const prepared = prepareQuiz({
      grade: selectedGrade,
      subject: tile.subject,
      level: tile.level,
      activityType,
    })

    if (prepared.length === 0) {
      window.alert('עדיין אין שאלות זמינות עבור הבחירה הזאת.')
      return
    }

    if (activityType === 'exam') {
      navigate('/exam-intro')
      return
    }

    navigate('/quiz')
  }

  function handleRestart(activityType, tile = activeTile) {
    setSelectedLevel(tile.level)
    const selection = {
      grade: selectedGrade,
      subject: tile.subject,
      level: tile.level,
      activityType,
    }

    clearQuizProgress(selection)
    const prepared = prepareQuiz({
      ...selection,
      restart: true,
    })

    if (prepared.length === 0) {
      window.alert('עדיין אין שאלות זמינות עבור הבחירה הזאת.')
      return
    }

    if (activityType === 'exam') {
      navigate('/exam-intro')
      return
    }

    navigate('/quiz')
  }

  return (
    <div className={`page-shell ${levelsStartDirectly ? 'max-sm:gap-4' : ''}`}>
      <section className="page-hero">
        <div className={`mb-4 inline-flex rounded-full bg-white/80 px-4 py-2 text-sm font-semibold text-blue-700 shadow-sm ring-1 ring-slate-100 ${levelsStartDirectly ? 'max-sm:hidden' : ''}`}>
          הגדרת מסלול פעילות
        </div>
        <h1 className="section-title">{displaySubject(selectedGrade, shownSubject)}</h1>
        <p className="section-subtitle mt-3">{helperText}</p>
        {levelsStartDirectly && (
          <div className="mt-3 sm:hidden">
            <div className="h-2.5 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
              <div className="h-full rounded-full bg-gradient-to-l from-blue-600 to-violet-600" style={{ width: `${(doneCount / tiles.length) * 100}%` }} />
            </div>
            <p className="mt-1 text-base font-semibold text-slate-600">
              {`השלמתם ${doneCount} מתוך ${tiles.length} ${levelUnit}`}
            </p>
          </div>
        )}
      </section>

      {!isHolland && !isGeneralExam && hasLevels && (
        <section className={`edu-card ${levelsStartDirectly ? 'max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none' : ''}`}>
          <div className={`flex items-start gap-4 ${levelsStartDirectly ? 'max-sm:hidden' : ''}`}>
            <div className={`flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-2xl text-4xl ${styling.tone}`}>
              {styling.emoji}
            </div>
            <div className="flex-1 text-right">
              <h2 className="text-2xl font-bold text-slate-950">{track.levelsKind === 'subtopic' ? 'בחירת תת-נושא' : 'בחירת רמה'}</h2>
              <p className="mt-2 text-base leading-7 text-slate-700">
                {levelsStartDirectly ? 'לחיצה על כרטיס מתחילה מיד.' : 'אחרי הבחירה, יש לבחור למטה תרגול או מבחן.'}
              </p>
            </div>
          </div>

          {/* בטלפון, כשלחיצה מתחילה מיד: משבצות בשתי עמודות עם מספר, כמות שאלות ומצב */}
          <div className={`grid gap-3 sm:mt-6 sm:grid-cols-2 lg:grid-cols-3 ${levelsStartDirectly ? 'grid-cols-2 max-sm:gap-2' : 'mt-6'}`}>
            {options.map((tile, index) => {
              const isActive = activeTile.key === tile.key
              const levelSaved = levelsStartDirectly
                ? getSavedQuizProgress({
                    grade: selectedGrade,
                    subject: tile.subject,
                    level: tile.level,
                    activityType: 'practice',
                  })
                : null
              // תרגול שמור קודם ל"הושלם": קודם כל מציעים להמשיך מאיפה שעצרו
              const isDone = levelsStartDirectly && !levelSaved && isTileDone(tile)
              const count = levelsStartDirectly ? levelCount(tile) : 0

              let toneClass = 'border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:bg-blue-50/40'
              if (isActive && !levelsStartDirectly) toneClass = 'border-blue-600 bg-blue-50 text-blue-700'
              else if (levelSaved) toneClass += ' max-sm:border-amber-300 max-sm:bg-amber-50'
              else if (isDone) toneClass += ' max-sm:border-emerald-200 max-sm:bg-emerald-50'

              let numberClass = 'border-blue-600 bg-blue-50 text-blue-700'
              if (levelSaved) numberClass = 'border-amber-600 bg-amber-100 text-amber-800'
              else if (isDone) numberClass = 'border-emerald-600 bg-emerald-600 text-white'

              return (
                <div key={tile.key} className={levelsStartDirectly ? 'flex min-w-0 flex-col gap-1 sm:block sm:space-y-2' : 'space-y-2'}>
                  <button
                    onClick={() => (levelsStartDirectly ? handleStart('practice', tile) : setSelectedLevel(tile.level))}
                    className={`w-full rounded-2xl border-2 p-4 text-right transition-all duration-200 ${
                      levelsStartDirectly ? 'max-sm:flex max-sm:flex-1 max-sm:flex-col max-sm:gap-1.5 max-sm:p-2.5' : ''
                    } ${toneClass}`}
                  >
                    {levelsStartDirectly && (
                      <span className="flex w-full items-center justify-between gap-1 sm:hidden">
                        <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-base font-extrabold ${numberClass}`}>
                          {isDone ? '✓' : index + 1}
                        </span>
                        {isDone && <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-sm font-bold text-emerald-800">הושלם</span>}
                        {levelSaved && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-sm font-bold text-amber-800">להמשיך</span>}
                      </span>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <div className={`text-xl font-bold ${levelsStartDirectly ? 'min-w-0 break-words max-sm:text-lg max-sm:leading-snug' : ''}`}>{tile.label}</div>
                      {levelSaved && (
                        <span className="hidden rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-800 sm:inline">
                          להמשיך
                        </span>
                      )}
                    </div>
                    {levelsStartDirectly && (
                      <span className="mt-auto text-sm font-semibold text-slate-500 sm:hidden">
                        {count === 1 ? 'שאלה אחת' : `${count} שאלות`}
                      </span>
                    )}
                  </button>
                  {levelSaved && (
                    <button onClick={() => handleRestart('practice', tile)} className="btn-muted w-full justify-center py-2 text-base max-sm:px-2">
                      להתחיל מחדש
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {!levelsStartDirectly && (
      <section className="edu-card">
        <div className="text-right">
          <h2 className="text-2xl font-bold text-slate-950">{isHolland ? 'פתיחת השאלון' : 'בחירת סוג פעילות'}</h2>
          <p className="mt-2 text-base leading-7 text-slate-700">
            {isHolland
              ? 'זהו שאלון הכוונה אישיותי. בסיום המערכת תציג ניתוח של הטיפוס המוביל ושל שני הטיפוסים הבולטים ביותר.'
              : isGeneralExam
                ? 'המבחן הכללי פועל על זמן של 20 דקות, מציג 5 שאלות בכל עמוד, ונותן ציון מלא רק בסיום.'
                : track.activities.includes('exam')
                  ? 'במסלול הזה אפשר לבחור בין תרגול שוטף לבין מבחן מדוד של 3 דקות.'
                  : 'במסלול הזה מוגדר כרגע תרגול בלבד.'}
          </p>
        </div>

        {!isHolland && currentPracticeProgress && (
          <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-right text-sm font-semibold text-amber-800">
            יש למסלול הזה שמירה פעילה. לחיצה על הפעילות תמשיך מאותו מקום, ואפשר גם להתחיל מחדש.
          </div>
        )}

        <div className={`mt-6 grid gap-4 ${isHolland ? 'md:grid-cols-1' : 'md:grid-cols-2'}`}>
          {(isHolland ? ['practice'] : track.activities).map(activityType => {
            const isExam = activityType === 'exam'
            const activitySavedProgress = !isHolland
              ? getSavedQuizProgress({
                  grade: selectedGrade,
                  subject: activeSubject,
                  level: normalizedLevel,
                  activityType,
                })
              : null

            return (
              <div key={activityType} className="space-y-2">
                <button
                  onClick={() => handleStart(activityType)}
                  className={`w-full rounded-card border-2 p-6 text-right shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg ${
                    isHolland
                      ? 'border-rose-200 bg-rose-50/70 hover:border-rose-300'
                      : isExam
                        ? 'border-amber-200 bg-amber-50/70 hover:border-amber-300'
                        : 'border-blue-200 bg-blue-50/70 hover:border-blue-300'
                  }`}
                >
                  <div className="text-3xl">{isHolland ? '🧭' : isExam ? '📝' : '📚'}</div>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <div className="text-xl font-bold text-slate-950">
                      {isHolland ? 'התחלת שאלון הולנד' : getActivityLabel(activityType)}
                    </div>
                    {activitySavedProgress && (
                      <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-amber-700">
                        יש שמירה פעילה
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-base leading-7 text-slate-700">
                    {isHolland
                      ? '24 היגדים בדירוג אישי, עם ניתוח מסכם של הטיפוס המוביל והשילוב המרכזי.'
                      : isGeneralExam
                        ? '20 שאלות אקראיות מכלל נושאי כיתה ח׳, 5 שאלות בכל עמוד, ללא משוב מידי ובזמן של 20 דקות.'
                        : isExam
                          ? 'מבחן מוקצב ל-3 דקות עם שעון חי בראש המסך וסיום אוטומטי כאשר הזמן מסתיים.'
                          : 'תרגול חופשי עם משוב מידי, בלי מגבלת זמן ועם אפשרות ללמוד בקצב אישי.'}
                  </p>
                </button>

                {activitySavedProgress && (
                  <button onClick={() => handleRestart(activityType)} className="btn-secondary w-full justify-center">
                    התחלה מחדש של {getActivityLabel(activityType)}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </section>
      )}

      <div className="flex justify-center">
        <button onClick={() => navigate('/subject')} className="btn-muted">
          חזרה לבחירת נושא
        </button>
      </div>
    </div>
  )
}
