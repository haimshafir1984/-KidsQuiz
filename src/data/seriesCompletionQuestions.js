const PANEL_SIZE = 96
const PANEL_GAP = 14
const PANEL_FRAME = 8
const STROKE = '#111827'
const FILL = '#111827'

function svgDocument(width, height, content) {
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <rect width="100%" height="100%" fill="white"/>
      ${content}
    </svg>`,
  )}`
}

function panel(x, y, content) {
  return `
    <g transform="translate(${x} ${y})">
      <rect x="${PANEL_FRAME}" y="${PANEL_FRAME}" width="${PANEL_SIZE - PANEL_FRAME * 2}" height="${PANEL_SIZE - PANEL_FRAME * 2}" fill="white" stroke="${STROKE}" stroke-width="2.2" />
      ${content}
    </g>
  `
}

function questionMarkPanel() {
  return `<text x="${PANEL_SIZE / 2}" y="${PANEL_SIZE / 2 + 10}" text-anchor="middle" font-size="42" font-family="Assistant, sans-serif" fill="${STROKE}">?</text>`
}

function rotatePoint(cx, cy, x, y, angle) {
  const radians = angle * (Math.PI / 180)
  const dx = x - cx
  const dy = y - cy
  return {
    x: cx + dx * Math.cos(radians) - dy * Math.sin(radians),
    y: cy + dx * Math.sin(radians) + dy * Math.cos(radians),
  }
}

function pointsToPath(points) {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')
}

function polygonContent({ sides, rotation = -90, radius = 28 }) {
  const center = PANEL_SIZE / 2
  const points = Array.from({ length: sides }, (_, index) => {
    const angle = ((360 / sides) * index + rotation) * (Math.PI / 180)
    return {
      x: center + Math.cos(angle) * radius,
      y: center + Math.sin(angle) * radius,
    }
  })

  return `<polygon points="${points.map(point => `${point.x},${point.y}`).join(' ')}" fill="none" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round" />`
}

function flowerContent({ petals }) {
  const center = PANEL_SIZE / 2
  const petalLength = 21
  const petalWidth = 8
  const petalsSvg = Array.from({ length: petals }, (_, index) => {
    const angle = (360 / petals) * index
    return `
      <g transform="rotate(${angle} ${center} ${center})">
        <ellipse cx="${center}" cy="${center - 18}" rx="${petalWidth}" ry="${petalLength}" fill="none" stroke="${STROKE}" stroke-width="2.2" />
      </g>
    `
  }).join('')

  return `
    ${petalsSvg}
    <circle cx="${center}" cy="${center}" r="8.5" fill="${FILL}" />
  `
}

function gridDotsContent(dotPositions) {
  const verticals = [22, 36, 50, 64, 78]
  const horizontals = [24, 38, 52, 66, 80]

  const lines = [
    ...verticals.map(x => `<line x1="${x}" y1="18" x2="${x}" y2="82" stroke="${STROKE}" stroke-width="1.8" />`),
    ...horizontals.map(y => `<line x1="18" y1="${y}" x2="82" y2="${y}" stroke="${STROKE}" stroke-width="1.8" />`),
  ].join('')

  const dots = dotPositions.map(({ col, row }) => {
    const x = verticals[col]
    const y = horizontals[row]
    return `<circle cx="${x}" cy="${y}" r="4.8" fill="${FILL}" />`
  }).join('')

  return `${lines}${dots}`
}

function triangleContent({ width = 42, height = 58 }) {
  const center = PANEL_SIZE / 2
  const topY = center - height / 2 + 4
  const bottomY = center + height / 2
  const leftX = center - width / 2
  const rightX = center + width / 2
  return `<polygon points="${center},${topY} ${rightX},${bottomY} ${leftX},${bottomY}" fill="${FILL}" />`
}

function arrowHeadPoints(direction) {
  const center = PANEL_SIZE / 2
  const head = [
    { x: center, y: 20 },
    { x: center + 12, y: 34 },
    { x: center + 5, y: 34 },
    { x: center + 5, y: 72 },
    { x: center - 5, y: 72 },
    { x: center - 5, y: 34 },
    { x: center - 12, y: 34 },
  ]

  const angleMap = { up: 0, right: 90, down: 180, left: 270 }
  return head.map(point => rotatePoint(center, center, point.x, point.y, angleMap[direction] || 0))
}

function hookedArrowContent(direction) {
  const points = arrowHeadPoints(direction)
  return `<path d="${pointsToPath(points)} Z" fill="${FILL}" />`
}

function starPoints(outerRadius = 30, innerRadius = 14) {
  const center = PANEL_SIZE / 2
  return Array.from({ length: 10 }, (_, index) => {
    const angle = (-90 + index * 36) * (Math.PI / 180)
    const radius = index % 2 === 0 ? outerRadius : innerRadius
    return {
      x: center + Math.cos(angle) * radius,
      y: center + Math.sin(angle) * radius,
    }
  })
}

