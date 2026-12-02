import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError } from '../../lib/api.js'

const LENGTH_LABELS = {
  TOO_LONG: 'Too long',
  A_LITTLE_LONG: 'A little long',
  ABOUT_RIGHT: 'About right',
  COULD_BE_LONGER: 'Could be longer',
}

const RECOMMEND_LABELS = { YES: 'Yes', MAYBE: 'May be', NO: 'No' }

const QUOTE_LABELS = {
  YES_NAMED: 'Yes, named',
  YES_ANONYMOUS: 'Yes, anonymous',
  NO: 'No',
}

const COACHING_LABELS = { YES: 'Yes', NO: 'No', MAYBE_LATER: 'May be later' }

// Super Admin view of every "UVAA pilot: Feedback" submission — see
// GET /admin/feedback in uvaa-api's routes/admin.js (requireAuth +
// requireAdmin, same gate as every other route in that file) and
// migration 028_pilot_feedback.sql for the underlying table. Follows the
// AdminUsers.jsx template (admin-shell / admin-nav-tabs / admin-table).
export default function AdminFeedback() {
  const [state, setState] = useState({ status: 'loading', feedback: [], error: null })

  useEffect(() => {
    let cancelled = false
    api
      .adminListFeedback()
      .then((data) => { if (!cancelled) setState({ status: 'ready', feedback: data.feedback, error: null }) })
      .catch((err) => {
        if (cancelled) return
        setState({
          status: 'error',
          feedback: [],
          error: err instanceof ApiError ? err.message : 'Could not load the feedback list.',
        })
      })
    return () => { cancelled = true }
  }, [])

  return (
    <div className="admin-shell container">
      <div className="admin-nav-tabs">
        <Link to="/admin/users" className="admin-nav-tab">Users</Link>
        <Link to="/admin/organisations" className="admin-nav-tab">Organisations</Link>
        <span className="admin-nav-tab active">Feedback</span>
      </div>

      <div className="admin-header">
        <div>
          <span className="eyebrow"><span className="dot"></span> Admin</span>
          <h1>Pilot feedback</h1>
          <p className="subtitle">
            {state.status === 'ready' ? `${state.feedback.length} submitted` : 'Loading…'}
          </p>
        </div>
      </div>

      {state.status === 'error' && (
        <div className="status-msg error" style={{ display: 'block' }} role="alert">{state.error}</div>
      )}

      {state.status === 'loading' && (
        <p style={{ color: 'var(--text-muted)' }}>Loading feedback…</p>
      )}

      {state.status === 'ready' && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Respondent</th>
                <th>Organisation</th>
                <th>Length</th>
                <th>Clarity / Realism / Usefulness</th>
                <th>Recommend</th>
                <th>Coaching?</th>
                <th>May quote?</th>
                <th>What to change</th>
                <th>Their experience, in their words</th>
                <th>Submitted</th>
              </tr>
            </thead>
            <tbody>
              {state.feedback.map((f) => (
                <tr key={f.id}>
                  <td style={{ whiteSpace: 'normal' }}>
                    <div style={{ fontWeight: 600 }}>{f.fullName}</div>
                    <div className="admin-table-muted">{f.email}</div>
                  </td>
                  <td>{f.organisationName}</td>
                  <td>{LENGTH_LABELS[f.lengthFeeling] || f.lengthFeeling}</td>
                  <td>{f.scenariosClarity} / {f.scenariosRealism} / {f.reportUsefulness}</td>
                  <td>{RECOMMEND_LABELS[f.wouldRecommend] || f.wouldRecommend}</td>
                  <td>{COACHING_LABELS[f.wantsCoaching] || f.wantsCoaching}</td>
                  <td>
                    {f.mayQuote ? (QUOTE_LABELS[f.mayQuote] || f.mayQuote) : <span className="admin-table-muted">—</span>}
                    {f.quoteNameRole && (
                      <div className="admin-table-muted" style={{ whiteSpace: 'normal' }}>{f.quoteNameRole}</div>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'normal', minWidth: 220, maxWidth: 320 }}>
                    {f.changeSuggestion || <span className="admin-table-muted">—</span>}
                  </td>
                  <td style={{ whiteSpace: 'normal', minWidth: 220, maxWidth: 320 }}>
                    {f.experienceDescription || <span className="admin-table-muted">—</span>}
                  </td>
                  <td className="admin-table-muted">{new Date(f.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
              {state.feedback.length === 0 && (
                <tr><td colSpan={10} className="admin-table-muted">No feedback submitted yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
