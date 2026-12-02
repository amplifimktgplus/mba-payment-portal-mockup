// Borrower session (V3 §9, D§6): link/QR or reference → masked pre-verification → OTP →
// the arrangement's current state. Nothing that reveals a debt is returned before OTP.
// V2 (design §8): after the code the session covers every loan of the person (WELCOME, LOANS).
import { POLICIES, payeeLine } from '../config.js';
import { addMinutes, msBetween, daysBetween, DEMO_TODAY } from '../clock.js';
import { maskMobile, maskTail } from '../format.js';
import { mulberry32, hashStr } from '../rng.js';
import { currentArrangement, currentOpenRequest, arrangementProgress, installmentsOf, personAccounts } from '../selectors.js';
import { stamp, appendAudit, initialBorrower } from '../store.js';
import { resolveToken } from './links.js';
// payments.js imports this module too; the cycle is safe because both only call each other's
// function declarations at run time, never while the modules load.
import { beginCheckout } from './payments.js';
import { ok, fail, nowOf } from './util.js';

const MASK = '••••';
const normRef = (ref) => String(ref ?? '').trim().toUpperCase();
const minutes = (n) => n * 60000;

/** Verified, and within the idle limit (V1's 15-minute rule, POLICIES.sessionIdleMin). */
function sessionFresh(state) {
  const b = state.borrower;
  return !!b.verified && (!b.verifiedAt || msBetween(b.verifiedAt, nowOf(state)) <= minutes(POLICIES.sessionIdleMin));
}

/** The account behind the borrower session (token first, then reference), or null. */
export function borrowerAccount(state) {
  const b = state.borrower;
  if (b.token) {
    const t = state.tokens[b.token];
    return t ? state.accounts[t.accountId] ?? null : null;
  }
  if (b.ref) return Object.values(state.accounts).find((a) => a.ref === b.ref) ?? null;
  return null;
}

/**
 * V2 (design §8.3, C5): every account of the person behind the session (personAccounts of the
 * link's account) while the session is verified and fresh; otherwise [] (nothing before the code).
 */
export function borrowerAccounts(state) {
  if (!sessionFresh(state)) return [];
  const acc = borrowerAccount(state);
  return acc ? personAccounts(state, acc.id) : [];
}

/** The loan on screen: the one the borrower picked when it is theirs, otherwise the link's own. */
export function activeLoanAccount(state) {
  const id = state.borrower.loanId;
  if (id && borrowerAccounts(state).some((a) => a.id === id)) return state.accounts[id];
  return borrowerAccount(state);
}

/** Opens a link (#/b/t/<token>). Re-opening the same link keeps the verified session (reload). */
export function openByToken(store, token) {
  const s = store.get();
  const res = resolveToken(s, token);
  return store.set((d) => {
    const at = stamp(d);
    const b = d.borrower;
    if (!(b.token === token && !b.ref)) d.borrower = { ...initialBorrower(), token };
    if (res.status === 'active' && res.arrangementId) {
      const req = currentOpenRequest(d, res.arrangementId);
      if (req && req.status === 'sent') {
        req.status = 'opened';
        req.openedAt = at;
      }
      appendAudit(d, { role: 'borrower', action: 'link.opened', target: res.arrangementId, accountId: res.accountId, detail: req ? `Opened via arrangement link (${req.id})` : 'Opened via arrangement link' }, at);
    }
    return ok({ status: res.status });
  });
}

/** Manual entry (B0). Always the same generic answer, so references cannot be enumerated (V3 §8.2). */
export function openByRef(store, ref) {
  const r = normRef(ref);
  store.set((d) => {
    d.borrower = { ...initialBorrower(), ref: r };
    const acc = Object.values(d.accounts).find((a) => a.ref === r);
    if (acc) {
      const arr = currentArrangement(d, acc.id);
      const tok = arr && Object.values(d.tokens).find((t) => t.lineageId === arr.lineageId && t.status === 'active');
      if (tok) d.borrower.token = tok.token;
    }
  });
  return { ok: true };
}

function otpCode(state) {
  const b = state.borrower;
  const rng = mulberry32(hashStr(`${b.token || b.ref}|${state.seq.tick}|otp`) ^ 20261126);
  return String(Math.floor(rng() * 1e6)).padStart(6, '0');
}

