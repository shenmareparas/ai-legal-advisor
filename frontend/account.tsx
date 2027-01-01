import React, { useEffect, useRef, useState } from 'react'
import { initializeApp } from 'firebase/app'
import { EmailAuthProvider, linkWithPopup, reauthenticateWithCredential, reload, unlink } from 'firebase/auth'
import { createUserWithEmailAndPassword, getAuth, GoogleAuthProvider, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signOut, updateProfile, type User } from 'firebase/auth'
import { FileList } from './documents'
import config from './firebase-config.json'
import type { SavedChat } from './history'

const app = initializeApp(config)
const auth = getAuth(app)
let authReady = false
const History = React.lazy(() => import('./history'))

function googleProvider() {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({prompt: 'select_account'})
  return provider
}

function googleMessage(error: unknown, linking = false) {
  switch ((error as {code?: string})?.code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request': return 'Google sign-in cancelled.'
    case 'auth/popup-blocked': return 'Allow pop-ups for this site and try again.'
    case 'auth/network-request-failed': return 'Check your connection and try again.'
    case 'auth/requires-recent-login': return 'Log in again before linking Google.'
    case 'auth/unauthorized-domain':
    case 'auth/operation-not-allowed': return 'Google sign-in is unavailable on this site. Use email instead.'
    case 'auth/credential-already-in-use':
    case 'auth/email-already-in-use':
    case 'auth/account-exists-with-different-credential':
      return linking ? 'That Google account belongs to another account. Choose a different one.'
        : 'Log in with your existing method, then select Link Google account in your profile.'
    default: return linking ? 'Could not link Google. Try again.' : 'Google sign-in failed. Try again or use email.'
  }
}

function googleIdentity(user: User) {
  return user.providerData.find(provider => provider.providerId === GoogleAuthProvider.PROVIDER_ID)
}

export function Session({children, fallback = <p className="loading">Opening chat…</p>}: {
  children: (user: User | null) => React.ReactNode
  fallback?: React.ReactNode
}) {
  const [user, setUser] = useState<User | null>(() => authReady ? auth.currentUser : undefined)
  useEffect(() => onAuthStateChanged(auth, current => { authReady = true; setUser(current) }), [])
  return user === undefined ? fallback :
    <React.Fragment key={user?.uid ?? 'guest'}>{children(user)}</React.Fragment>
}

export type Props = {
  user: User | null
  busy: boolean
  active: string
  openChat: (chat: SavedChat) => void
  reset: () => void
  hasDraft: boolean
}

