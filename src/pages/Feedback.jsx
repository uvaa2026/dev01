import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { api, ApiError } from '../lib/api.js'
import PageHeader from '../components/PageHeader.jsx'

// "UVAA pilot: Feedback" — replaces the standalone Google Form of the same
// name (https://docs.google.com/forms/d/1FbO_sd6f4JYPtjbR4MofZa1lrZvx7miMmz_BqhbzJG0)
// with an in-app page so answers land in the same database as everything
// else, rather than a separate Google Sheet. Question order, wording, and
// required/optional status below are carried over from that form exactly
// (see migration 028_pilot_feedback.sql and routes/feedback.js on the API
// for the matching backend). Requires a signed-in respondent session (see
// routes/feedback.js's comment on why) — Name/Email are prefilled from the
// account but stay editable, since the form asks for them explicitly.
//
// One submission per respondent, enforced by the API (409 on a second
// attempt) — GET /feedback/me is checked on load so a respondent who
// already submitted sees a thank-you state instead of the form, rather
// than filling it out again only to hit the 409 at the end.

const LENGTH_OPTIONS = [
  { value: 'TOO_LONG', text: 'Too long' },
  { value: 'A_LITTLE_LONG', text: 'A little long, but it is fine' },
  { value: 'ABOUT_RIGHT', text: 'About right' },
  { value: 'COULD_BE_LONGER', text: 'Could have been longer' },
]

const RECOMMEND_OPTIONS = [
  { value: 'YES', text: 'Yes' },
  { value: 'MAYBE', text: 'May be' },
  { value: 'NO', text: 'No' },
]

const QUOTE_OPTIONS = [
  { value: 'YES_NAMED', text: 'Yes, with my name and role' },
  { value: 'YES_ANONYMOUS', text: 'Yes, anonymously' },
  { value: 'NO', text: 'No, this is for feedback only' },
]

const COACHING_OPTIONS = [
  { value: 'YES', text: 'Yes' },
  { value: 'NO', text: 'No' },
  { value: 'MAYBE_LATER', text: 'May be later' },
]

function ChoiceQuestion({ name, label, required, options, value, onChange }) {
  return (
    <div className="field">
      <label>{label}{required && <span className="required-star">*</span>}</label>
      <div className="option-list" role="radiogroup" aria-label={label}>
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={value === opt.value}
            className={`option${value === opt.value ? ' selected' : ''}`}
            onClick={() => onChange(name, opt.value)}
          >
            <span className="option-text">{opt.text}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function ScaleQuestion({ name, label, required, lowLabel, highLabel, value, onChange }) {
  return (
    <div className="field">
      <label>{label}{required && <span className="required-star">*</span>}</label>
      <div className="scale-row">
        <span className="scale-end-label">{lowLabel}</span>
        <div className="scale-options" role="radiogroup" aria-label={label}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={value === n}
              className={`scale-option${value === n ? ' selected' : ''}`}
              onClick={() => onChange(name, n)}
            >
              {n}
            </button>
          ))}
        </div>
        <span className="scale-end-label">{highLabel}</span>
      </div>
    </div>
  )
}

const EMPTY_FORM = {
  fullName: '',
  email: '',
  lengthFeeling: '',
  scenariosClarity: 0,
  scenariosRealism: 0,
  reportUsefulness: 0,
  wouldRecommend: '',
  changeSuggestion: '',
  experienceDescription: '',
  mayQuote: '',
  quoteNameRole: '',
  wantsCoaching: '',
}