/** Sends (or resends) the 6-digit code. Resend is blocked during the cooldown (V3 §8.1). */
export function sendOtp(store) {
  const s = store.get();
  const b = s.borrower;
  if (!b.token && !b.ref) return fail('no_context', 'Open your link or enter your reference number first.');
  if (b.token && !b.ref && resolveToken(s, b.token).status !== 'active') return fail('link_invalid', 'This link is no longer valid.');
  const now = nowOf(s);
  const otp = b.otp;
  if (otp?.lockedUntil && otp.lockedUntil > now) return fail('locked', 'Too many attempts. Please try again later.', { lockedUntil: otp.lockedUntil });
  if (otp?.sentAt && msBetween(otp.sentAt, now) < minutes(POLICIES.resendCooldownMin)) {
    return fail('cooldown', `You can request a new code ${POLICIES.resendCooldownMin} minutes after the last one.`, { retryAt: addMinutes(otp.sentAt, POLICIES.resendCooldownMin) });
  }
  if (otp && (otp.resends?.length ?? 0) + 1 >= POLICIES.resendMaxPerDay) return fail('daily_limit', 'You have reached the daily limit for new codes. Please contact MBA.');
  const acc = borrowerAccount(s);
  const code = acc ? otpCode(s) : null; // unknown reference: no SMS, same generic screen
  store.set((d) => {
    const at = stamp(d);
    const prev = d.borrower.otp;
    d.borrower.otp = {
      code, sentAt: at, attempts: prev?.attempts ?? 0, lockedUntil: prev?.lockedUntil ?? null,
      resends: prev ? [...(prev.resends || []), at] : [],
    };
    d.borrower.error = null;
    if (acc) appendAudit(d, { role: 'borrower', action: 'otp.sent', target: acc.id, accountId: acc.id, detail: `Code sent by SMS to ${maskMobile(acc.borrower.mobile)}` }, at);
  });
  return ok({ code, maskedMobile: acc ? maskMobile(acc.borrower.mobile) : MASK });
}

/** Checks the code: {ok} | {ok:false, error:'wrong'|'expired'|'locked'|'no_code'}. */
export function verifyOtp(store, code) {
  const s = store.get();
  const otp = s.borrower.otp;
  const now = nowOf(s);
  if (!otp) return fail('no_code', 'Please request a code first.');
  if (otp.lockedUntil && otp.lockedUntil > now) return fail('locked', 'Too many attempts. Please try again later.', { lockedUntil: otp.lockedUntil });
  if (s.borrower.verified && otp.usedAt) return ok({ already: true });
  if (otp.code && msBetween(otp.sentAt, now) > minutes(POLICIES.otpExpiryMin)) {
    store.set((d) => { d.borrower.error = 'expired'; });
    return fail('expired', 'This code has expired. Please request a new one.');
  }
  const acc = borrowerAccount(s);
  if (!otp.code || String(code ?? '').trim() !== otp.code) {
    const attempts = (otp.attempts || 0) + 1;
    const locked = attempts >= POLICIES.otpMaxAttempts;
    store.set((d) => {
      const at = stamp(d);
      const o = d.borrower.otp;
      o.attempts = attempts;
      if (locked) o.lockedUntil = addMinutes(at, POLICIES.lockoutMin);
      d.borrower.error = locked ? 'locked' : 'wrong';
      if (acc && locked) appendAudit(d, { role: 'borrower', action: 'otp.locked', target: acc.id, accountId: acc.id, detail: `${POLICIES.otpMaxAttempts} wrong codes → locked for ${POLICIES.lockoutMin} minutes` }, at);
    });
    if (locked) return fail('locked', 'Too many attempts. Please try again later.');
    const left = POLICIES.otpMaxAttempts - attempts;
    return fail('wrong', `That code didn't match. You have ${left} ${left === 1 ? 'try' : 'tries'} left.`, { attemptsLeft: left });
  }
  store.set((d) => {
    const at = stamp(d);
    const b = d.borrower;
    b.verified = true;
    b.verifiedAt = at;
    b.error = null;
    b.screenOverride = null;
    b.welcomed = false; // V2: each verified session starts with Welcome, on the link's own loan
    b.loanId = null;
    b.otp.code = null; // single-use
    b.otp.usedAt = at;
    if (acc) appendAudit(d, { role: 'borrower', action: 'borrower.verified', target: acc.id, accountId: acc.id, detail: 'Identity verified by SMS code' }, at);
  });
  return ok();
}

