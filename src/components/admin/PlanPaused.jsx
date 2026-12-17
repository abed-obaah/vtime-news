import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';

/** Shown in place of a feature the monthly plan covers while it is unpaid. */
export default function PlanPaused({ feature }) {
    return (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 mb-6 rounded-xl border border-accent/30 bg-accent/10 text-sm text-text-primary dark:text-text-inverse">
            <Lock size={18} className="text-accent shrink-0" />
            <p className="flex-1">{feature} paused because your token has expired. Renew your monthly plan to continue.</p>
            <Link to="/onlyadmindashboard/subscription" className="font-semibold text-primary hover:underline whitespace-nowrap">
                Go to Subscription
            </Link>
        </div>
    );
}