function starContent(dotCount) {
  const points = starPoints()
  const dotLocations = [
    { x: 47, y: 24 },
    { x: 28, y: 44 },
    { x: 60, y: 44 },
    { x: 36, y: 66 },
  ]

  return `
    <polygon points="${points.map(point => `${point.x},${point.y}`).join(' ')}" fill="none" stroke="${STROKE}" stroke-width="2.6" stroke-linejoin="round" />
    ${dotLocations.slice(0, dotCount).map(dot => `<circle cx="${dot.x}" cy="${dot.y}" r="4.4" fill="${FILL}" />`).join('')}
  `
}

function straightArrowContent(direction) {
  const center = PANEL_SIZE / 2
  const angleMap = { right: 0, downRight: 45, up: -90, left: 180, downLeft: 135, upLeft: -135 }
  const points = [
    { x: 18, y: center },
    { x: 58, y: center },
    { x: 58, y: center - 10 },
    { x: 80, y: center },
    { x: 58, y: center + 10 },
    { x: 58, y: center + 2 },
    { x: 18, y: center + 2 },
  ].map(point => rotatePoint(center, center, point.x, point.y, angleMap[direction] || 0))

  return `<path d="${pointsToPath(points)} Z" fill="${FILL}" />`
}

function diagonalLineContent(points) {
  const lines = points.map(([x1, y1, x2, y2]) => (
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${STROKE}" stroke-width="3" stroke-linecap="round" />`
  )).join('')

  return lines
}

function steppedLContent({ innerStep = false, marker = null }) {
  const base = innerStep
    ? 'M 26 72 L 26 64 L 54 64 L 54 40 L 62 40 L 62 26 L 72 26 L 72 72 Z'
    : 'M 26 72 L 26 60 L 62 60 L 62 26 L 72 26 L 72 72 Z'

  const markers = {
    topLeft: { x: 22, y: 22 },
    bottomRight: { x: 68, y: 68 },
    topRight: { x: 68, y: 22 },
    inner: { x: 56, y: 42 },
  }

  return `
    <path d="${base}" fill="none" stroke="${STROKE}" stroke-width="3" stroke-linejoin="miter" />
    ${marker && markers[marker]
      ? `<rect x="${markers[marker].x}" y="${markers[marker].y}" width="12" height="12" fill="none" stroke="${STROKE}" stroke-width="2.4" />`
      : ''}
  `
}

function semicircleZigzagContent({ rotation = 0, flipSemi = false }) {
  const center = PANEL_SIZE / 2
  const zigzag = [
    { x: center - 22, y: 30 },
    { x: center - 14, y: 20 },
    { x: center - 6, y: 30 },
    { x: center + 2, y: 20 },
    { x: center + 10, y: 30 },
    { x: center + 18, y: 20 },
  ].map(point => rotatePoint(center, center, point.x, point.y, rotation))

  const pathStart = rotatePoint(center, center, center - 18, center + 18, rotation)
  const pathEnd = rotatePoint(center, center, center + 18, center + 18, rotation)
  const radiusA = flipSemi ? 1 : 0

  return `
    <polyline points="${zigzag.map(point => `${point.x},${point.y}`).join(' ')}" fill="none" stroke="${STROKE}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M ${pathStart.x} ${pathStart.y} A 18 18 0 0 ${radiusA} ${pathEnd.x} ${pathEnd.y}" fill="none" stroke="${STROKE}" stroke-width="3.2" stroke-linecap="round" />
  `
}

const CENTER = PANEL_SIZE / 2
const rad = degrees => degrees * (Math.PI / 180)

// שאלה 1: שני קצוות וקודקוד. הזרוע הימנית מסתובבת (0 = קו ישר, 135 = זווית חדה)
function angleLineContent(turn) {
  const arm = 28
  const start = { x: -arm, y: 0 }
  const end = { x: Math.cos(rad(turn)) * arm, y: Math.sin(rad(turn)) * arm }
  const minX = Math.min(start.x, 0, end.x)
  const maxX = Math.max(start.x, 0, end.x)
  const minY = Math.min(start.y, 0, end.y)
  const maxY = Math.max(start.y, 0, end.y)
  const shiftX = CENTER - (minX + maxX) / 2
  const shiftY = CENTER - (minY + maxY) / 2
  const move = point => ({ x: point.x + shiftX, y: point.y + shiftY })
  const [a, v, b] = [start, { x: 0, y: 0 }, end].map(move)
  return `
    <polyline points="${a.x},${a.y} ${v.x},${v.y} ${b.x},${b.y}" fill="none" stroke="${STROKE}" stroke-width="2.4" stroke-linejoin="round" />
    <circle cx="${a.x}" cy="${a.y}" r="5.2" fill="${FILL}" />
    <circle cx="${b.x}" cy="${b.y}" r="5.2" fill="${FILL}" />
    <circle cx="${v.x}" cy="${v.y}" r="2.6" fill="${FILL}" />
  `
}

