import { useEffect, useState } from 'react';
import {
  Check,
  CreditCard,
  FileText,
  Mail,
  Phone,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { api } from '../services/api';
import type { PaymentRecord, SubscriptionPlan, UserProfile } from '../types/academic';

interface PricingViewProps {
  plans: SubscriptionPlan[];
  user: UserProfile | null;
  onUserUpdated: (user: UserProfile) => void;
  onRequireAuth: () => void;
}

export function PricingView({
  plans,
  user,
  onUserUpdated,
  onRequireAuth,
}: PricingViewProps) {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [checkoutPlan, setCheckoutPlan] = useState<SubscriptionPlan | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [paymentRef, setPaymentRef] = useState('');
  const [orderInfo, setOrderInfo] = useState<{
    orderId: string;
    amountInr: number;
    verificationSignature: string;
  } | null>(null);
  const [invoicePayment, setInvoicePayment] = useState<PaymentRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      api
        .getPaymentHistory()
        .then((res) => setPayments(res.payments))
        .catch(() => {});
    }
  }, [user]);

  const startCheckout = async (plan: SubscriptionPlan) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (plan.priceInr <= 0) return;
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const order = await api.createPaymentOrder(plan.id, paymentMethod);
      setCheckoutPlan(plan);
      setOrderInfo({
        orderId: order.orderId,
        amountInr: order.amountInr,
        verificationSignature: order.verificationSignature,
      });
      setPaymentRef(`UPI-${Math.floor(10000000 + Math.random() * 89999999)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate order');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderInfo) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.verifyPayment({
        orderId: orderInfo.orderId,
        paymentRef,
        signature: orderInfo.verificationSignature,
        paymentMethod,
      });
      onUserUpdated(res.user);
      setPayments((prev) => [res.payment, ...prev]);
      setInvoicePayment(res.payment);
      setCheckoutPlan(null);
      setOrderInfo(null);
      setNotice('Payment verified by server. Your Premium Student subscription is now active.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelSubscription = async () => {
    setLoading(true);
    try {
      const res = await api.cancelSubscription();
      onUserUpdated(res.user);
      setNotice('Subscription auto-renewal cancelled and moved back to Free Explorer.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Student Subscription Plans
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Designed for Indian university students · Supports UPI, Debit/Credit Cards & Netbanking with server-verified Razorpay-compatible checkout.
          </p>
        </div>
        {user?.subscriptionStatus === 'active' && (
          <div className="text-right space-y-1 shrink-0">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Active Premium Plan (Renews {user.subscriptionRenewsAt})
            </p>
            <button
              type="button"
              onClick={handleCancelSubscription}
              className="text-xs text-red-600 hover:underline"
            >
              Cancel Subscription
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((plan) => {
          const isCurrent = user?.subscriptionPlanId === plan.id;
          const highlighted = plan.billingCycle === 'semester';
          return (
            <div
              key={plan.id}
              className={`rounded-2xl border p-6 flex flex-col justify-between gap-6 ${
                highlighted
                  ? 'border-blue-600 bg-white dark:bg-slate-900 shadow-sm'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="space-y-4">
                <div>
                  <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                    {plan.audienceLabel}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
                    {plan.name}
                  </h2>
                </div>

                <div className="flex items-baseline gap-1 font-mono tabular-nums">
                  <span className="text-3xl font-bold text-slate-900 dark:text-white">
                    ₹{plan.priceInr}
                  </span>
                  <span className="text-xs text-slate-500">
                    / {plan.billingCycle === 'free' ? 'forever' : plan.billingCycle}
                  </span>
                </div>

                <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums border-y border-slate-100 dark:border-slate-800 py-2.5">
                  {plan.aiDailyLimit} AI prompts/day · {plan.quizDailyLimit} quizzes/day
                </div>

                <ul className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
                  {plan.benefits.map((b, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {plan.priceInr === 0 ? (
                <button
                  type="button"
                  disabled
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 py-2.5 text-xs font-semibold text-slate-500"
                >
                  {isCurrent ? 'Current Free Plan' : 'Included Free Tier'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={loading || isCurrent}
                  onClick={() => startCheckout(plan)}
                  className={`w-full rounded-xl py-2.5 text-xs font-semibold transition-colors ${
                    isCurrent
                      ? 'bg-emerald-600 text-white'
                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  {isCurrent ? 'Active Plan' : `Subscribe via UPI / Card (₹${plan.priceInr})`}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Server-Verified Checkout Modal */}
      {checkoutPlan && orderInfo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmPayment}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-mono text-slate-500">Order: {orderInfo.orderId}</p>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  Checkout: {checkoutPlan.name} (₹{orderInfo.amountInr})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCheckoutPlan(null);
                  setOrderInfo(null);
                }}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['upi', 'UPI / QR', Smartphone],
                  ['card', 'Card', CreditCard],
                  ['netbanking', 'Netbanking', ShieldCheck],
                ] as const
              ).map(([m, label, Icon]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMethod(m)}
                  className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-semibold ${
                    paymentMethod === m
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="pay-ref" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {paymentMethod === 'upi'
                  ? 'UPI Transaction / UTR Reference'
                  : 'Gateway Payment Reference ID'}
              </label>
              <input
                id="pay-ref"
                required
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your subscription unlocks only after server-side cryptographic signature verification.
            </p>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 text-sm"
            >
              {loading ? 'Verifying Signature...' : `Verify & Pay ₹${orderInfo.amountInr}`}
            </button>
          </form>
        </div>
      )}

      {/* Invoice Modal */}
      {invoicePayment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-600" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Tax Invoice #{invoicePayment.invoiceNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInvoicePayment(null)}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                Close
              </button>
            </div>
            <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300 font-mono">
              <p>Platform: Learn and Practice Easily</p>
              <p>Student: {invoicePayment.userName} ({invoicePayment.userEmail})</p>
              <p>Plan: {invoicePayment.planName}</p>
              <p>Order ID: {invoicePayment.orderId}</p>
              <p>Method: {invoicePayment.paymentMethod.toUpperCase()} ({invoicePayment.paymentRef})</p>
              <p>Amount Paid: ₹{invoicePayment.amountInr} INR</p>
              <p>Status: Verified</p>
            </div>
          </div>
        </div>
      )}

      {/* Payment History Table */}
      {user && payments.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Payment & Invoice History
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-4">Invoice</th>
                  <th className="py-2 pr-4">Plan</th>
                  <th className="py-2 pr-4">Method</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-4 font-mono">
                      <button
                        type="button"
                        onClick={() => setInvoicePayment(p)}
                        className="text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        {p.invoiceNumber}
                      </button>
                    </td>
                    <td className="py-2.5 pr-4">{p.planName}</td>
                    <td className="py-2.5 pr-4 uppercase">{p.paymentMethod}</td>
                    <td className="py-2.5 pr-4 capitalize">{p.status}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">₹{p.amountInr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function ContactView() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await api.submitContact({ name, email, phone, subject, message });
      setSuccess('Your enquiry has been saved and routed to the Administrator desk.');
      setName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit enquiry');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pb-16">
      <div className="lg:col-span-5 space-y-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div>
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
              Student Support & Institutional Enquiries
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
              Contact Learn and Practice Easily
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Reach out for syllabus requests, university partnerships, subscription billing support, or copyright takedown notices.
            </p>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-sm">
            <a
              href="tel:9977924203"
              className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 hover:border-blue-400 transition-colors"
            >
              <Phone className="w-5 h-5 text-blue-600 shrink-0" />
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Contact Number</p>
                <p className="font-mono font-semibold text-slate-900 dark:text-white">9977924203</p>
              </div>
            </a>

            <a
              href="mailto:dpksinghbhadouriya879@gmail.com"
              className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 hover:border-purple-400 transition-colors"
            >
              <Mail className="w-5 h-5 text-purple-600 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">Email Address</p>
                <p className="font-mono text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                  dpksinghbhadouriya879@gmail.com
                </p>
              </div>
            </a>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Send an Enquiry
          </h2>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {success && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200">
              {success}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="c-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Name
              </label>
              <input
                id="c-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="c-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email
              </label>
              <input
                id="c-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="c-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone Number
              </label>
              <input
                id="c-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="c-subject" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subject
              </label>
              <input
                id="c-subject"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Syllabus upload, Billing, Feedback..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="c-msg" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Message
            </label>
            <textarea
              id="c-msg"
              rows={4}
              required
              minLength={10}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write your question or request..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3.5 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 text-sm transition-colors disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit Enquiry'}
          </button>
        </form>
      </div>
    </div>
  );
}
