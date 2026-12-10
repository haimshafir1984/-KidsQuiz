// העדפות תפריט הנגישות. נשמרות בדפדפן בלבד, ומוחלות כמחלקות על תגית html (הסגנונות ב-index.css)
export const A11Y_STORAGE_KEY = 'kq_accessibility'
export const TEXT_SIZES = [100, 115, 130, 150]
export const A11Y_TOGGLES = ['contrast', 'grayscale', 'links', 'font', 'motion']
export const DEFAULT_A11Y = { textSize: 100, contrast: false, grayscale: false, links: false, font: false, motion: false }

export function loadA11y() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(A11Y_STORAGE_KEY)) || {}
    return {
      textSize: TEXT_SIZES.includes(saved.textSize) ? saved.textSize : DEFAULT_A11Y.textSize,
      ...Object.fromEntries(A11Y_TOGGLES.map(key => [key, saved[key] === true])),
    }
  } catch {
    return { ...DEFAULT_A11Y }
  }
}

export function saveA11y(settings) {
  try {
    window.localStorage.setItem(A11Y_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // אחסון חסום או מלא: ההעדפות פועלות עד סגירת הדף
  }
}

export function applyA11y(settings, root = document.documentElement) {
  TEXT_SIZES.slice(1).forEach(size => root.classList.toggle(`a11y-text-${size}`, settings.textSize === size))
  A11Y_TOGGLES.forEach(key => root.classList.toggle(`a11y-${key}`, Boolean(settings[key])))
}