/** Demo action: makes the current code expire now and lifts the resend cooldown. */
export function expireOtpNow(store) {
  const otp = store.get().borrower.otp;
  if (!otp) return fail('no_code', 'No code has been sent.');
  const shift = POLICIES.resendCooldownMin + 1;
  store.set((d) => {
    const o = d.borrower.otp;
    o.sentAt = addMinutes(o.sentAt, -shift);
    o.resends = (o.resends || []).map((t) => addMinutes(t, -shift));
  });
  return ok();
}

/** Ends the borrower session (demo tools / "Not you?"). */
export function exitBorrower(store) {
  store.set((d) => { d.borrower = initialBorrower(); });
  return ok();
}

/** Back to the arrangement screen (B3) from checkout / result screens. */
export function clearScreenOverride(store) {
  store.set((d) => { d.borrower.screenOverride = null; d.borrower.error = null; });
  return ok();
}

/** V2: opens one of the person's loans (its B3). Refused for any account that is not theirs. */
export function selectLoan(store, accountId) {
  if (!borrowerAccounts(store.get()).some((a) => a.id === accountId)) return fail('not_yours', 'This loan is not linked to you.');
  store.set((d) => {
    d.borrower.loanId = accountId;
    d.borrower.screenOverride = null;
    d.borrower.error = null;
  });
  return ok();
}

/** V2: the loans dashboard (LOANS), for a person with two or more loans with MBA. */
export function showLoans(store) {
  if (borrowerAccounts(store.get()).length < 2) return fail('single_loan', 'You have one loan with MBA, shown on your plan.');
  store.set((d) => { d.borrower.screenOverride = 'LOANS'; });
  return ok();
}

/**
 * V2 (design §8.1, C3): leaves Welcome, which shows once per verified session, back on the link's
 * own loan. 'settle' opens checkout for that loan (B4), 'loans' the loans dashboard, 'continue'
 * the loan's own screen (B3 / B6 / B9 / B11, as V1 shows it after the code).
 */
export function finishWelcome(store, next) {
  if (!['settle', 'loans', 'continue'].includes(next)) return fail('bad_next', 'Unknown next step.');
  if (!sessionFresh(store.get())) return fail('not_verified', 'Please enter the code we sent you first.');
  store.set((d) => {
    d.borrower.welcomed = true;
    d.borrower.loanId = null;
  });
  if (next === 'settle') return beginCheckout(store);
  if (next === 'loans') return showLoans(store);
  return ok();
}

function otpView(otp, now) {
  if (!otp) return null;
  return {
    sentAt: otp.sentAt,
    expiresAt: addMinutes(otp.sentAt, POLICIES.otpExpiryMin),
    resendAt: addMinutes(otp.sentAt, POLICIES.resendCooldownMin),
    canResend: msBetween(otp.sentAt, now) >= minutes(POLICIES.resendCooldownMin),
    attempts: otp.attempts || 0,
    attemptsLeft: Math.max(0, POLICIES.otpMaxAttempts - (otp.attempts || 0)),
  };
}

const typicalAmount = (insts) => {
  const counts = {};
  for (const i of insts) counts[i.amount] = (counts[i.amount] || 0) + 1;
  return Number(Object.entries(counts).sort((a, b) => b[1] - a[1] || Number(a[0]) - Number(b[0]))[0]?.[0] ?? 0);
};

