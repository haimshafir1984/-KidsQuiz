import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import SubscriptionDefaults from './SubscriptionDefaults'
import StudentAccessFields from './StudentAccessFields'
import { api } from '../../utils/api'

vi.mock('../../utils/api', () => ({ api: { put: vi.fn() } }))

const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const click = name => fireEvent.click(screen.getByRole('button', { name }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('ברירות מחדל למנוי', () => {
  const settings = { trialDays: 180, subscriptionDays: 30 }

  test('שמירה שולחת מספרים ומעדכנת את המסך', async () => {
    const saved = { trialDays: 0, subscriptionDays: 365 }
    api.put.mockResolvedValue({ ok: true, data: { settings: saved } })
    const onSaved = vi.fn()
    render(<SubscriptionDefaults settings={settings} onSaved={onSaved} />)
    type(/ימי ניסיון/, '0')
    expect(screen.getByText(/לא יקבל גישה/)).toBeTruthy()
    type(/אורך מנוי/, '365')
    click('שמירה')
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved))
    expect(api.put).toHaveBeenCalledWith('/admin/subscription-settings', saved)
  })

  test('ערך ריק או לא תקין לא נשלח (שדה ריק אינו אפס)', () => {
    render(<SubscriptionDefaults settings={settings} onSaved={() => {}} />)
    for (const value of ['', '-1', '2.5', 'שבוע', '4000']) {
      type(/ימי ניסיון/, value)
      click('שמירה')
    }
    expect(api.put).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toContain('מספר ימים תקין')
  })
})

describe('ערך לתלמיד מסוים', () => {
  const renderFields = props => render(<StudentAccessFields defaultDays={90} onExtend={() => {}} onSetEndDate={() => {}} {...props} />)

  test('מתחיל בברירת המחדל, ומאפשר מספר ימים אחר', () => {
    const onExtend = vi.fn()
    renderFields({ onExtend })
    expect(screen.getByLabelText('מספר ימים להוספה').value).toBe('90')
    type('מספר ימים להוספה', '45')
    click('הוספת הימים')
    expect(onExtend).toHaveBeenCalledWith(45)
  })

  test('תאריך סיום כולל את כל היום שנבחר', () => {
    const onSetEndDate = vi.fn()
    renderFields({ onSetEndDate })
    expect(screen.getByRole('button', { name: 'קביעת תאריך' }).disabled).toBe(true)
    type('או תאריך סיום מדויק', '2027-03-15')
    click('קביעת תאריך')
    expect(onSetEndDate).toHaveBeenCalledWith(new Date(2027, 2, 15, 23, 59, 59).toISOString())
  })
})
