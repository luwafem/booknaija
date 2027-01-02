import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useNoIndex } from '../hooks/useNoIndex';
import Modal from '../components/ui/Modal';

export default function DashboardLogin() {
  const navigate = useNavigate();
  useNoIndex();

  // Login states
  const [slug, setSlug] = useState('');
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [bizName, setBizName] = useState('');
  const [questions, setQuestions] = useState([]);
  const [activeQuestion, setActiveQuestion] = useState(null);
  const [code, setCode] = useState('');
  const [answer, setAnswer] = useState('');
  const [tempToken, setTempToken] = useState('');

  // Reset modal states
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetStep, setResetStep] = useState(1);
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetNewCode, setResetNewCode] = useState('');
  const [resetNewQ1, setResetNewQ1] = useState('');
  const [resetNewA1, setResetNewA1] = useState('');
  const [resetNewQ2, setResetNewQ2] = useState('');
  const [resetNewA2, setResetNewA2] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);

  const inputBase =
    "w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white placeholder:text-zinc-500 transition-colors focus:border-white/25 focus:outline-none focus:ring-2 focus:ring-white/10";

  function closeResetModal() {
    setShowResetModal(false);
    setResetStep(1);
    setResetEmail('');
    setResetOtp('');
    setResetNewCode('');
    setResetNewQ1('');
    setResetNewA1('');
    setResetNewQ2('');
    setResetNewA2('');
    setResetError('');
    setResetSuccess(false);
  }

  // ─── LOGIN: Step 1 – Get security questions ───
  async function handleSlugSubmit(e) {
    e.preventDefault();
    if (!slug.trim()) {
      setError('Please enter your business slug.');
      return;
    }
    const clean = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!clean) {
      setError('Invalid slug format.');
      return;
    }
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/.netlify/functions/get-dashboard-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Business not found.');
      }

      setBizName(data.name);
      setTempToken(data.token);

      const qs = [];
      if (data.security_question_1) qs.push(data.security_question_1);
      if (data.security_question_2) qs.push(data.security_question_2);
      if (qs.length === 0) {
        setActiveQuestion(null);
        setStep(2);
        setLoading(false);
        return;
      }
      const randIdx = Math.floor(Math.random() * qs.length);
      setActiveQuestion({ q: qs[randIdx], index: randIdx });
      setQuestions(qs);
      setStep(2);
    } catch (err) {
      setError(err.message || 'Failed to find business.');
    } finally {
      setLoading(false);
    }
  }

  // ─── LOGIN: Step 2 – Verify security code + answer ───
  async function handleSecuritySubmit(e) {
    e.preventDefault();
    setError('');
    if (!code.trim()) {
      setError('Security code is required.');
      return;
    }
    if (activeQuestion && !answer.trim()) {
      setError('Please answer the security question.');
      return;
    }
    setLoading(true);

    try {
      const payload = {
        slug: slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, ''),
        securityCode: code.trim(),
        securityQuestion: activeQuestion ? activeQuestion.q : null,
        securityAnswer: answer.trim().toLowerCase(),
        token: tempToken,
      };

      const res = await fetch('/.netlify/functions/dashboard-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Login failed.');
      }

      // ✅ Set sessionStorage flag so the dashboard knows we're authenticated
      sessionStorage.setItem('biz_auth_' + data.slug, 'true');

      navigate(`/dashboard/${data.slug}`);
    } catch (err) {
      setError(err.message || 'Invalid credentials.');
    } finally {
      setLoading(false);
    }
  }

  // ─── RESET: Send OTP ───
  async function handleSendOtp(e) {
    e.preventDefault();
    if (!resetEmail.trim()) {
      setResetError('Please enter your business email.');
      return;
    }
    setResetError('');
    setResetLoading(true);

    try {
      const res = await fetch('/.netlify/functions/send-reset-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send OTP.');
      }
      // ─── CRITICAL: check emailSent ───
      // The backend returns 200 even when Resend fails or RESEND_API_KEY
      // is missing (payload: { success: true, emailSent: false, emailError }).
      // Without this check, the user advances to the "Enter OTP" step and
      // waits forever for an email that was never sent.
      if (data.emailSent === false) {
        throw new Error(
          `Could not send the OTP email${data.emailError ? ` (${data.emailError})` : ''}. Please contact support at support@five9.com.ng.`
        );
      }
      setResetStep(2);
      setResetError('');
    } catch (err) {
      setResetError(err.message);
    } finally {
      setResetLoading(false);
    }
  }

  // ─── RESET: Verify OTP and update security details ───
  async function handleResetSubmit(e) {
    e.preventDefault();
    setResetError('');
    if (!resetOtp.trim()) {
      setResetError('Please enter the OTP sent to your email.');
      return;
    }
    if (!resetNewCode || resetNewCode.length !== 4) {
      setResetError('Please enter a 4-digit security code.');
      return;
    }
    if (!resetNewQ1 || !resetNewA1.trim() || !resetNewQ2 || !resetNewA2.trim()) {
      setResetError('Please select and answer both security questions.');
      return;
    }
    setResetLoading(true);

    try {
      const res = await fetch('/.netlify/functions/verify-reset-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: resetEmail.trim(),
          otp: resetOtp.trim(),
          newCode: resetNewCode,
          newQ1: resetNewQ1,
          newA1: resetNewA1.trim(),
          newQ2: resetNewQ2,
          newA2: resetNewA2.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to reset security details.');
      }
      setResetSuccess(true);
      setTimeout(() => {
        setShowResetModal(false);
        setStep(1);
        setSlug('');
        setCode('');
        setAnswer('');
        setError('');
        setResetSuccess(false);
        setResetStep(1);
        setResetEmail('');
        setResetOtp('');
        setResetNewCode('');
        setResetNewQ1('');
        setResetNewA1('');
        setResetNewQ2('');
        setResetNewA2('');
      }, 2000);
    } catch (err) {
      setResetError(err.message);
    } finally {
      setResetLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white font-sans selection:bg-zinc-700 selection:text-white flex flex-col">
      {/* Header */}
      <nav className="bg-white border-b border-zinc-200">
        <div className="max-w-7xl mx-auto px-6 py-3 flex justify-between items-center">
          <Link to="/" className="flex items-center">
            <img src="/five9-logo.svg" alt="Five9 Logo" className="h-9 w-auto object-contain" />
          </Link>
          <Link to="/signup" className="text-sm font-semibold text-white bg-zinc-900 px-5 py-2.5 rounded-lg hover:bg-zinc-800 transition-all">
            Get Started
          </Link>
        </div>
      </nav>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          {step === 2 ? (
            <div className="text-center mb-6">
              <h1 className="text-lg font-bold text-white">Verify Access</h1>
              <p className="text-sm text-zinc-400 mt-1">Logging into <span className="font-semibold text-white">{bizName || 'your business'}</span></p>
            </div>
          ) : (
            <div className="text-center mb-6">
              <h1 className="text-lg font-bold text-white">Manage Your Business</h1>
              <p className="text-sm text-zinc-400 mt-1">Enter your business slug to access the dashboard.</p>
            </div>
          )}

          <form onSubmit={step === 2 ? handleSecuritySubmit : handleSlugSubmit} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
            {step === 2 ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5">4-Digit Security Code</label>
                  <input
                    type="password"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').substring(0, 4))}
                    placeholder="••••"
                    className={inputBase + " font-mono tracking-widest text-center text-xl"}
                    maxLength={4}
                    inputMode="numeric"
                    autoFocus
                    autoComplete="one-time-code"
                  />
                </div>
                {activeQuestion && (
                  <div className="border-t border-zinc-800 pt-4">
                    <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5">Security Question</label>
                    <p className="text-sm text-zinc-200 font-medium mb-2">{activeQuestion.q}</p>
                    <input
                      type="text"
                      value={answer}
                      onChange={(e) => setAnswer(e.target.value)}
                      placeholder="Your answer"
                      className={inputBase}
                      autoComplete="off"
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => { setStep(1); setError(''); setTempToken(''); }}
                  className="w-full text-xs text-zinc-400 hover:text-white transition-colors py-2"
                >
                  ← Back to Slug
                </button>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5">Business Slug</label>
                  <div className="flex items-center border border-zinc-700 rounded-xl overflow-hidden focus-within:border-zinc-500 focus-within:ring-2 focus-within:ring-zinc-500 transition-all bg-zinc-800">
                    <span className="px-3 text-sm text-zinc-500 bg-zinc-800 border-r border-zinc-700 select-none">five9.com.ng/</span>
                    <input
                      type="text"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      placeholder="your-business-slug"
                      className="flex-1 px-3 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none bg-transparent"
                      autoFocus
                      autoComplete="username"
                    />
                  </div>
                </div>
              </>
            )}

            {/* ─── ERROR MESSAGE (GREY) ─── */}
            {error && (
              <div className="rounded-xl px-4 py-3 bg-zinc-800/80 border border-zinc-700">
                <p className="text-xs text-zinc-300 font-medium">{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-white text-zinc-900 py-3 rounded-xl text-sm font-semibold hover:bg-zinc-200 transition-all disabled:bg-zinc-700 disabled:text-zinc-400 disabled:cursor-not-allowed"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  {step === 2 ? 'Verifying...' : 'Checking...'}
                </span>
              ) : step === 2 ? 'Unlock Dashboard' : 'Continue'}
            </button>
          </form>

          {/* ─── FORGOT LINK ─── */}
          {step === 2 && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => setShowResetModal(true)}
                className="text-xs text-zinc-400 hover:text-white transition-colors underline underline-offset-2"
              >
                Forgot your security details?
              </button>
            </div>
          )}

          {step === 1 && (
            <p className="text-center mt-6 text-xs text-zinc-400">
              Don't have a business yet?{' '}
              <Link to="/signup" className="text-white font-semibold hover:text-zinc-200 transition-colors">Sign up here</Link>
            </p>
          )}
        </div>
      </main>

      {/* ─── RESET MODAL ─── */}
            {showResetModal && (
        <Modal
          open={showResetModal}
          onClose={closeResetModal}
          theme="dark"
          size="md"
          eyebrow="Account recovery"
          title={
            resetSuccess
              ? 'Security details updated'
              : resetStep === 1
                ? 'Reset security details'
                : 'Verify OTP and reset'
          }
          description={
            resetSuccess
              ? 'You can now log in with your new security code.'
              : resetStep === 1
                ? 'We will email a six digit code to the address on your business account.'
                : 'Enter the code we emailed you, then choose a new security code and two questions.'
          }
          bodyClassName="px-5 py-5 sm:px-6 sm:py-6"
          footer={
            resetSuccess ? (
              <button
                type="button"
                onClick={closeResetModal}
                className="inline-flex h-11 w-full items-center justify-center rounded-full bg-white text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-200"
              >
                Return to login
              </button>
            ) : (
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                {resetStep === 2 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setResetStep(1);
                      setResetError('');
                    }}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
                    </svg>
                    Use a different email
                  </button>
                ) : (
                  <span className="hidden text-[11px] text-zinc-500 sm:block">
                    Step {resetStep} of 2
                  </span>
                )}
                <button
                  type="submit"
                  form="reset-security-form"
                  disabled={resetLoading}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {resetLoading ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-900" />
                      {resetStep === 2 ? 'Resetting...' : 'Sending...'}
                    </>
                  ) : resetStep === 2 ? (
                    'Reset security details'
                  ) : (
                    'Send OTP'
                  )}
                </button>
              </div>
            )
          }
        >
          {resetSuccess ? (
            <div className="flex flex-col items-center py-6 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-400/10 text-emerald-300">
                <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </span>
              <p className="mt-4 text-sm leading-relaxed text-zinc-300">
                Your security details have been updated. The reset window will close shortly.
              </p>
            </div>
          ) : (
            <form
              id="reset-security-form"
              onSubmit={resetStep === 1 ? handleSendOtp : handleResetSubmit}
              className="space-y-5"
            >
              <div className="flex items-center gap-2" aria-hidden="true">
                <span className="h-1 flex-1 rounded-full bg-white" />
                <span
                  className={`h-1 flex-1 rounded-full transition-colors ${
                    resetStep >= 2 ? 'bg-white' : 'bg-white/10'
                  }`}
                />
              </div>

              {resetStep === 1 ? (
                <div>
                  <label
                    htmlFor="reset-email"
                    className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400"
                  >
                    Business email
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="your@email.com"
                    className={inputBase}
                    autoComplete="email"
                    data-autofocus
                    required
                  />
                  <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
                    We will send a six digit one time code to this address.
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="reset-otp"
                      className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400"
                    >
                      Six digit OTP
                    </label>
                    <input
                      id="reset-otp"
                      type="text"
                      value={resetOtp}
                      onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').substring(0, 6))}
                      placeholder="123456"
                      className={`${inputBase} text-center font-mono text-xl tracking-[0.35em]`}
                      maxLength={6}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      data-autofocus
                      required
                    />
                    <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
                      Sent to {resetEmail || 'your business email'}. Check spam if it has not arrived.
                    </p>
                  </div>

                  <div className="space-y-4 border-t border-white/10 pt-5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                      New security details
                    </p>

                    <div>
                      <label
                        htmlFor="reset-new-code"
                        className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400"
                      >
                        New four digit code
                      </label>
                      <input
                        id="reset-new-code"
                        type="password"
                        value={resetNewCode}
                        onChange={(e) => setResetNewCode(e.target.value.replace(/\D/g, '').substring(0, 4))}
                        placeholder="0000"
                        className={`${inputBase} text-center font-mono text-xl tracking-[0.35em]`}
                        maxLength={4}
                        inputMode="numeric"
                        autoComplete="new-password"
                        required
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="reset-new-q1"
                        className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400"
                      >
                        Security question 1
                      </label>
                      <select
                        id="reset-new-q1"
                        className={`${inputBase} [&>option]:bg-zinc-900 [&>option]:text-zinc-100`}
                        value={resetNewQ1}
                        onChange={(e) => setResetNewQ1(e.target.value)}
                        required
                      >
                        <option value="">Select a question</option>
                        <option value="What is your pet's name?">What is your pet's name?</option>
                        <option value="What city were you born in?">What city were you born in?</option>
                        <option value="What is your mother's maiden name?">What is your mother's maiden name?</option>
                        <option value="What was the name of your first school?">What was the name of your first school?</option>
                      </select>
                      <input
                        type="text"
                        value={resetNewA1}
                        onChange={(e) => setResetNewA1(e.target.value)}
                        placeholder="Your answer"
                        aria-label="Answer to security question 1"
                        className={`${inputBase} mt-2`}
                        autoComplete="off"
                        required
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="reset-new-q2"
                        className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400"
                      >
                        Security question 2
                      </label>
                      <select
                        id="reset-new-q2"
                        className={`${inputBase} [&>option]:bg-zinc-900 [&>option]:text-zinc-100`}
                        value={resetNewQ2}
                        onChange={(e) => setResetNewQ2(e.target.value)}
                        required
                      >
                        <option value="">Select a question</option>
                        <option value="What is your favorite childhood movie?">What is your favorite childhood movie?</option>
                        <option value="What street did you grow up on?">What street did you grow up on?</option>
                        <option value="What is the name of your best friend?">What is the name of your best friend?</option>
                        <option value="What was your first car?">What was your first car?</option>
                      </select>
                      <input
                        type="text"
                        value={resetNewA2}
                        onChange={(e) => setResetNewA2(e.target.value)}
                        placeholder="Your answer"
                        aria-label="Answer to security question 2"
                        className={`${inputBase} mt-2`}
                        autoComplete="off"
                        required
                      />
                    </div>
                  </div>
                </>
              )}

              {resetError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-red-500/25 bg-red-950/40 px-4 py-3"
                >
                  <svg className="mt-0.5 h-4 w-4 shrink-0 text-red-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                  </svg>
                  <p className="text-xs leading-relaxed text-red-200">{resetError}</p>
                </div>
              )}
            </form>
          )}
        </Modal>
      )}


      <footer className="bg-white border-t border-zinc-200 py-6 px-6">
        <div className="max-w-7xl mx-auto text-center">
          <p className="text-zinc-500 text-sm">© {new Date().getFullYear()} Five9 Technologies.</p>
        </div>
      </footer>
    </div>
  );
}