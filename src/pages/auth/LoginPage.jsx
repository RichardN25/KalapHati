import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useGroups } from '../../context/GroupsContext'

function FieldLabel({ htmlFor, children }) {
  return (
    <label
      htmlFor={htmlFor}
      className="text-label-sm text-on-surface-variant uppercase tracking-wider"
      style={{ display: 'block', marginBottom: '8px' }}
    >
      {children}
    </label>
  )
}

function IconInput({
  id,
  type = 'text',
  value,
  onChange,
  placeholder,
  icon,
  autoFocus = false,
  autoComplete,
  inputMode,
  maxLength,
  centered = false,
}) {
  return (
    <div className="group relative">
      <div
        className="pointer-events-none absolute inset-y-0 left-0 flex items-center text-zinc-400 transition-colors group-focus-within:text-primary-container"
        style={{ paddingLeft: '16px' }}
      >
        <span className="material-symbols-outlined text-lg">{icon}</span>
      </div>
      <input
        id={id}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete={autoComplete}
        inputMode={inputMode}
        maxLength={maxLength}
        className={`w-full rounded-lg border border-outline-variant bg-white/50 text-body-md text-on-surface leading-6 placeholder:text-zinc-300 transition-all focus:border-primary-container focus:outline-none focus:ring-0 ${centered ? 'text-center tracking-[0.45em]' : ''}`}
        style={{
          minHeight: '58px',
          paddingLeft: '44px',
          paddingRight: '16px',
          paddingTop: '16px',
          paddingBottom: '16px',
        }}
      />
    </div>
  )
}