// שאלה 2: ארבע עמודות ושתי שורות; מסומנות העמודות השחורות בשורה העליונה או התחתונה
function barsContent({ top = [], bottom = [] }) {
  const cellW = 15
  const cellH = 24
  const left = CENTER - cellW * 2
  const topY = CENTER - cellH
  const cell = (col, row, black) =>
    `<rect x="${left + col * cellW}" y="${topY + row * cellH}" width="${cellW}" height="${cellH}" fill="${black ? FILL : 'white'}" stroke="${STROKE}" stroke-width="1.8" />`
  return [0, 1, 2, 3].map(col => cell(col, 0, top.includes(col))).join('')
    + [0, 1, 2, 3].map(col => cell(col, 1, bottom.includes(col))).join('')
}

// שאלה 13: עוגה שחורה עם פינת רבע חסרה, ובתוך החסר נקודות שמתרחקות מהמרכז
function pieDotsContent({ notch, dots }) {
  const radius = 30
  const startAngle = { tr: -90, br: 0, bl: 90, tl: 180 }[notch]
  const point = angle => ({ x: CENTER + Math.cos(rad(angle)) * radius, y: CENTER + Math.sin(rad(angle)) * radius })
  const from = point(startAngle + 90)
  const to = point(startAngle + 360)
  const dotsSvg = Array.from({ length: dots }, (_, index) => {
    const distance = 14 + index * 10
    const angle = rad(startAngle + 45)
    return `<circle cx="${CENTER + Math.cos(angle) * distance}" cy="${CENTER + Math.sin(angle) * distance}" r="4.4" fill="${FILL}" />`
  }).join('')
  return `
    <path d="M ${CENTER} ${CENTER} L ${from.x} ${from.y} A ${radius} ${radius} 0 1 1 ${to.x} ${to.y} Z" fill="${FILL}" />
    ${dotsSvg}
  `
}

// שאלה 14: צורה בתוך צורה
function outlineShape(kind, { cy = CENTER, scale = 1 }) {
  const stroke = `fill="none" stroke="${STROKE}" stroke-width="2.4" stroke-linejoin="round"`
  if (kind === 'square') return `<rect x="${CENTER - 28 * scale}" y="${cy - 28 * scale}" width="${56 * scale}" height="${56 * scale}" ${stroke} />`
  if (kind === 'rectangle') return `<rect x="${CENTER - 32 * scale}" y="${cy - 21 * scale}" width="${64 * scale}" height="${42 * scale}" ${stroke} />`
  if (kind === 'circle') return `<circle cx="${CENTER}" cy="${cy}" r="${28 * scale}" ${stroke} />`
  return `<polygon points="${CENTER},${cy - 32 * scale} ${CENTER + 31 * scale},${cy + 24 * scale} ${CENTER - 31 * scale},${cy + 24 * scale}" ${stroke} />`
}

function nestedShapeContent(outer, inner) {
  const outerCy = outer === 'triangle' ? CENTER + 2 : CENTER
  const innerCy = outer === 'triangle' ? CENTER + 8 : CENTER
  const innerScale = { square: 0.27, rectangle: 0.3, circle: 0.3, triangle: 0.34 }[inner]
  return `${outlineShape(outer, { cy: outerCy })}${outlineShape(inner, { cy: innerCy, scale: innerScale })}`
}

// שאלה 15: לוח של 4 על 4 עם כוכב בתא אחד
function starPath(cx, cy, outer) {
  const inner = outer * 0.45
  return Array.from({ length: 10 }, (_, index) => {
    const angle = rad(-90 + index * 36)
    const radius = index % 2 === 0 ? outer : inner
    return `${cx + Math.cos(angle) * radius},${cy + Math.sin(angle) * radius}`
  }).join(' ')
}

function starBoardContent({ row, col }) {
  const cell = 15
  const left = CENTER - cell * 2
  const grid = [0, 1, 2, 3].flatMap(r => [0, 1, 2, 3].map(c =>
    `<rect x="${left + c * cell}" y="${left + r * cell}" width="${cell}" height="${cell}" fill="white" stroke="${STROKE}" stroke-width="1.8" />`)).join('')
  const star = `<polygon points="${starPath(left + col * cell + cell / 2, left + row * cell + cell / 2, 6.8)}" fill="${FILL}" />`
  return grid + star
}

