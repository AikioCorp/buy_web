import React, { useEffect, useId, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Info,
  Loader2,
  Mail,
  RotateCcw,
  UserCheck,
} from 'lucide-react'
import { useAuthStore } from '../stores/authStore'
import { getDisplayEmail, isSyntheticPhoneEmail } from '../lib/userContact'
import { newsletterService } from '../lib/api/newsletterService'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const MAX_EMAIL_LENGTH = 254

export interface NewsletterSubscribeFormProps {
  source?: string
  variant?: 'deals' | 'homepage'
  accentBg?: string
  accentText?: string
  tone?: 'dark' | 'light'
}

type FeedbackState = {
  type: 'success' | 'already_subscribed' | 'error'
  text: string
  canRetry?: boolean
}

function getFriendlyErrorMessage(err: unknown): string {
  const status = typeof (err as { status?: unknown })?.status === 'number'
    ? (err as { status: number }).status
    : undefined
  const rawMessage = err instanceof Error ? err.message.trim() : ''
  const lower = rawMessage.toLowerCase()

  if (
    status === 0 ||
    lower === 'failed to fetch' ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('erreur réseau')
  ) {
    return 'Connexion au serveur impossible pour le moment. Vérifiez votre connexion puis réessayez.'
  }

  if (status === 429) {
    return 'Trop de tentatives. Veuillez patienter une minute avant de réessayer.'
  }

  if (
    status === 503 ||
    status === 500 ||
    lower.includes('temporairement indisponible') ||
    lower.includes('not initialized')
  ) {
    return 'Le service newsletter est temporairement indisponible. Veuillez réessayer dans quelques instants.'
  }

  if (status === 400) {
    return rawMessage || 'Veuillez saisir une adresse email valide.'
  }

  return rawMessage || "Impossible d'enregistrer votre inscription pour le moment."
}

