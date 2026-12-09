// הסבר לאזהרה הכחולה של Windows (SmartScreen) על קובץ התקנה לא חתום, עם איור של שני המסכים.
// אם קובץ ההתקנה ייחתם בתעודה, אפשר להסיר

function BlueWindow({ step, title, children }) {
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-base font-bold text-slate-900">{step}</figcaption>
      <div className="flex-1 rounded-lg bg-[#0067b8] p-4 text-right text-white" aria-hidden="true">
        <div className="text-lg">{title}</div>
        {children}
      </div>
    </figure>
  )
}

const Mark = ({ children, className = '' }) => (
  <span className={`inline-block rounded ring-4 ring-amber-300 ${className}`}>{children}</span>
)

export default function SmartScreenHelp() {
  return (
    <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-right" aria-labelledby="smartscreen-title">
      <h3 id="smartscreen-title" className="text-xl font-bold text-slate-950">מופיע חלון כחול? זה בסדר</h3>
      <p className="mt-2 text-base leading-7 text-slate-800">
        כשפותחים את קובץ ההתקנה, Windows עשוי להציג &quot;Windows הגן על המחשב שלך&quot;. לוחצים על <strong>מידע נוסף</strong>, ואז על <strong>הפעל בכל זאת</strong>.
      </p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <BlueWindow step="1. לוחצים על ״מידע נוסף״" title="Windows הגן על המחשב שלך">
          <Mark className="mt-3 px-1 text-sm underline">מידע נוסף</Mark>
          <div className="mt-8 text-left"><span className="inline-block bg-white px-3 py-1 text-sm font-bold text-black">אל תפעיל</span></div>
        </BlueWindow>
        <BlueWindow step="2. לוחצים על ״הפעל בכל זאת״" title="Windows הגן על המחשב שלך">
          <div className="mt-3 text-sm">אפליקציה: KidsQuizOfflineSetup.exe</div>
          <div className="mt-8 flex justify-end gap-3 text-sm font-bold">
            <Mark><span className="inline-block bg-white px-3 py-1 text-black">הפעל בכל זאת</span></Mark>
            <span className="inline-block bg-white px-3 py-1 text-black">אל תפעיל</span>
          </div>
        </BlueWindow>
      </div>
    </section>
  )
}