// שאלה 16: שעון עם מחוג אחד (הזווית נמדדת מ-12, עם כיוון השעון)
function clockContent(angle) {
  const ticks = [0, 90, 180, 270].map(tick => {
    const from = { x: CENTER + Math.sin(rad(tick)) * 22, y: CENTER - Math.cos(rad(tick)) * 22 }
    const to = { x: CENTER + Math.sin(rad(tick)) * 28, y: CENTER - Math.cos(rad(tick)) * 28 }
    return `<line x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" stroke="${STROKE}" stroke-width="2.4" />`
  }).join('')
  const hand = { x: CENTER + Math.sin(rad(angle)) * 21, y: CENTER - Math.cos(rad(angle)) * 21 }
  return `
    <circle cx="${CENTER}" cy="${CENTER}" r="32" fill="none" stroke="${STROKE}" stroke-width="2.8" />
    ${ticks}
    <line x1="${CENTER}" y1="${CENTER}" x2="${hand.x}" y2="${hand.y}" stroke="${STROKE}" stroke-width="3.2" stroke-linecap="round" />
    <circle cx="${CENTER}" cy="${CENTER}" r="3.6" fill="${FILL}" />
  `
}

// שאלה 17: ארבעה עיגולים, כל אחד מלא או ריק (שמאל-עליון, ימין-עליון, שמאל-תחתון, ימין-תחתון)
function fourCirclesContent(filled) {
  const places = [[36, 36], [60, 36], [36, 60], [60, 60]]
  return places.map(([x, y], index) =>
    `<circle cx="${x}" cy="${y}" r="6" fill="${filled[index] ? FILL : 'white'}" stroke="${STROKE}" stroke-width="2.2" />`).join('')
}

// שאלות 18-20: טבלאות של 3 על 3 (או לוח גדול), שבהן יש להשלים את התא האחרון
function arrowShape({ direction, filled, cx, cy = CENTER }) {
  const body = [[0, -5], [14, -5], [14, -11], [28, 0], [14, 11], [14, 5], [0, 5]]
  const flip = direction === 'left' ? -1 : 1
  const points = body.map(([x, y]) => `${cx + (x - 14) * flip},${cy + y}`).join(' ')
  return `<polygon points="${points}" fill="${filled ? FILL : 'white'}" stroke="${STROKE}" stroke-width="2" stroke-linejoin="round" />`
}

function halvesTriangleContent(part) {
  const full = `${CENTER},20 ${CENTER + 30},70 ${CENTER - 30},70`
  const left = `${CENTER},20 ${CENTER},70 ${CENTER - 30},70`
  const right = `${CENTER},20 ${CENTER + 30},70 ${CENTER},70`
  const polygon = { full, left, right }[part]
  const dotLeft = part !== 'right' ? `<circle cx="14" cy="38" r="3.4" fill="${FILL}" />` : ''
  const dotRight = part !== 'left' ? `<circle cx="82" cy="38" r="3.4" fill="${FILL}" />` : ''
  return `<polygon points="${polygon}" fill="${FILL}" />${dotLeft}${dotRight}`
}

function halvesCircleContent(part) {
  const bar = (x1, x2) => `<rect x="${x1}" y="43" width="${x2 - x1}" height="10" fill="${FILL}" />`
  const left = `<path d="M ${CENTER} 28 A 20 20 0 0 0 ${CENTER} 68 Z" fill="${FILL}" />${bar(14, CENTER)}`
  const right = `<path d="M ${CENTER} 28 A 20 20 0 0 1 ${CENTER} 68 Z" fill="${FILL}" />${bar(CENTER, 82)}`
  if (part === 'left') return left
  if (part === 'right') return right
  return `<circle cx="${CENTER}" cy="${CENTER}" r="20" fill="${FILL}" />${bar(14, 82)}`
}

function halvesArrowsContent(part) {
  const filled = arrowShape({ direction: 'left', filled: true, cx: 31 })
  const hollow = arrowShape({ direction: 'right', filled: false, cx: 66 })
  if (part === 'left') return filled
  if (part === 'right') return hollow
  return filled + hollow
}

function singleArrowContent(direction, filled) {
  return arrowShape({ direction, filled, cx: CENTER })
}

function turnedShape(kind, { cx, cy, size, angle = 0 }) {
  const stroke = `fill="none" stroke="${STROKE}" stroke-width="2.2" stroke-linejoin="round"`
  const half = size / 2
  if (kind === 'circle') return `<circle cx="${cx}" cy="${cy}" r="${half}" ${stroke} />`
  if (kind === 'triangle') {
    return `<polygon points="${cx},${cy - half} ${cx + half * 1.1},${cy + half * 0.8} ${cx - half * 1.1},${cy + half * 0.8}" ${stroke} />`
  }
  return `<rect x="${cx - half}" y="${cy - half}" width="${size}" height="${size}" ${stroke} transform="rotate(${angle} ${cx} ${cy})" />`
}