function Profile({user, busy, hasDraft}: Pick<Props, 'user' | 'busy' | 'hasDraft'>) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(user?.displayName ?? '')
  const [draft, setDraft] = useState(name)
  const [editing, setEditing] = useState(false)
  const editButton = useRef<HTMLButtonElement>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [admin, setAdmin] = useState(false)
  const [linked, setLinked] = useState(() => user && googleIdentity(user))
  const [linking, setLinking] = useState(false)
  const [confirmUnlink, setConfirmUnlink] = useState(false)
  const hasPassword = user?.providerData.some(p => p.providerId === EmailAuthProvider.PROVIDER_ID)
  async function unlinkGoogle(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user?.email || !linked || !hasPassword || linking || busy || auth.currentUser?.uid !== user.uid) return
    const form = event.currentTarget
    const password = String(new FormData(form).get('password') ?? '')
    form.reset()
    setLinking(true)
    setNotice('')
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password))
      await reload(user)
      const current = googleIdentity(user)
      if (current?.uid !== linked.uid || auth.currentUser?.uid !== user.uid ||
          !user.providerData.some(p => p.providerId === EmailAuthProvider.PROVIDER_ID)) {
        setLinked(current)
        setConfirmUnlink(false)
        setNotice('Your sign-in methods changed. Review them before trying again.')
        return
      }
      await unlink(user, GoogleAuthProvider.PROVIDER_ID)
      setLinked(undefined)
      setConfirmUnlink(false)
      setNotice('Google unlinked. Use your email and password to log in.')
    } catch (error) {
      const code = (error as {code?: string})?.code
      setNotice(code === 'auth/invalid-credential' || code === 'auth/wrong-password'
        ? 'Could not verify your password. Try again.'
        : code === 'auth/too-many-requests' ? 'Too many attempts. Try again later.'
        : 'Could not confirm unlinking. Refresh your profile and try again.')
    } finally { setLinking(false) }
  }
  async function linkGoogle() {
    if (!user || linking || linked || auth.currentUser?.uid !== user.uid) return
    setLinking(true)
    setNotice('')
    try {
      const result = await linkWithPopup(user, googleProvider())
      setLinked(googleIdentity(result.user))
      setName(result.user.displayName ?? '')
      setNotice('Google linked. You can now log in with either method.')
    } catch (error) {
      if ((error as {code?: string})?.code === 'auth/provider-already-linked') {
        try {
          await reload(user)
          setLinked(googleIdentity(user))
        } catch { setNotice('Reopen the app to refresh your sign-in methods.') }
      } else setNotice(googleMessage(error, true))
    } finally { setLinking(false) }
  }
  useEffect(()=>{
    if (user) user.getIdTokenResult().then(token=>setAdmin(token.claims.admin===true)).catch(()=>setAdmin(false))
  },[user])
  if (!user) return <button className="account-trigger" disabled={busy} onClick={() => {
    if (!hasDraft || confirm('Leave this guest chat? Unsaved messages and drafts will be lost.')) location.assign('/login')
  }}>Log in</button>

  const label = name || user.email?.split('@')[0] || 'Account'
  const avatar = <span className="avatar" aria-hidden="true">{label.split(/\s+/).slice(0,2).map(word => word[0]).join('').toUpperCase()}</span>
  function finishEditing() {
    setEditing(false)
    requestAnimationFrame(() => editButton.current?.focus({preventScroll:true}))
  }
  function cancelEditing() {
    setNotice('')
    finishEditing()
  }
  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!user || !draft.trim() || draft.trim() === name || saving) return
    setSaving(true)
    try {
      await updateProfile(user, {displayName: draft.trim()})
      setName(draft.trim())
      finishEditing()
      setNotice('Profile saved.')
    } catch { setNotice('Could not save your name. Try again.') }
    finally { setSaving(false) }
  }

  return <>
    <button className="profile-trigger" aria-label="View profile" onClick={() => {
      setEditing(false)
      setNotice('')
      dialog.current?.showModal()
    }}>
      {avatar}<span><strong>{label}</strong><small>View profile</small></span><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6"/></svg>
    </button>
    <dialog className="account" ref={dialog} aria-labelledby="profile-title" onClose={() => setConfirmUnlink(false)} onCancel={event => {
      if (linking) event.preventDefault()
      else if (editing) {
        event.preventDefault()
        if (!saving) cancelEditing()
      }
    }}>
      <button className="close" aria-label="Close profile" disabled={saving || linking} onClick={() => dialog.current?.close()}>×</button>
      <h2 id="profile-title">Your profile</h2>
      <div className="identity">
        {avatar}
        <div className="identity-details">
          {editing ? (
            <form onSubmit={save}>
              <label htmlFor="display-name">Display name</label>
              <input id="display-name" autoComplete="nickname" maxLength={60} placeholder="Your name"
                autoFocus onFocus={event => event.target.select()} readOnly={saving} value={draft}
                onChange={event => {setDraft(event.target.value); setNotice('')}}/>
              <div className="name-actions">
                <button type="button" disabled={saving} onClick={cancelEditing}>Cancel</button>
                <button className="primary" disabled={saving || !draft.trim() || draft.trim() === name}>
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          ) : (
            <div className="name-row">
              <strong>{label}</strong>
              <button className="edit-name" disabled={linking || confirmUnlink} ref={editButton} aria-label="Edit display name" onClick={() => {
                setDraft(name)
                setNotice('')
                setEditing(true)
              }}>
                <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                  <path d="m4 15 12-12a2.8 2.8 0 0 1 4 4L8 19l-5 1 1-5ZM14 5l4 4"/>
                </svg>
                Edit
              </button>
            </div>
          )}
          <p>{user.email}</p>
          {user.metadata.creationTime && <small>Member since {new Date(user.metadata.creationTime).toLocaleDateString(undefined,{month:'long',year:'numeric'})}</small>}
          {notice && <p role="status">{notice}</p>}
        </div>
      </div>
      <section className="google-connection" aria-label="Google sign-in">
        {linked ? <>
          <strong>Google linked</strong><p>{linked.email}</p>
          {!hasPassword || !user.email ? <p>Google is your only sign-in method. Set up a password before unlinking.</p>
            : confirmUnlink ? <form onSubmit={unlinkGoogle}>
              <p>Disconnect Google from this profile? Your chats, cases and files will stay with {user.email}.</p>
              <label htmlFor="unlink-password">Confirm your app password</label>
              <input id="unlink-password" name="password" type="password" autoComplete="current-password" autoFocus required disabled={linking}/>
              <div className="name-actions">
                <button type="button" disabled={linking} onClick={() => {setConfirmUnlink(false); setNotice('')}}>Cancel</button>
                <button className="primary" disabled={linking || busy}>{linking ? 'Unlinking…' : 'Confirm unlink'}</button>
              </div>
            </form>
            : <button className="google-login" disabled={busy || editing || linking}
                onClick={() => {setNotice(''); setConfirmUnlink(true)}}>Unlink Google account</button>}
        </> : <>
          <strong>Google sign-in</strong>
          <p>Choose a Google account you own. It will have access to your chats, cases and files. You can still use your password.</p>
          <button className="google-login" disabled={busy || editing || linking} onClick={linkGoogle}>
            {linking ? 'Linking…' : 'Link Google account'}
          </button>
        </>}
      </section>
      <FileList busy={busy}/>
      {admin && <a href="/admin" onClick={event=>{
        if (busy || (hasDraft && !confirm('Leave this chat and discard unsaved changes?'))) event.preventDefault()
      }}>Administration →</a>}
      <button className="logout" disabled={busy || saving || linking} onClick={() => {
        if (!hasDraft || confirm('Log out and discard unsaved changes?')) {
          signOut(auth).catch(() => setNotice('Unable to log out. Try again.'))
        }
      }}>Log out</button>
    </dialog>
  </>
}

