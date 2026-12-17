import { ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import PlanPaused from '@/components/admin/PlanPaused';
import { ErrorState, LoadingState } from '@/components/ui/States';
import { useApi } from '@/hooks/useApi';
import { publicApi } from '@/lib/api';
import { ForexEconomicCalendar } from '@/components/widgets/ForexMarketWidgets';

/** The same calendar readers see on the Forex page, for planning coverage. */
export default function AdminForexCalendar() {
    const { data: features, error, refetch } = useApi(() => publicApi.features());

    return (
        <div className="p-6 lg:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-text-primary dark:text-text-inverse font-display">
                        Forex Calendar
                    </h1>
                    <p className="text-text-muted text-sm mt-1">
                        Upcoming medium- and high-impact economic events. Readers see this on the Forex page.
                    </p>
                </div>
                <Link
                    to="/category/forex"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline shrink-0"
                >
                    <ExternalLink size={16} /> View Forex page
                </Link>
            </div>

            {error ? (
                <ErrorState error={error} onRetry={refetch} />
            ) : !features ? (
                <LoadingState />
            ) : features.forexCalendar ? (
                <div className="bg-white dark:bg-surface-dark-alt rounded-xl border border-border dark:border-border-dark p-5">
                    <ForexEconomicCalendar height={700} />
                </div>
            ) : (
                <PlanPaused feature="The forex calendar is" />
            )}
        </div>
    );
}
