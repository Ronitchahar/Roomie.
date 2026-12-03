import { useEffect, useState } from 'react'
import Button from './Button.jsx'
import { createRentOffer, listRentOffers, respondToRentOffer } from '../services/roomieApi.js'
import { getUserFacingError, logDevError } from '../utils/authErrors.js'

const OFFER_STATUS_LABELS = {
  pending: 'Awaiting response',
  accepted: 'Accepted',
  rejected: 'Declined',
  countered: 'Countered',
}

function RentOfferPanel({ conversationId, userId }) {
  const [offers, setOffers] = useState([])
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let alive = true
    async function refreshOffers() {
      try {
        const rows = await listRentOffers(conversationId)
        if (alive) setOffers(rows)
      } catch (loadError) {
        logDevError('rent offers load', loadError)
        if (alive) setError(getUserFacingError(loadError, 'Rent offers could not be loaded. Please try again in a moment.'))
      }
    }
    const initialRefresh = window.setTimeout(refreshOffers, 0)
    const timer = window.setInterval(refreshOffers, 5000)
    return () => {
      alive = false
      window.clearTimeout(initialRefresh)
      window.clearInterval(timer)
    }
  }, [conversationId])

  const pendingOffer = offers.find((offer) => offer.status === 'pending')
  const pendingFromOther = pendingOffer && pendingOffer.created_by !== userId
  const pendingFromMe = pendingOffer && pendingOffer.created_by === userId

  async function submitOffer(event) {
    event.preventDefault()
    const proposedAmount = Number(amount)
    if (!Number.isFinite(proposedAmount) || proposedAmount <= 0) {
      setError('Enter a rent amount greater than zero.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await createRentOffer(conversationId, proposedAmount)
      setAmount('')
      setOffers(await listRentOffers(conversationId))
    } catch (submitError) {
      logDevError('rent offer create', submitError)
      setError(getUserFacingError(submitError, 'Could not send the rent offer. Please try again.'))
    } finally {
      setSaving(false)
    }
  }

  async function respond(offerId, decision) {
    setSaving(true)
    setError('')
    try {
      await respondToRentOffer(offerId, decision)
      setOffers(await listRentOffers(conversationId))
    } catch (responseError) {
      logDevError('rent offer response', responseError)
      setError(getUserFacingError(responseError, 'Could not update the rent offer. Please try again.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="rent-offers" aria-label="Rent offers">
      <div className="rent-offers__heading">
        <h4>Rent offers</h4>
        <span>Negotiate directly</span>
      </div>
      {offers.length > 0 && (
        <ol className="rent-offers__history">
          {offers.map((offer) => (
            <li className="rent-offers__item" key={offer.id}>
              <div>
                <strong>₹{Number(offer.offered_rent).toLocaleString('en-IN')} / month</strong>
                <span>{offer.created_by === userId ? 'Your offer' : 'Their offer'} · {OFFER_STATUS_LABELS[offer.status]}</span>
              </div>
              {offer.status === 'pending' && offer.created_by !== userId && (
                <div className="rent-offers__actions">
                  <Button type="button" disabled={saving} onClick={() => respond(offer.id, 'accepted')}>Accept</Button>
                  <Button type="button" variant="secondary" disabled={saving} onClick={() => respond(offer.id, 'rejected')}>Decline</Button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {pendingFromMe ? (
        <p className="rent-offers__waiting">Your offer is waiting for a response.</p>
      ) : (
        <form className="rent-offers__form" onSubmit={submitOffer}>
          <label htmlFor={`rent-offer-${conversationId}`}>
            {pendingFromOther ? 'Counter with your monthly rent' : 'Propose monthly rent'}
          </label>
          <div>
            <span aria-hidden="true">₹</span>
            <input
              id={`rent-offer-${conversationId}`}
              type="number"
              min="1"
              step="1"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="e.g. 12000"
              required
            />
            <Button type="submit" disabled={saving}>{pendingFromOther ? 'Counter' : 'Send offer'}</Button>
          </div>
        </form>
      )}
      {error && <p className="rent-offers__error" role="alert">{error}</p>}
    </section>
  )
}

export default RentOfferPanel