export default function LoginPage() {
  const { checkUsername, register, login, isAuthenticated, loading } = useAuth()
  const { joinGroup } = useGroups()
  const navigate = useNavigate()

  const [step, setStep] = useState('username')
  const [username, setUsername] = useState('')
  const [userId, setUserId] = useState(null)
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!loading && isAuthenticated) {
    return <Navigate to="/dashboard" replace />
  }

  async function handleUsernameSubmit(e) {
    e.preventDefault()
    setError('')

    const trimmed = username.trim()
    if (!trimmed) {
      setError('Please enter a username.')
      return
    }
    if (trimmed.length < 3) {
      setError('Username must be at least 3 characters.')
      return
    }
    if (!/^[a-zA-Z0-9_]+$/.test(trimmed)) {
      setError('Username can only contain letters, numbers, and underscores.')
      return
    }

    setSubmitting(true)
    try {
      const result = await checkUsername(trimmed)
      if (result.exists) {
        setUserId(result.userId)
        setStep('pin-existing')
      } else {
        setStep('pin-new')
      }
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleRegister(e) {
    e.preventDefault()
    setError('')

    if (pin.length !== 4 || !/^\d{4}$/.test(pin)) {
      setError('PIN must be exactly 4 digits.')
      return
    }
    if (pin !== confirmPin) {
      setError('PINs do not match.')
      return
    }

    setSubmitting(true)
    try {
      await register(username, pin)
      const pendingCode = sessionStorage.getItem('pending_join_code')
      if (pendingCode) {
        sessionStorage.removeItem('pending_join_code')
        try {
          const group = await joinGroup(pendingCode)
          navigate(`/groups/${group.id}`, { replace: true })
          return
        } catch (err) {
          console.error(err)
        }
      }
      navigate('/dashboard')
    } catch (err) {
      setError(err.message || 'Failed to create account.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleLogin(e) {
    e.preventDefault()
    setError('')

    if (pin.length !== 4 || !/^\d{4}$/.test(pin)) {
      setError('PIN must be exactly 4 digits.')
      return
    }

    setSubmitting(true)
    try {
      await login(userId, pin)
      const pendingCode = sessionStorage.getItem('pending_join_code')
      if (pendingCode) {
        sessionStorage.removeItem('pending_join_code')
        try {
          const group = await joinGroup(pendingCode)
          navigate(`/groups/${group.id}`, { replace: true })
          return
        } catch (err) {
          console.error(err)
        }
      }
      navigate('/dashboard')
    } catch (err) {
      setError(err.message || 'Incorrect PIN.')
    } finally {
      setSubmitting(false)
    }
  }

  function handleBack() {
    setStep('username')
    setPin('')
    setConfirmPin('')
    setError('')
    setUserId(null)
  }

  const normalizedUsername = username.toLowerCase().trim()

  const title =
    step === 'username'
      ? 'Welcome to KalapHati'
      : step === 'pin-new'
        ? 'Create Your PIN'
        : 'Welcome Back!'

  const subtitle =
    step === 'username'
      ? 'Sign in to manage your group expenses effortlessly.'
      : step === 'pin-new'
        ? `Set a 4-digit PIN for @${normalizedUsername}`
        : `Enter your PIN for @${normalizedUsername}`

  const primaryButtonLabel =
    step === 'username'
      ? submitting
        ? 'Checking...'
        : 'Continue'
      : step === 'pin-new'
        ? submitting
          ? 'Creating Account...'
          : 'Create Account'
        : submitting
          ? 'Verifying...'
          : 'Sign In'

  const currentSubmitHandler =
    step === 'username'
      ? handleUsernameSubmit
      : step === 'pin-new'
        ? handleRegister
        : handleLogin

  const isUsernameStep = step === 'username'

  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-y-auto bg-white antialiased">
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-white">
        <div
          className="absolute -left-[10%] -top-[10%] h-[800px] w-[800px] rounded-full opacity-40 blur-[80px]"
          style={{
            background: 'linear-gradient(135deg, #ff5f00 0%, #ff8c4a 100%)',
            animation: 'drift 28s infinite alternate ease-in-out',
          }}
        />
        <div
          className="absolute -bottom-[5%] -right-[5%] h-[600px] w-[600px] rounded-full opacity-40 blur-[80px]"
          style={{
            background: 'linear-gradient(45deg, #ff5f00 0%, #ffdbce 100%)',
            animation: 'drift 22s infinite alternate ease-in-out',
            animationDelay: '-5s',
          }}
        />
        <div
          className="absolute left-[30%] top-[40%] h-[500px] w-[500px] rounded-full bg-primary-container opacity-20 blur-[80px]"
          style={{
            animation: 'drift 35s infinite alternate ease-in-out',
            animationDelay: '-12s',
          }}
        />
      </div>

      <main className="relative z-10 flex flex-1 items-center justify-center px-6 py-8 sm:py-0">
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundSize: '60px 60px',
            backgroundImage: 'radial-gradient(circle, rgba(166, 59, 0, 0.08) 1px, transparent 1px)',
          }}
        />

        <div className="relative z-10 w-full max-w-md animate-scale-in">
          <div
            className="rounded-xl border border-white/50 bg-white/80 backdrop-blur-xl"
            style={{
              boxShadow: '0px 20px 50px rgba(166, 59, 0, 0.12)',
              padding: '48px',
            }}
          >
            <div className="flex flex-col" style={{ gap: '32px' }}>
              <div className="text-center">
                <div
                  className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-primary-fixed"
                  style={{ marginBottom: '24px' }}
                >
                  <span className="material-symbols-outlined filled text-4xl text-primary-container">
                    account_balance_wallet
                  </span>
                </div>
                <h1
                  className="text-headline-lg text-on-surface"
                  style={{
                    maxWidth: '260px',
                    marginLeft: 'auto',
                    marginRight: 'auto',
                    marginBottom: '8px',
                  }}
                >
                  {title}
                </h1>
                <p
                  className="text-body-md text-secondary"
                  style={{ maxWidth: '350px', marginLeft: 'auto', marginRight: 'auto' }}
                >
                  {subtitle}
                </p>
              </div>

              {error && (
                <div className="animate-fade-in modal-error-box">
                  <span className="material-symbols-outlined">error</span>
                  <p>{error}</p>
                </div>
              )}

              <form onSubmit={currentSubmitHandler} className="flex flex-col" style={{ gap: '24px' }}>
                {isUsernameStep && (
                  <div className="flex flex-col">
                    <FieldLabel htmlFor="username">Username</FieldLabel>
                    <IconInput
                      id="username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="yourname"
                      icon="alternate_email"
                      autoFocus
                      autoComplete="username"
                    />
                  </div>
                )}

                {step === 'pin-new' && (
                  <>
                    <div className="flex flex-col">
                      <FieldLabel htmlFor="pin">Set your PIN</FieldLabel>
                      <IconInput
                        id="pin"
                        type="password"
                        value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="0000"
                        icon="lock"
                        autoFocus
                        inputMode="numeric"
                        maxLength={4}
                        centered
                      />
                    </div>

                    <div className="flex flex-col">
                      <FieldLabel htmlFor="confirmPin">Confirm PIN</FieldLabel>
                      <IconInput
                        id="confirmPin"
                        type="password"
                        value={confirmPin}
                        onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="0000"
                        icon="lock"
                        inputMode="numeric"
                        maxLength={4}
                        centered
                      />
                    </div>
                  </>
                )}

                {step === 'pin-existing' && (
                  <div className="flex flex-col">
                    <FieldLabel htmlFor="pin">Your PIN</FieldLabel>
                    <IconInput
                      id="pin"
                      type="password"
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="0000"
                      icon="lock"
                      autoFocus
                      inputMode="numeric"
                      maxLength={4}
                      centered
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-primary-container py-4 text-label-md text-white shadow-md transition-all hover:bg-primary hover:shadow-lg active:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
                  style={{ minHeight: '48px' }}
                >
                  {primaryButtonLabel}
                </button>

                {!isUsernameStep && (
                  <button
                    type="button"
                    onClick={handleBack}
                    className="text-body-sm text-secondary transition-colors hover:text-on-surface"
                  >
                    Back to username
                  </button>
                )}
              </form>

              <div className="flex items-center justify-center" style={{ gap: '8px' }}>
                <span className="h-1.5 w-1.5 rounded-full bg-primary-container" />
                <span className="text-label-sm text-zinc-400">Secure Fintech Standard Encryption</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