function overlapContent(kind, layout) {
  const angle = kind === 'square' ? 35 : 0
  const layouts = {
    nested: [{ cx: CENTER, cy: CENTER, size: 56 }, { cx: CENTER, cy: CENTER + (kind === 'triangle' ? 6 : 0), size: 32 }],
    overlap: [{ cx: 40, cy: 56, size: 44 }, { cx: 58, cy: 38, size: 28 }],
    apart: [{ cx: 60, cy: 38, size: 46 }, { cx: 28, cy: 68, size: 22 }],
  }
  return layouts[layout].map(item => turnedShape(kind, { ...item, angle })).join('')
}

function squaresPairContent(big, small) {
  return turnedShape('square', { ...big, angle: big.angle ?? 35 }) + turnedShape('square', { ...small, angle: small.angle ?? 35 })
}

const BOARD_BLOCK = 4
function boardSymbol(kind, filled, cx, cy, cell) {
  const style = `fill="${filled ? FILL : 'white'}" stroke="${STROKE}" stroke-width="${Math.max(1.4, cell * 0.11)}" stroke-linejoin="round"`
  if (kind === 'circle') return `<circle cx="${cx}" cy="${cy}" r="${cell * 0.3}" ${style} />`
  if (kind === 'triangle') {
    const r = cell * 0.36
    return `<polygon points="${cx},${cy - r} ${cx + r * 0.95},${cy + r * 0.75} ${cx - r * 0.95},${cy + r * 0.75}" ${style} />`
  }
  return `<polygon points="${starPath(cx, cy, cell * 0.4)}" ${style} />`
}

// כל סימן: [שורה, עמודה, מלא, סוג אופציונלי]. בלי סוג מצוייר הסוג הכללי
function boardBlock(symbols, kind, left, top, cell) {
  const lines = Array.from({ length: BOARD_BLOCK + 1 }, (_, index) => {
    const offset = index * cell
    return `<line x1="${left}" y1="${top + offset}" x2="${left + cell * BOARD_BLOCK}" y2="${top + offset}" stroke="${STROKE}" stroke-width="${Math.max(1, cell * 0.07)}" />
      <line x1="${left + offset}" y1="${top}" x2="${left + offset}" y2="${top + cell * BOARD_BLOCK}" stroke="${STROKE}" stroke-width="${Math.max(1, cell * 0.07)}" />`
  }).join('')
  const marks = symbols.map(([row, col, filled, own]) => boardSymbol(own || kind, filled, left + col * cell + cell / 2, top + row * cell + cell / 2, cell)).join('')
  return lines + marks
}

function optionBoardContent(symbols) {
  const cell = 15
  const left = CENTER - cell * 2
  return boardBlock(symbols, 'circle', left, left, cell)
}

function sequenceSvg(panelContents) {
  const width = panelContents.length * PANEL_SIZE + (panelContents.length - 1) * PANEL_GAP
  const content = panelContents.map((item, index) => panel(index * (PANEL_SIZE + PANEL_GAP), 0, item)).join('')
  return svgDocument(width, PANEL_SIZE, content)
}

function optionSvg(content) {
  return svgDocument(PANEL_SIZE, PANEL_SIZE, panel(0, 0, content))
}

// טבלה של 3 על 3: שמונה תאים ידועים והתא התשיעי הוא סימן שאלה
function matrixSvg(cells) {
  const gap = 6
  const size = PANEL_SIZE * 3 + gap * 2
  const content = [...cells, questionMarkPanel()].map((item, index) => {
    const row = Math.floor(index / 3)
    const col = index % 3
    return panel(col * (PANEL_SIZE + gap), row * (PANEL_SIZE + gap), item)
  }).join('')
  return svgDocument(size, size, content)
}

// לוח גדול של 3 על 3 בלוקים של 4 על 4 תאים (שאלה 20). blocks: שלושה בלוקים לכל שורה, והאחרון חסר
function bigBoardSvg(blocks) {
  const cell = 16
  const block = cell * BOARD_BLOCK
  const margin = 4
  const size = block * 3 + margin * 2
  const content = blocks.map(({ kind, symbols }, index) => {
    const left = margin + (index % 3) * block
    const top = margin + Math.floor(index / 3) * block
    return boardBlock(symbols, kind, left, top, cell)
  }).join('')
  const frames = [0, 1, 2].flatMap(row => [0, 1, 2].map(col =>
    `<rect x="${margin + col * block}" y="${margin + row * block}" width="${block}" height="${block}" fill="none" stroke="${STROKE}" stroke-width="3" />`)).join('')
  const mark = `<text x="${margin + block * 2.5}" y="${margin + block * 2.5 + 12}" text-anchor="middle" font-size="36" font-family="Assistant, sans-serif" fill="${STROKE}">?</text>`
  return svgDocument(size, size, `${content}${frames}${mark}`)
}

