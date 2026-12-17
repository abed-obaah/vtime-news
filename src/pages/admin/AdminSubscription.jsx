import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CreditCard } from 'lucide-react';
import { adminApi } from '@/lib/api';
import { useApi } from '@/hooks/useApi';
import { money, planDay } from '@/lib/plan';
import PlanPass from '@/components/admin/PlanPass';
import { ErrorState, LoadingState, Notice, Spinner } from '@/components/ui/States';

/** The monthly plan: what it covers, when it runs out, and how to pay. */
export default function AdminSubscription() {
    const [params, setParams] = useSearchParams();
    // Flutterwave sends the payer back here with ?status=&tx_ref=&transaction_id=.
    const [returnedRef] = useState(() => params.get('tx_ref'));
    const [returnedStatus] = useState(() => params.get('status'));
    const cancelled = returnedStatus === 'cancelled';

    const [checking, setChecking] = useState(Boolean(returnedRef) && !cancelled);
    // Wait for the payment check, so the plan shown already includes it.
    const plan = useApi(() => adminApi.subscription(), [], { enabled: !checking });
    const [opening, setOpening] = useState(false);
    const [notice, setNotice] = useState(
        cancelled ? { tone: 'info', text: 'Payment cancelled. Nothing was charged.' } : null
    );

    useEffect(() => {
        if (returnedStatus) setParams({}, { replace: true });
        if (!returnedRef || cancelled) return;

        adminApi
            .verifySubscription(returnedRef)
            .then((result) => {
                setNotice(
                    result.paid
                        ? { tone: 'success', text: 'Payment received. RSS imports and the forex calendar are on.' }
                        : {
                              tone: 'warning',
                              text: 'This payment has not been confirmed. If you were charged, this page will update once Flutterwave confirms it.',
                          }
                );
            })
            .catch((err) => setNotice({ tone: 'error', text: err?.message || 'We could not check this payment.' }))
            .finally(() => setChecking(false));
    }, [returnedRef, returnedStatus, cancelled, setParams]);

    const pay = async () => {
        setOpening(true);
        setNotice(null);

        try {
            const { link } = await adminApi.startSubscriptionCheckout();
            window.location.assign(link);
        } catch (err) {
            setNotice({ tone: 'error', text: err?.message || 'The payment page could not be opened.' });
            setOpening(false);
        }
    };

    const data = plan.data;

    return (
        <div className="max-w-2xl mx-auto px-5 sm:px-8 py-8 lg:py-12">
            <h1 className="text-4xl lg:text-5xl font-bold tracking-tight text-text-primary dark:text-text-inverse font-display">Subscription</h1>
            <p className="text-lg text-text-secondary dark:text-slate-300 mt-3 mb-8">
                The monthly plan for RSS imports and the forex calendar. Your site, articles and logins work with or
                without it.
            </p>

            {notice && (
                <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>
                    {notice.text}
                </Notice>
            )}

            {checking ? (
                <LoadingState label="Checking your payment…" />
            ) : plan.error && !data ? (
                <ErrorState error={plan.error} onRetry={plan.refetch} />
            ) : !data ? (
                <LoadingState />
            ) : (
                <>
                    <PlanPass
                        plan={data}
                        action={() => (
                            <button
                                onClick={pay}
                                disabled={opening || !data.canPay}
                                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-full bg-primary hover:bg-primary-dark text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                            >
                                {opening ? <Spinner size={16} /> : <CreditCard size={16} />}
                                {data.state === 'none' ? 'Pay first month' : 'Pay for another month'}
                            </button>
                        )}
                    />
                    <p className="mt-4 mb-10 text-sm text-text-secondary dark:text-slate-300">
                        {data.canPay
                            ? 'Paid securely through Flutterwave, one month at a time. You are never charged automatically, and renewing early adds a month to the time you have left.'
                            : 'Online payment has not been set up yet.'}
                    </p>

                    {data.payments.length > 0 && (
                        <section>
                            <h2 className="pb-3 border-b-2 border-text-primary dark:border-text-inverse font-display font-bold text-xl text-text-primary dark:text-text-inverse">Payments</h2>
                            <ul className="divide-y divide-border dark:divide-border-dark text-sm">
                                {data.payments.map((p) => (
                                    <li key={p.reference} className="py-3 flex flex-wrap justify-between gap-x-6 gap-y-1">
                                        <span className="text-text-primary dark:text-text-inverse font-medium">
                                            {money(p.amount, p.currency)}
                                        </span>
                                        <span className="text-text-secondary dark:text-slate-300">
                                            Paid {planDay(p.paidAt)}, covers until {planDay(p.periodEnd)}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </>
            )}
        </div>
    );
}