/** Builds what a verified borrower may see about one arrangement. */
function arrangementView(state, acc, arr) {
  const creditor = state.creditors[acc.creditorId];
  const progress = arrangementProgress(state, arr.id);
  const req = currentOpenRequest(state, arr.id);
  const insts = installmentsOf(state, arr.id);
  const inst = req ? state.installments[req.installmentId] : (progress.next ? state.installments[progress.next.installmentId] : null);
  return {
    firstName: acc.borrower.first,
    creditorName: creditor?.name ?? '',
    payee: payeeLine(creditor?.name ?? ''),
    maskedAccount: maskTail(acc.creditorAccountNo || acc.ref),
    maskedMobile: maskMobile(acc.borrower.mobile),
    arrangementId: arr.id,
    progress,
    plan: { count: arr.count, installment: typicalAmount(insts), total: arr.total, frequency: arr.frequency },
    remaining: progress.remaining,
    amountDue: req ? req.amount : inst?.amount ?? 0,
    dueDate: inst?.dueDate ?? null,
    installmentSeq: inst?.seq ?? null,
    overdue: inst?.status === 'overdue',
    requestId: req?.id ?? null,
    methods: [...POLICIES.methods],
    earlyPayoff: POLICIES.earlyPayoff,
  };
}

function attemptView(state, attemptId) {
  const a = state.attempts[attemptId];
  if (!a) return null;
  const pay = Object.values(state.payments).find((p) => p.attemptId === attemptId) ?? null;
  const events = Object.values(state.webhookEvents).filter((e) => e.attemptId === attemptId).sort((x, y) => (x.receivedAt < y.receivedAt ? -1 : 1));
  return {
    attemptId: a.id, status: a.status, amount: a.amount, method: a.method ?? null, failureReason: a.failureReason ?? null,
    checkoutSessionId: a.provider?.checkoutSessionId ?? null, providerRef: a.provider?.paymentId ?? null,
    paidAt: pay?.paidAt ?? null, payment: pay, steps: events[0]?.steps ?? [],
  };
}

/**
 * One loan's state, by the rule V1 uses to choose its screen: disputed → 'review' (B11),
 * no plan in force → 'none' (B11), a payment being confirmed → 'pending' (B6),
 * completed → 'completed' (B9), otherwise 'due' (B3).
 */
function loanState(state, acc) {
  const arr = currentArrangement(state, acc.id);
  const pending = Object.values(state.attempts).find((a) => a.accountId === acc.id && a.status === 'pending') || null;
  const view = arr && ['active', 'partially_paid', 'completed'].includes(arr.status) ? arrangementView(state, acc, arr) : null;
  const st = acc.status === 'disputed' ? 'review' : !view ? 'none' : pending ? 'pending' : arr.status === 'completed' ? 'completed' : 'due';
  return { state: st, arr, pending, view };
}

const WELCOME_PRIMARY = Object.freeze({ due: 'settle', pending: 'pending', review: 'nothing', none: 'nothing', completed: 'completed' });

/** WELCOME data, for the link's own loan (design §8.1). */
function welcomeView(state, acc, loanCount) {
  const { state: st, view } = loanState(state, acc);
  return {
    firstName: acc.borrower.first,
    loanCount,
    primary: WELCOME_PRIMARY[st],
    amountDue: view ? view.amountDue : 0,
    creditorName: state.creditors[acc.creditorId]?.name ?? '',
  };
}

/**
 * Review R3 (design §8.1, "paid for this month"; the rule decided for the review): a loan with at
 * least one installment paid whose next unpaid installment is due more than 30 days after the demo
 * date (DEMO_TODAY). Only the loans dashboard uses it: that loan's card shows a chip instead of Pay.
 * Welcome and the loan's own plan (B3, where Pay now still works as in V1) keep their logic.
 */
const PAID_AHEAD_DAYS = 30;
function paidForThisMonth(view) {
  const { paidCount, next } = view.progress;
  return paidCount >= 1 && !!next && daysBetween(DEMO_TODAY, next.dueDate) > PAID_AHEAD_DAYS;
}

/**
 * LOANS data: one row per loan, nearest due date first (no date last), then by account id. A row's
 * state is loanState's, except that a loan due but already paid for this month is 'paid' (review R3).
 */