function makeVisualQuestion({ id, title, promptPanels, image, optionPanels, correctIndex }) {
  const optionLabels = ['א', 'ב', 'ג', 'ד']

  return {
    id,
    grade: 'thinking-challenge',
    subject: 'אתגר מחשבתי: השלמת סדרות',
    level: null,
    activityType: 'practice',
    type: 'multiple',
    text: title,
    image: image || sequenceSvg([...promptPanels, questionMarkPanel()]),
    optionImages: optionPanels.map(optionSvg),
    options: optionLabels.slice(0, optionPanels.length),
    correct_answer: [optionLabels[correctIndex]],
  }
}

// שאלה 20: כל בלוק הוא סוג וסימנים [שורה, עמודה, מלא]. כל עמודת בלוקים היא סוג אחד של סימנים
const BOARD_BLOCKS = [
  { kind: 'circle', symbols: [[0, 1, 1], [1, 3, 0]] },
  { kind: 'triangle', symbols: [[0, 2, 1], [3, 3, 0]] },
  { kind: 'star', symbols: [[1, 0, 0], [2, 3, 1]] },
  { kind: 'circle', symbols: [[1, 2, 1], [2, 0, 1], [2, 2, 0], [3, 0, 0]] },
  { kind: 'triangle', symbols: [[1, 1, 1], [2, 0, 0], [2, 3, 0], [3, 3, 1]] },
  { kind: 'star', symbols: [[1, 2, 1], [2, 1, 0], [3, 0, 0], [3, 3, 1]] },
  { kind: 'circle', symbols: [[0, 1, 1], [1, 0, 0], [1, 2, 1], [2, 1, 1], [2, 2, 0], [3, 3, 0]] },
  { kind: 'triangle', symbols: [[1, 1, 1], [2, 0, 0], [2, 2, 1], [2, 3, 1], [3, 2, 0], [3, 3, 0]] },
]

