import { useState } from 'react';
import { CalendarDays, Check, Pause, Rss } from 'lucide-react';
import { daysLeft, money, planDetail, planHeadline } from '@/lib/plan';

const MONTH = 30;

const FEATURES = [
    [Rss, 'RSS imports'],
    [CalendarDays, 'Forex calendar'],
];

/** The plan as a pass: one mark for each day of the month, spent from the left. */
export default function PlanPass({ plan, action, className = '' }) {
    const [now] = useState(() => Date.now());

    const days = daysLeft(plan.paidUntil, now);
    const spent = MONTH - Math.min(MONTH, days);
    const needsPayment = plan.state !== 'active' && plan.enforced;

    return (
        <section
            aria-label="Monthly plan"
            className={`flex flex-col rounded-3xl bg-[#13203D] text-white p-6 sm:p-7 ${className}`}
        >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 whitespace-nowrap">
                <h2 className="font-display text-lg font-semibold">Newsroom plan</h2>
                <p className="text-sm text-white/75">{money(plan.amount, plan.currency)} a month</p>
            </div>

            <div className="my-auto py-7">
                <p className="text-[2rem] leading-tight font-semibold tracking-tight text-balance">{planHeadline(plan, days)}</p>
                <p className="mt-2 text-sm leading-relaxed text-white/75">{planDetail(plan)}</p>

                <div
                    role="img"
                    aria-label={`${Math.min(MONTH, days)} of ${MONTH} days remaining`}
                    className="mt-6 flex gap-[3px] h-9 max-w-80"
                >
                    {Array.from({ length: MONTH }, (_, i) => (
                        <span
                            key={i}
                            className={`flex-1 rounded-full ${i < spent ? 'bg-white/15' : days <= 5 ? 'bg-accent' : 'bg-white'}`}
                        />
                    ))}
                </div>
            </div>

            <ul className="space-y-2.5 text-sm">
                {FEATURES.map(([Icon, label]) => (
                    <li key={label} className="flex items-center gap-2.5">
                        <Icon size={16} className="text-white/75" />
                        <span className="flex-1">{label}</span>
                        <span className={`flex items-center gap-1.5 font-medium ${plan.featuresActive ? '' : 'text-accent'}`}>
                            {plan.featuresActive ? <Check size={15} /> : <Pause size={15} />}
                            {plan.featuresActive ? 'On' : 'Paused'}
                        </span>
                    </li>
                ))}
            </ul>

            {action && <div className="mt-6">{action(needsPayment)}</div>}
        </section>
    );
}