export const NewsletterSubscribeForm: React.FC<NewsletterSubscribeFormProps> = ({
  source = 'homepage',
  variant = 'deals',
  accentBg,
  accentText,
  tone = 'dark',
}) => {
  const user = useAuthStore((state) => state.user)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)

  const reactId = useId()
  const inputId = `newsletter-email-${variant}-${reactId}`
  const feedbackId = `newsletter-feedback-${variant}-${reactId}`
  const hintId = `newsletter-hint-${variant}-${reactId}`

  const accountKey =
    isAuthenticated && user
      ? String((user as { id?: string | number; user_id?: string | number }).id ??
          (user as { user_id?: string | number }).user_id ??
          'authenticated')
      : null

  const candidateEmail = isAuthenticated && user ? getDisplayEmail(user.email) : null
  const accountEmail =
    candidateEmail &&
    candidateEmail.length <= MAX_EMAIL_LENGTH &&
    EMAIL_REGEX.test(candidateEmail)
      ? candidateEmail
      : null

  const isPhoneOnlyAccount = Boolean(
    isAuthenticated &&
      user &&
      (!user.email || !user.email.trim() || isSyntheticPhoneEmail(user.email))
  )

  const [email, setEmail] = useState<string>(() => accountEmail ?? '')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<FeedbackState | null>(null)
  const [confirmedEmail, setConfirmedEmail] = useState<string | null>(null)

  const submittingRef = useRef(false)
  const previousAccountKeyRef = useRef<string | null>(accountKey)
  const isManuallyEditedRef = useRef(false)
  const lastAutoFilledEmailRef = useRef<string | null>(accountEmail)

  useEffect(() => {
    const accountChanged = previousAccountKeyRef.current !== accountKey

    if (accountChanged) {
      previousAccountKeyRef.current = accountKey
      isManuallyEditedRef.current = false
      setFeedback(null)
      setConfirmedEmail(null)

      const nextEmail = accountEmail ?? ''
      setEmail(nextEmail)
      lastAutoFilledEmailRef.current = accountEmail
      return
    }

    if (!accountKey || !accountEmail || isManuallyEditedRef.current) {
      return
    }

    setEmail((current) => {
      if (!current.trim() || current === lastAutoFilledEmailRef.current) {
        lastAutoFilledEmailRef.current = accountEmail
        return accountEmail
      }
      return current
    })
  }, [accountKey, accountEmail])

  const normalizedCurrentEmail = email.trim().toLowerCase()
  const isUsingAccountEmail = Boolean(
    accountEmail && normalizedCurrentEmail === accountEmail.toLowerCase()
  )
  const isConfirmedForCurrentEmail = Boolean(
    confirmedEmail && normalizedCurrentEmail === confirmedEmail
  )

  const handleChange = (nextValue: string) => {
    isManuallyEditedRef.current = true
    setEmail(nextValue)
    if (feedback) {
      setFeedback(null)
    }
    if (confirmedEmail && nextValue.trim().toLowerCase() !== confirmedEmail) {
      setConfirmedEmail(null)
    }
  }

  const handleUseAccountEmail = () => {
    if (!accountEmail || isSubmitting) return
    isManuallyEditedRef.current = false
    lastAutoFilledEmailRef.current = accountEmail
    setEmail(accountEmail)
    setFeedback(null)
    if (confirmedEmail && accountEmail.toLowerCase() !== confirmedEmail) {
      setConfirmedEmail(null)
    }
  }

  const executeSubscribe = async () => {
    if (submittingRef.current) return

    const trimmed = email.trim()
    const normalized = trimmed.toLowerCase()

    if (
      !trimmed ||
      trimmed.length > MAX_EMAIL_LENGTH ||
      !EMAIL_REGEX.test(trimmed) ||
      isSyntheticPhoneEmail(trimmed)
    ) {
      setFeedback({
        type: 'error',
        text: isSyntheticPhoneEmail(trimmed)
          ? 'Veuillez saisir une adresse email personnelle valide.'
          : 'Veuillez saisir une adresse email valide.',
        canRetry: false,
      })
      return
    }

    submittingRef.current = true
    setIsSubmitting(true)
    setFeedback(null)

    try {
      const res = await newsletterService.subscribe(normalized, source)
      const isAlready = Boolean(res.alreadySubscribed || res.already_subscribed)

      setConfirmedEmail(normalized)

      if (isAlready) {
        setFeedback({
          type: 'already_subscribed',
          text: `L'adresse ${normalized} est déjà inscrite à notre newsletter.`,
        })
      } else {
        setFeedback({
          type: 'success',
          text: `Inscription confirmée pour ${normalized}. Vous recevrez nos offres exclusives.`,
        })
        if (!accountEmail) {
          isManuallyEditedRef.current = false
        }
      }
    } catch (err: unknown) {
      setConfirmedEmail(null)
      setFeedback({
        type: 'error',
        text: getFriendlyErrorMessage(err),
        canRetry: true,
      })
    } finally {
      submittingRef.current = false
      setIsSubmitting(false)
    }
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    void executeSubscribe()
  }

  const isHomepage = variant === 'homepage'
  const isLightSurface = tone === 'light'
  const radiusClass = isHomepage ? 'rounded-full' : 'rounded-xl'
  const containerAlignment = isHomepage ? 'max-w-xl mx-auto' : 'max-w-2xl'
  const hasError = feedback?.type === 'error'
  const describedByIds = [
    accountEmail || isPhoneOnlyAccount ? hintId : null,
    feedback ? feedbackId : null,
  ]
    .filter(Boolean)
    .join(' ')

  const buttonStyle =
    !isHomepage
      ? {
          backgroundColor: accentBg || '#e8d20c',
          color: accentText || '#0f4c2b',
        }
      : undefined

  return (
    <div className={containerAlignment}>
      <form
        onSubmit={handleSubmit}
        noValidate
        aria-busy={isSubmitting}
        className="flex flex-col sm:flex-row gap-3 items-stretch"
      >
        <label htmlFor={inputId} className="sr-only">
          Adresse email pour la newsletter
        </label>

        <div className="relative flex-1 min-w-0">
          <Mail
            aria-hidden="true"
            className="w-4 h-4 text-gray-400 pointer-events-none absolute left-4 top-1/2 -translate-y-1/2"
          />
          <input
            id={inputId}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            spellCheck={false}
            value={email}
            onChange={(e) => handleChange(e.target.value)}
            disabled={isSubmitting}
            placeholder="Votre adresse email"
            aria-invalid={hasError ? 'true' : 'false'}
            aria-describedby={describedByIds || undefined}
            className={`w-full min-h-[48px] pl-11 pr-4 py-3 ${radiusClass} bg-white text-gray-900 placeholder:text-gray-400 shadow-sm border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f4d35e] disabled:opacity-75 disabled:cursor-not-allowed ${
              hasError
                ? 'border-red-400 ring-2 ring-red-300/60'
                : isConfirmedForCurrentEmail
                  ? 'border-emerald-400'
                  : 'border-white/80'
            }`}
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting || isConfirmedForCurrentEmail}
          style={buttonStyle}
          className={`min-h-[48px] shrink-0 inline-flex items-center justify-center gap-2 px-7 py-3 ${radiusClass} font-bold shadow-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-white/90 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent disabled:opacity-75 disabled:cursor-not-allowed ${
            isHomepage
              ? 'bg-yellow-400 text-green-950 hover:bg-yellow-300 active:scale-[0.99]'
              : 'hover:brightness-95 active:scale-[0.99]'
          }`}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Inscription...</span>
            </>
          ) : isConfirmedForCurrentEmail ? (
            <>
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Inscrit</span>
            </>
          ) : (
            <span>S&apos;inscrire</span>
          )}
        </button>
      </form>

      {/* Contexte compte connecté (sans inscription automatique) */}
      {(accountEmail || isPhoneOnlyAccount) && (
        <div
          id={hintId}
          className={`mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${
            isHomepage ? 'justify-center' : 'justify-start'
          } ${isLightSurface ? 'text-gray-700' : 'text-white/85'}`}
        >
          {accountEmail && isUsingAccountEmail ? (
            <>
              <UserCheck className="w-3.5 h-3.5 shrink-0 opacity-90" aria-hidden="true" />
              <span>
                Email de votre compte prérempli — modifiable avant validation.
              </span>
            </>
          ) : accountEmail ? (
            <>
              <span>Vous utilisez une autre adresse.</span>
              <button
                type="button"
                onClick={handleUseAccountEmail}
                disabled={isSubmitting}
                className={`underline underline-offset-2 font-semibold transition-opacity hover:opacity-100 disabled:opacity-50 ${
                  isLightSurface ? 'text-gray-900' : 'text-[#f4d35e]'
                }`}
              >
                Utiliser mon email de compte
              </button>
            </>
          ) : (
            <span>
              Compte connecté par téléphone : saisissez votre adresse email pour recevoir nos offres.
            </span>
          )}
        </div>
      )}

      {/* Retour d'état fiable (uniquement après validation ou réponse API) */}
      {feedback && (
        <div
          id={feedbackId}
          role={feedback.type === 'error' ? 'alert' : 'status'}
          aria-live={feedback.type === 'error' ? 'assertive' : 'polite'}
          className={`mt-3 rounded-xl px-4 py-3 text-sm font-medium border flex flex-col sm:flex-row sm:items-center gap-2.5 ${
            isHomepage ? 'text-left max-w-xl mx-auto' : 'text-left'
          } ${
            feedback.type === 'error'
              ? isLightSurface
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-red-950/75 border-red-300/40 text-red-50'
              : feedback.type === 'already_subscribed'
                ? isLightSurface
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-black/30 border-[#f4d35e]/45 text-[#fef3c7]'
                : isLightSurface
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-emerald-950/70 border-emerald-300/40 text-emerald-50'
          }`}
        >
          <div className="flex items-start sm:items-center gap-2.5 flex-1 min-w-0">
            {feedback.type === 'error' ? (
              <AlertCircle
                className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${isLightSurface ? 'text-red-600' : 'text-red-300'}`}
                aria-hidden="true"
              />
            ) : feedback.type === 'already_subscribed' ? (
              <Info
                className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${isLightSurface ? 'text-amber-600' : 'text-[#f4d35e]'}`}
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${isLightSurface ? 'text-emerald-600' : 'text-emerald-300'}`}
                aria-hidden="true"
              />
            )}
            <span className="break-words">{feedback.text}</span>
          </div>

          {feedback.type === 'error' && feedback.canRetry && (
            <button
              type="button"
              onClick={() => void executeSubscribe()}
              disabled={isSubmitting}
              className={`shrink-0 self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                isLightSurface
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Réessayer</span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default NewsletterSubscribeForm