const challengeQuestions = [
  makeVisualQuestion({
    id: 'series-completion-angle-line',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [angleLineContent(0), angleLineContent(45), angleLineContent(90)],
    optionPanels: [angleLineContent(0), angleLineContent(-90), angleLineContent(45), angleLineContent(135)],
    correctIndex: 3,
  }),
  makeVisualQuestion({
    id: 'series-completion-bars',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [
      barsContent({ bottom: [0, 2] }),
      barsContent({ top: [0, 2] }),
      barsContent({ bottom: [1, 3] }),
    ],
    optionPanels: [
      barsContent({ top: [1, 3] }),
      barsContent({ top: [2], bottom: [1] }),
      barsContent({ top: [1], bottom: [0] }),
      barsContent({ bottom: [0, 3] }),
    ],
    correctIndex: 0,
  }),
  makeVisualQuestion({
    id: 'series-completion-polygons',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [
      polygonContent({ sides: 3 }),
      polygonContent({ sides: 4, rotation: 45 }),
      polygonContent({ sides: 5 }),
    ],
    optionPanels: [
      polygonContent({ sides: 6 }),
      polygonContent({ sides: 8, rotation: 22 }),
      polygonContent({ sides: 7 }),
      polygonContent({ sides: 5 }),
    ],
    correctIndex: 0,
  }),
  makeVisualQuestion({
    id: 'series-completion-flowers',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [
      flowerContent({ petals: 2 }),
      flowerContent({ petals: 4 }),
      flowerContent({ petals: 6 }),
    ],
    optionPanels: [
      flowerContent({ petals: 7 }),
      flowerContent({ petals: 8 }),
      flowerContent({ petals: 10 }),
      flowerContent({ petals: 12 }),
    ],
    correctIndex: 1,
  }),
  makeVisualQuestion({
    id: 'series-completion-grid-dots',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [
      gridDotsContent([{ col: 2, row: 1 }, { col: 2, row: 2 }, { col: 2, row: 3 }]),
      gridDotsContent([{ col: 1, row: 1 }, { col: 2, row: 2 }, { col: 2, row: 3 }]),
      gridDotsContent([{ col: 1, row: 1 }, { col: 2, row: 2 }, { col: 3, row: 3 }]),
    ],
    optionPanels: [
      gridDotsContent([{ col: 2, row: 0 }, { col: 2, row: 2 }, { col: 2, row: 4 }]),
      gridDotsContent([{ col: 1, row: 2 }, { col: 2, row: 2 }, { col: 3, row: 2 }]),
      gridDotsContent([{ col: 0, row: 2 }, { col: 2, row: 2 }, { col: 4, row: 2 }]),
      gridDotsContent([{ col: 1, row: 1 }, { col: 3, row: 2 }, { col: 4, row: 3 }]),
    ],
    correctIndex: 1,
  }),
  makeVisualQuestion({
    id: 'series-completion-triangles',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [
      triangleContent({ width: 54 }),
      triangleContent({ width: 40 }),
      triangleContent({ width: 28 }),
    ],
    optionPanels: [
      triangleContent({ width: 20 }),
      triangleContent({ width: 32 }),
      triangleContent({ width: 44 }),
      triangleContent({ width: 56 }),
    ],
    correctIndex: 0,
  }),
  makeVisualQuestion({
    id: 'series-completion-hooked-arrows',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [
      hookedArrowContent('left'),
      hookedArrowContent('down'),
      hookedArrowContent('up'),
    ],
    optionPanels: [
      hookedArrowContent('down'),
      hookedArrowContent('left'),
      hookedArrowContent('up'),
      hookedArrowContent('right'),
    ],
    correctIndex: 3,
  }),
  makeVisualQuestion({
    id: 'series-completion-star-dots',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [
      starContent(1),
      starContent(2),
      starContent(3),
    ],
    optionPanels: [
      starContent(0),
      starContent(4),
      starContent(2),
      starContent(3),
    ],
    correctIndex: 1,
  }),
  makeVisualQuestion({
    id: 'series-completion-straight-arrows',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [
      straightArrowContent('left'),
      straightArrowContent('upLeft'),
      straightArrowContent('downLeft'),
    ],
    optionPanels: [
      straightArrowContent('right'),
      straightArrowContent('downRight'),
      straightArrowContent('up'),
      straightArrowContent('left'),
    ],
    correctIndex: 0,
  }),
  makeVisualQuestion({
    id: 'series-completion-diagonal-lines',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [
      diagonalLineContent([[26, 76, 54, 20]]),
      diagonalLineContent([[20, 72, 76, 26]]),
      diagonalLineContent([[20, 22, 74, 40]]),
    ],
    optionPanels: [
      diagonalLineContent([[52, 18, 76, 72]]),
      diagonalLineContent([[18, 22, 70, 72]]),
      diagonalLineContent([[24, 74, 80, 56]]),
      diagonalLineContent([[20, 46, 78, 18]]),
    ],
    correctIndex: 0,
  }),
  makeVisualQuestion({
    id: 'series-completion-l-shapes',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [
      steppedLContent({ innerStep: false, marker: 'bottomRight' }),
      steppedLContent({ innerStep: true, marker: 'inner' }),
      steppedLContent({ innerStep: false, marker: 'topLeft' }),
    ],
    optionPanels: [
      steppedLContent({ innerStep: true, marker: 'topRight' }),
      steppedLContent({ innerStep: false, marker: 'bottomRight' }),
      steppedLContent({ innerStep: true, marker: 'inner' }),
      steppedLContent({ innerStep: false, marker: 'topLeft' }),
    ],
    correctIndex: 0,
  }),
  makeVisualQuestion({
    id: 'series-completion-zigzag-semicircle',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [
      semicircleZigzagContent({ rotation: 0, flipSemi: false }),
      semicircleZigzagContent({ rotation: 90, flipSemi: false }),
      semicircleZigzagContent({ rotation: 180, flipSemi: true }),
    ],
    optionPanels: [
      semicircleZigzagContent({ rotation: 0, flipSemi: false }),
      semicircleZigzagContent({ rotation: 270, flipSemi: true }),
      semicircleZigzagContent({ rotation: 90, flipSemi: false }),
      semicircleZigzagContent({ rotation: 180, flipSemi: false }),
    ],
    correctIndex: 1,
  }),
  makeVisualQuestion({
    id: 'series-completion-pie-dots',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [
      pieDotsContent({ notch: 'tl', dots: 1 }),
      pieDotsContent({ notch: 'tr', dots: 2 }),
      pieDotsContent({ notch: 'br', dots: 3 }),
    ],
    optionPanels: [
      pieDotsContent({ notch: 'bl', dots: 4 }),
      pieDotsContent({ notch: 'tl', dots: 4 }),
      pieDotsContent({ notch: 'bl', dots: 3 }),
      pieDotsContent({ notch: 'tl', dots: 3 }),
    ],
    correctIndex: 0,
  }),
  makeVisualQuestion({
    id: 'series-completion-nested-shapes',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [
      nestedShapeContent('square', 'circle'),
      nestedShapeContent('circle', 'triangle'),
      nestedShapeContent('triangle', 'rectangle'),
    ],
    optionPanels: [
      nestedShapeContent('rectangle', 'triangle'),
      nestedShapeContent('rectangle', 'square'),
      nestedShapeContent('circle', 'rectangle'),
      nestedShapeContent('triangle', 'circle'),
    ],
    correctIndex: 1,
  }),
  makeVisualQuestion({
    id: 'series-completion-star-board',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [
      starBoardContent({ row: 0, col: 0 }),
      starBoardContent({ row: 3, col: 0 }),
      starBoardContent({ row: 0, col: 3 }),
    ],
    optionPanels: [
      starBoardContent({ row: 3, col: 3 }),
      starBoardContent({ row: 2, col: 2 }),
      starBoardContent({ row: 2, col: 3 }),
      starBoardContent({ row: 2, col: 0 }),
    ],
    correctIndex: 0,
  }),
  makeVisualQuestion({
    id: 'series-completion-clock',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [clockContent(60), clockContent(90), clockContent(120)],
    optionPanels: [clockContent(180), clockContent(150), clockContent(195), clockContent(250)],
    correctIndex: 1,
  }),
  makeVisualQuestion({
    id: 'series-completion-four-circles',
    title: 'בחרו את הצורה הבאה בסדרה',
    promptPanels: [
      fourCirclesContent([0, 1, 0, 0]),
      fourCirclesContent([0, 1, 0, 1]),
      fourCirclesContent([1, 1, 0, 1]),
    ],
    optionPanels: [
      fourCirclesContent([0, 0, 1, 0]),
      fourCirclesContent([1, 0, 1, 0]),
      fourCirclesContent([1, 1, 1, 1]),
      fourCirclesContent([1, 0, 1, 1]),
    ],
    correctIndex: 2,
  }),
  makeVisualQuestion({
    id: 'series-completion-matrix-halves',
    title: 'בחרו את הצורה החסרה בטבלה',
    image: matrixSvg([
      halvesTriangleContent('full'), halvesTriangleContent('left'), halvesTriangleContent('right'),
      halvesCircleContent('full'), halvesCircleContent('left'), halvesCircleContent('right'),
      halvesArrowsContent('full'), halvesArrowsContent('left'),
    ]),
    optionPanels: [
      singleArrowContent('left', false),
      singleArrowContent('left', true),
      singleArrowContent('right', false),
      singleArrowContent('right', true),
    ],
    correctIndex: 2,
  }),
  makeVisualQuestion({
    id: 'series-completion-matrix-overlap',
    title: 'בחרו את הצורה החסרה בטבלה',
    image: matrixSvg([
      overlapContent('circle', 'nested'), overlapContent('circle', 'overlap'), overlapContent('circle', 'apart'),
      overlapContent('triangle', 'nested'), overlapContent('triangle', 'overlap'), overlapContent('triangle', 'apart'),
      overlapContent('square', 'nested'), overlapContent('square', 'overlap'),
    ]),
    optionPanels: [
      squaresPairContent({ cx: 36, cy: 34, size: 36 }, { cx: 64, cy: 62, size: 20 }),
      squaresPairContent({ cx: 36, cy: 62, size: 36 }, { cx: 64, cy: 32, size: 20, angle: 8 }),
      squaresPairContent({ cx: 36, cy: 62, size: 36 }, { cx: 64, cy: 32, size: 20 }),
      squaresPairContent({ cx: 62, cy: 36, size: 36 }, { cx: 32, cy: 66, size: 20 }),
    ],
    correctIndex: 3,
  }),
  makeVisualQuestion({
    id: 'series-completion-matrix-board',
    title: 'בחרו את הצורה החסרה בטבלה',
    image: bigBoardSvg(BOARD_BLOCKS),
    optionPanels: [
      optionBoardContent([[1, 1, 1], [1, 2, 0], [2, 0, 0], [2, 3, 0], [3, 1, 1], [3, 3, 1]].map(item => [...item, 'star'])),
      optionBoardContent([[0, 3, 0, 'star'], [1, 3, 1, 'circle'], [2, 1, 0, 'triangle'], [2, 2, 1, 'triangle'], [3, 0, 1, 'star']]),
      optionBoardContent([[1, 2, 0], [2, 1, 1], [2, 3, 1], [3, 1, 0]].map(item => [...item, 'triangle'])),
      optionBoardContent([[1, 0, 0], [1, 3, 1], [2, 2, 1], [3, 1, 0]].map(item => [...item, 'circle'])),
    ],
    correctIndex: 0,
  }),
]

function cloneQuestionForGrade(question, grade, subject) {
  return {
    ...question,
    id: `${question.id}-${grade}`,
    grade,
    subject,
  }
}

const grade8Questions = challengeQuestions.map(question => cloneQuestionForGrade(question, 'grade-8', 'השלמת סדרות'))
const grade12Questions = challengeQuestions.map(question => cloneQuestionForGrade(question, 'grade-12', 'השלמת סדרות'))

export default [
  ...challengeQuestions,
  ...grade8Questions,
  ...grade12Questions,
]
