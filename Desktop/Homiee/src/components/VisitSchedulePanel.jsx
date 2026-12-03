import { useEffect, useState } from 'react'
import Button from './Button.jsx'
import { listVisitRequests, proposeVisit, respondToVisit } from '../services/roomieApi.js'
import { getUserFacingError, logDevError } from '../utils/authErrors.js'

const VISIT_STATUS_LABELS = {
  pending: 'Awaiting confirmation',
  confirmed: 'Confirmed',
  declined: 'Declined',
  rescheduled: 'Different time proposed',
}

const QUICK_TIMES = [
  ['10:00', '10 AM'],
  ['12:00', '12 PM'],
  ['14:00', '2 PM'],
  ['16:00', '4 PM'],
  ['18:00', '6 PM'],
]

function getLocalDateValue() {
  const now = new Date()
  const offset = now.getTimezoneOffset()
  return new Date(now.getTime() - offset * 60 * 1000).toISOString().slice(0, 10)
}

function VisitSchedulePanel({ conversationId, userId }) {
  const [requests, setRequests] = useState([])
  const [visitDate, setVisitDate] = useState('')
  const [visitTime, setVisitTime] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    async function refreshRequests() {
      try {
        const rows = await listVisitRequests(conversationId)
        if (active) setRequests(rows)
      } catch (loadError) {
        logDevError('visit requests load', loadError)
        if (active) setError(getUserFacingError(loadError, 'Visit details could not be loaded. Please try again in a moment.'))
      }
    }
    const initialRefresh = window.setTimeout(refreshRequests, 0)
    const timer = window.setInterval(refreshRequests, 5000)
    return () => {
      active = false
      window.clearTimeout(initialRefresh)
      window.clearInterval(timer)
    }
  }, [conversationId])

  const pendingRequest = requests.find((request) => request.status === 'pending')
  const pendingFromOther = pendingRequest && pendingRequest.proposed_by !== userId
  const pendingFromMe = pendingRequest && pendingRequest.proposed_by === userId
  const hasConfirmedVisit = requests.some((request) => request.status === 'confirmed')

  async function submitProposal(event) {
    event.preventDefault()
    const visitAt = visitDate && visitTime ? `${visitDate}T${visitTime}:00` : ''
    const proposedDate = new Date(visitAt)
    if (!visitAt || Number.isNaN(proposedDate.getTime()) || proposedDate.getTime() <= Date.now()) {
      setError('Choose a future date and time.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await proposeVisit(conversationId, proposedDate.toISOString())
      setVisitDate('')
      setVisitTime('')
      setRequests(await listVisitRequests(conversationId))
    } catch (submitError) {
      logDevError('visit proposal create', submitError)
      setError(getUserFacingError(submitError, 'Could not send the visit request. Please try again.'))
    } finally {
      setSaving(false)
    }
  }

  async function respond(requestId, decision) {
    setSaving(true)
    setError('')
    try {
      await respondToVisit(requestId, decision)
      setRequests(await listVisitRequests(conversationId))
    } catch (responseError) {
      logDevError('visit response update', responseError)
      setError(getUserFacingError(responseError, 'Could not update the visit request. Please try again.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="visit-schedule" aria-label="Property visit scheduling">
      <div className="visit-schedule__heading">
        <div>
          <span className="visit-schedule__icon" aria-hidden="true">⌖</span>
          <h4>Property visit</h4>
        </div>
        <span>Plan a viewing</span>
      </div>
      {requests.length > 0 && (
        <ol className="visit-schedule__history">
          {requests.map((request) => (
            <li className="visit-schedule__item" key={request.id}>
              <div>
                <strong>{new Date(request.visit_at).toLocaleString()}</strong>
                <span>{request.proposed_by === userId ? 'Proposed by you' : 'Proposed by them'} · {VISIT_STATUS_LABELS[request.status]}</span>
              </div>
              {request.status === 'pending' && request.proposed_by !== userId && (
                <div className="visit-schedule__actions">
                  <Button type="button" disabled={saving} onClick={() => respond(request.id, 'confirmed')}>Confirm</Button>
                  <Button type="button" variant="secondary" disabled={saving} onClick={() => respond(request.id, 'declined')}>Decline</Button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {pendingFromMe ? (
        <p className="visit-schedule__waiting">
          <span aria-hidden="true">●</span>
          Waiting for confirmation
        </p>
      ) : (
        <form className="visit-schedule__form" onSubmit={submitProposal}>
          <label htmlFor={`visit-time-${conversationId}`}>
            {pendingFromOther
              ? 'Suggest a different date and time'
              : hasConfirmedVisit ? 'Propose another visit time' : 'Propose a date and time'}
          </label>
          <div className="visit-schedule__fields">
            <input
              id={`visit-date-${conversationId}`}
              aria-label="Visit date"
              type="date"
              min={getLocalDateValue()}
              value={visitDate}
              onChange={(event) => setVisitDate(event.target.value)}
              required
            />
            <input
              id={`visit-time-${conversationId}`}
              aria-label="Visit time"
              type="time"
              value={visitTime}
              onChange={(event) => setVisitTime(event.target.value)}
              required
            />
          </div>
          <div className="visit-schedule__quick-times" aria-label="Popular visit times">
            {QUICK_TIMES.map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={visitTime === value ? 'is-active' : ''}
                onClick={() => setVisitTime(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <Button type="submit" disabled={saving}>{saving ? 'Sending…' : pendingFromOther ? 'Suggest time' : 'Propose visit'}</Button>
        </form>
      )}
      {error && <p className="visit-schedule__error" role="alert">{error}</p>}
    </section>
  )
}

export default VisitSchedulePanel
