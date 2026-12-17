/** Wording and dates for the monthly plan, shared by every page that shows it. */
export const money = (amount, currency) =>
    new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format(amount);

export const planDay = (iso) =>
    iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

export const daysLeft = (iso, now) => (iso ? Math.max(0, Math.ceil((new Date(iso) - now) / 86_400_000)) : 0);

export const planHeadline = ({ state, enforced }, days) => {
    if (state === 'active') return days === 1 ? '1 day left' : `${days} days left`;
    if (state === 'grace') return 'Payment is due';
    if (state === 'expired') return 'Your token has expired';
    return enforced ? 'Not started' : 'Ready to start';
};

export const planDetail = ({ state, enforced, paidUntil, graceUntil }) => {
    if (state === 'active') return `Paid until ${planDay(paidUntil)}.`;
    if (!enforced) return 'RSS imports and the forex calendar are on. Paying now starts your monthly plan.';
    if (state === 'grace') return `It was due on ${planDay(paidUntil)}. Features pause on ${planDay(graceUntil)}.`;
    if (state === 'expired') return `Your plan ended on ${planDay(paidUntil)}. Renew to turn everything back on.`;
    return 'Pay the first month to turn on RSS imports and the forex calendar.';
};