export default function Feedback() {
  const { user } = useAuth()
  // status: 'loading' | 'form' | 'already-submitted' | 'submitted'
  const [status, setStatus] = useState('loading')
  const [form, setForm] = useState(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!user) return
    setForm((f) => ({ ...f, fullName: f.fullName || user.fullName, email: f.email || user.email }))
  }, [user])

  useEffect(() => {
    let cancelled = false
    api
      .getFeedbackStatus()
      .then((data) => { if (!cancelled) setStatus(data.submitted ? 'already-submitted' : 'form') })
      .catch(() => { if (!cancelled) setStatus('form') })
    return () => { cancelled = true }
  }, [])

  function update(name, value) {
    setForm((f) => ({ ...f, [name]: value }))
  }

  function handleTextChange(e) {
    update(e.target.name, e.target.value)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)

    // Light client-side check for the form's required questions, mirroring
    // which ones the Google Form marked with *. The API validates the same
    // thing again regardless (see feedbackSchema in lib/validation.js).
    if (!form.fullName.trim()) return setError('Name is required.')
    if (!form.email.trim()) return setError('Email is required.')
    if (!form.lengthFeeling) return setError('Select how the length felt.')
    if (!form.scenariosClarity) return setError('Rate how clear the scenarios were.')
    if (!form.scenariosRealism) return setError('Rate how realistic the scenarios felt.')
    if (!form.reportUsefulness) return setError('Rate how useful your report was.')
    if (!form.wouldRecommend) return setError('Select whether you would recommend UVAA.')
    if (!form.wantsCoaching) return setError('Select an option for the development plan / coaching question.')

    setSubmitting(true)
    try {
      await api.submitFeedback({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        lengthFeeling: form.lengthFeeling,
        scenariosClarity: form.scenariosClarity,
        scenariosRealism: form.scenariosRealism,
        reportUsefulness: form.reportUsefulness,
        wouldRecommend: form.wouldRecommend,
        changeSuggestion: form.changeSuggestion.trim() || undefined,
        experienceDescription: form.experienceDescription.trim() || undefined,
        mayQuote: form.mayQuote || undefined,
        quoteNameRole: form.quoteNameRole.trim() || undefined,
        wantsCoaching: form.wantsCoaching,
      })
      setStatus('submitted')
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setStatus('already-submitted')
      } else {
        setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (status === 'loading') return null

  if (status === 'already-submitted' || status === 'submitted') {
    return (
      <>
        <PageHeader
          eyebrow="Pilot feedback"
          title="Thank you."
          lead="Your feedback has already been recorded for this account. We read every response — it shapes the next version."
        />
        <section>
          <div className="auth-shell" style={{ gridTemplateColumns: '1fr' }}>
            <div className="auth-main">
              <div className="auth-card" style={{ textAlign: 'center' }}>
                <div className="status-msg success" style={{ display: 'block' }} role="status">
                  {status === 'submitted'
                    ? "Thank you for taking part in the UVAA pilot. We've recorded your feedback."
                    : "You've already submitted feedback for this account — thank you."}
                </div>
                <Link to="/my-page" className="btn btn-primary btn-block" style={{ marginTop: '20px' }}>
                  Back to My Page
                </Link>
              </div>
            </div>
          </div>
        </section>
      </>
    )
  }

  return (
    <>
      <PageHeader
        eyebrow="Pilot feedback"
        title="UVAA pilot: Feedback"
        lead="Thank you for taking part in the UVAA pilot. This takes about two minutes, and your answers will shape the next version. You don't need to share your results or report."
      />

      <section>
        <div className="auth-shell" style={{ gridTemplateColumns: '1fr', maxWidth: 640, margin: '0 auto' }}>
          <div className="auth-main">
            <form className="auth-card" onSubmit={handleSubmit} noValidate>
              <div className="field">
                <label htmlFor="fullName">Name<span className="required-star">*</span></label>
                <input
                  className="input" type="text" id="fullName" name="fullName"
                  value={form.fullName} onChange={handleTextChange} required
                />
              </div>

              <div className="field">
                <label htmlFor="email">Email<span className="required-star">*</span></label>
                <input
                  className="input" type="email" id="email" name="email"
                  value={form.email} onChange={handleTextChange} required
                />
              </div>

              <ChoiceQuestion
                name="lengthFeeling" label="1. How did the length feel?" required
                options={LENGTH_OPTIONS} value={form.lengthFeeling} onChange={update}
              />

              <ScaleQuestion
                name="scenariosClarity" label="2. How clear were the scenarios?" required
                lowLabel="Often confusing" highLabel="Very clear"
                value={form.scenariosClarity} onChange={update}
              />

              <ScaleQuestion
                name="scenariosRealism" label="3. How realistic did the scenarios feel for decisions you face at work?" required
                lowLabel="Not" highLabel="Very realistic"
                value={form.scenariosRealism} onChange={update}
              />

              <ScaleQuestion
                name="reportUsefulness" label="4. How useful was your report?" required
                lowLabel="Not" highLabel="Very useful"
                value={form.reportUsefulness} onChange={update}
              />

              <ChoiceQuestion
                name="wouldRecommend" label="5. Would you recommend UVAA to a colleague or leader?" required
                options={RECOMMEND_OPTIONS} value={form.wouldRecommend} onChange={update}
              />

              <div className="field">
                <label htmlFor="changeSuggestion">6. What is one thing we should change?</label>
                <textarea
                  className="input" id="changeSuggestion" name="changeSuggestion" rows={4}
                  value={form.changeSuggestion} onChange={handleTextChange}
                />
              </div>

              <div className="field">
                <label htmlFor="experienceDescription">7. In a line or two, how would you describe your experience of UVAA?</label>
                <textarea
                  className="input" id="experienceDescription" name="experienceDescription" rows={4}
                  value={form.experienceDescription} onChange={handleTextChange}
                />
              </div>

              <ChoiceQuestion
                name="mayQuote" label="8. May we quote this?"
                options={QUOTE_OPTIONS} value={form.mayQuote} onChange={update}
              />

              <div className="field">
                <label htmlFor="quoteNameRole">9. Name and role to show</label>
                <input
                  className="input" type="text" id="quoteNameRole" name="quoteNameRole"
                  value={form.quoteNameRole} onChange={handleTextChange}
                />
              </div>

              <ChoiceQuestion
                name="wantsCoaching"
                label="10. Tick if you'd like to hear about a development plan and personal coaching with Dr. Sayee (offered separately)"
                required
                options={COACHING_OPTIONS} value={form.wantsCoaching} onChange={update}
              />

              {error && (
                <div className="status-msg error" style={{ display: 'block' }} role="alert">{error}</div>
              )}

              <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={submitting}>
                {submitting ? 'Submitting…' : 'Submit feedback'}
              </button>
            </form>
          </div>
        </div>
      </section>
    </>
  )
}