function loansView(state, acc, accounts) {
  let totalRemaining = 0;
  const loans = accounts.map((a) => {
    const { state: base, view } = loanState(state, a);
    if (view) totalRemaining += view.remaining;
    const st = base === 'due' && paidForThisMonth(view) ? 'paid' : base;
    return {
      accountId: a.id,
      creditorName: state.creditors[a.creditorId]?.name ?? '',
      amountDue: view ? view.amountDue : 0,
      dueDate: view ? view.dueDate : null,
      paidCount: view ? view.progress.paidCount : 0,
      count: view ? view.progress.count : 0,
      state: st,
      canPay: st === 'due',
    };
  });
  const byDue = (x, y) => (x.dueDate === y.dueDate ? 0 : x.dueDate === null ? 1 : y.dueDate === null ? -1 : x.dueDate < y.dueDate ? -1 : 1);
  loans.sort((x, y) => byDue(x, y) || (x.accountId < y.accountId ? -1 : x.accountId > y.accountId ? 1 : 0));
  return { firstName: acc.borrower.first, totalRemaining, loans };
}

/**
 * Which borrower screen to show, and the data it may use (D§6, D§5.3):
 * B0 no context · B10 link not valid · B12 locked · B1/B2 not verified (masked mobile only)
 * · V2: WELCOME once per verified session · V2: LOANS when asked for and the person has 2+ loans
 * · then, for the loan on screen (activeLoanAccount): B4/B5/B7/B8/B9 set by checkout actions
 * · B11 disputed or nothing active · B6 pending · B9 completed · B3 otherwise.
 * B3, B8, B9 and B11 data carry loanCount (the person's loans), for their way back to LOANS.
 */
export function borrowerScreen(state) {
  const b = state.borrower;
  const now = nowOf(state);
  if (!b.token && !b.ref) return { screen: 'B0', data: {} };
  if (b.token && !b.ref) {
    const r = resolveToken(state, b.token);
    if (r.status !== 'active') return { screen: 'B10', data: { reason: r.status } };
  }
  const acc = borrowerAccount(state);
  const otp = b.otp;
  if (otp?.lockedUntil && otp.lockedUntil > now) {
    return { screen: 'B12', data: { lockedUntil: otp.lockedUntil, lockoutMin: POLICIES.lockoutMin } };
  }
  if (!sessionFresh(state)) {
    return { screen: otp ? 'B2' : 'B1', data: { maskedMobile: acc ? maskMobile(acc.borrower.mobile) : MASK, otp: otpView(otp, now), error: b.error ?? null } };
  }
  if (!acc) return { screen: 'B11', data: { reason: 'none', firstName: null } };
  const accounts = borrowerAccounts(state);
  const loanCount = accounts.length;
  if (!b.welcomed) return { screen: 'WELCOME', data: welcomeView(state, acc, loanCount) };
  if (b.screenOverride === 'LOANS' && loanCount >= 2) return { screen: 'LOANS', data: loansView(state, acc, accounts) };
  const loan = activeLoanAccount(state) ?? acc;
  const { arr, pending, view } = loanState(state, loan);
  const ov = b.screenOverride;
  if (view && ov === 'B4' && !pending) return { screen: 'B4', data: view };
  if (view && ['B5', 'B7', 'B8', 'B9'].includes(ov) && b.attemptId) {
    const data = { ...view, attempt: attemptView(state, b.attemptId) };
    if (ov === 'B8' || ov === 'B9') data.loanCount = loanCount;
    return { screen: ov, data };
  }
  // Review R1: B11 and B9 carry loanCount too, so with 2+ loans they lead back to the dashboard.
  if (loan.status === 'disputed') return { screen: 'B11', data: { reason: 'disputed', firstName: loan.borrower.first, loanCount } };
  if (!view) return { screen: 'B11', data: { reason: 'none', firstName: loan.borrower.first, loanCount } };
  if (pending) return { screen: 'B6', data: { ...view, attemptId: pending.id, attempt: attemptView(state, pending.id) } };
  if (arr.status === 'completed') {
    const lastPay = Object.values(state.payments).filter((p) => p.accountId === loan.id && !p.refunded).sort((x, y) => (x.paidAt < y.paidAt ? 1 : -1))[0];
    return { screen: 'B9', data: { ...view, attempt: lastPay ? attemptView(state, lastPay.attemptId) : null, loanCount } };
  }
  return { screen: 'B3', data: { ...view, loanCount } };
}