export function Account(props: Props) {
  const {user} = props
  useEffect(() => {
    if (new URLSearchParams(location.search).has('login')) {
      if (!user) return location.replace('/login')
      history.replaceState(null, '', '/chat')
    }
  }, [user])
  return <>
    {user ? (
      <section className="history" aria-label="Chat history">
        <React.Suspense fallback={<small>Loading chats…</small>}>
          <History {...props} user={user}/>
        </React.Suspense>
      </section>
    ) : <p className="guest-note"><strong>Keep your chats</strong>Log in to save conversations and continue on any device.</p>}
    <Profile {...props}/>
  </>
}

export function AuthForm({page}: {page: 'login' | 'signup' | 'reset'}) {
  const [waiting, setWaiting] = useState(false)
  const [notice, setNotice] = useState('')
  const [email, setEmail] = useState('')
  const [visible, setVisible] = useState(false)
  const title = page === 'login' ? 'Welcome back' : page === 'signup' ? 'Create your account' : 'Reset your password'
  useEffect(() => {
    document.title = title + ' · AI Legal Advisor'
    return onAuthStateChanged(auth, user => {
      if (user) location.replace(new URLSearchParams(location.search).has('admin') ? '/admin' : '/chat')
    })
  }, [title])

  async function google() {
    if (waiting) return
    setWaiting(true)
    setNotice('')
    try {
      await signInWithPopup(auth, googleProvider())
    } catch (error) {
      setNotice(googleMessage(error))
    } finally { setWaiting(false) }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (waiting) return
    const password = String(new FormData(event.currentTarget).get('password') ?? '')
    setWaiting(true)
    setNotice('')
    try {
      if (page === 'reset') {
        await sendPasswordResetEmail(auth, email.trim())
        setNotice('If this email has an account, a reset link is on its way.')
      } else if (page === 'signup') {
        await createUserWithEmailAndPassword(auth, email.trim(), password)
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password)
      }
    } catch (error) {
      const code = (error as {code?: string}).code
      setNotice(code === 'auth/too-many-requests' ? 'Too many attempts. Try again later.' :
        code === 'auth/network-request-failed' ? 'Check your connection and try again.' :
        page === 'login' ? 'Could not log in. Check your email and password.' :
        page === 'signup' ? 'Could not create this account. Try logging in or resetting your password.' :
        'Could not send the reset email. Try again later.')
    } finally { setWaiting(false) }
  }

  return <section className="auth-panel">
    <h1>{title}</h1>
    <p>{page === 'login' ? 'Log in to pick up where you left off.' : page === 'signup'
      ? 'Save your chats and revisit sources on any device.'
      : 'Enter your email to get a password reset link.'}</p>
    <form onSubmit={submit}>
      {page !== 'reset' && <>
        <button type="button" className="google-login" disabled={waiting} onClick={google}>
          Continue with Google
        </button>
        <p className="email-alternative">or use email</p>
      </>}
      <label htmlFor="email">Email address</label>
      <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com"
        value={email} onChange={e => setEmail(e.target.value)} required/>
      {page !== 'reset' && <>
        <div className="password-heading">
          <label htmlFor="password">Password</label>
          {page === 'login' && <a href="/forgot-password">Forgot password?</a>}
        </div>
        <div className="password-field">
          <input id="password" type={visible ? 'text' : 'password'} name="password" required
            autoComplete={page === 'signup' ? 'new-password' : 'current-password'}
            minLength={page === 'signup' ? 8 : 1} placeholder={page === 'signup' ? 'At least 8 characters' : 'Enter your password'}/>
          <button type="button" aria-controls="password" aria-label={visible ? 'Hide password' : 'Show password'}
            onClick={() => setVisible(value => !value)}>
            <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>
              {visible && <path d="M3 3L21 21"/>}
            </svg>
            {visible ? 'Hide' : 'Show'}
          </button>
        </div>
      </>}
      {notice && <p role="alert">{notice}</p>}
      <button type="submit" className="primary" disabled={waiting}>{waiting ? 'Please wait…' :
        page === 'login' ? 'Log in' : page === 'signup' ? 'Create account' : 'Send reset link'}</button>
    </form>
    <div className="auth-switch">{page === 'login' ? <>New here? <a href="/signup">Sign up</a></> :
      page === 'signup' ? <>Already have an account? <a href="/login">Log in</a></> : <a href="/login">Back to login</a>}</div>
    <a className="guest" href="/chat">Continue as guest →</a>
  </section>
}
