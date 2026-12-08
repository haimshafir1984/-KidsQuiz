/* global fetch, document */
// עמודי הנחיתה הם HTML מלא. הקובץ הזה רק מחליף טקסטים שהמנהל ערך באתר ("עריכת טקסטים" > "כל הטקסטים").
// אם אין שרת או שהבקשה נכשלה, נשאר הנוסח שבעמוד
fetch('/api/texts')
  .then(function (response) { return response.ok ? response.json() : null })
  .then(function (data) {
    if (!data || !data.texts) return
    document.querySelectorAll('[data-text-id]').forEach(function (element) {
      var id = element.getAttribute('data-text-id')
      if (Object.prototype.hasOwnProperty.call(data.texts, id)) element.textContent = data.texts[id]
    })
  })
  .catch(function () {})
