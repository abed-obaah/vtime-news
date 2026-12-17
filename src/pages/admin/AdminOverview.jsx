import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { adminApi } from '@/lib/api';
import { useApi } from '@/hooks/useApi';
import { formatNumber, formatRelativeDate } from '@/utils/helpers';
import { ErrorState, LoadingState } from '@/components/ui/States';
import PlanPass from '@/components/admin/PlanPass';

const base = '/onlyadmindashboard';
const ink = 'text-text-primary dark:text-text-inverse';
const soft = 'text-text-secondary dark:text-slate-300';
const rule = 'border-border dark:border-border-dark';
const focus = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-surface-dark';

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

const STATS = [
    ['posts', 'Stories'],
    ['views', 'Reads'],
    ['users', 'Accounts'],
    ['comments', 'Comments'],
];

const trend = (change) => {
    const value = String(change || '0%');
    if (value.replace(/[+-]/, '') === '0%') return null;
    return `New this month: ${value.startsWith('-') ? 'down' : 'up'} ${value.replace(/[+-]/, '')}`;
};

// Older stories can point at photos that no longer exist.
const hideBroken = (e) => {
    e.currentTarget.style.display = 'none';
};

export default function AdminOverview() {
    const { data, loading, error, refetch } = useApi(() => adminApi.overview(), []);
    // Loaded apart from the rest, so a billing problem never hides the newsroom.
    const { data: plan, error: planError, refetch: refetchPlan } = useApi(() => adminApi.subscription(), []);
    const [today] = useState(() =>
        new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    );

    if (loading && !data) return <LoadingState label="Loading the newsroom…" />;
    if (error) return <ErrorState error={error} onRetry={refetch} />;
    if (!data) return null;

    const { stats, queue, topPosts, activity, weeklyTraffic } = data;
    const [lead, ...rest] = topPosts;

    const waiting = [
        [queue.pendingPosts, 'story to review', 'stories to review', 'moderation'],
        [queue.flaggedComments, 'comment to check', 'comments to check', 'comments'],
        [queue.openFeedback, 'message from readers', 'messages from readers', 'feedback'],
        [queue.draftPosts, 'unfinished draft', 'unfinished drafts', 'posts?status=draft'],
        [queue.failingFeeds, 'RSS feed not working', 'RSS feeds not working', 'feeds'],
    ].filter(([count]) => count > 0);

    return (
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10 py-8 lg:py-12">
            <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 mb-8 lg:mb-10">
                <div>
                    <h1 className={`font-display font-bold text-4xl lg:text-[3.25rem] leading-[1.05] tracking-tight ${ink}`}>{today}</h1>
                    <p className={`mt-3 text-lg ${soft}`}>
                        {queue.pendingPosts > 0
                            ? `${plural(queue.pendingPosts, 'story is', 'stories are')} waiting for your review.`
                            : 'The review queue is clear.'}
                    </p>
                </div>
                <div className="flex gap-3 whitespace-nowrap">
                    <Link to={`${base}/posts/create`} className={`px-4 sm:px-5 py-3 text-sm font-semibold rounded-full border ${rule} ${ink} bg-white dark:bg-transparent hover:border-text-muted transition-colors ${focus}`}>
                        Write a story
                    </Link>
                    <Link to={`${base}/moderation`} className={`px-4 sm:px-5 py-3 text-sm font-semibold rounded-full bg-primary text-white hover:bg-primary-dark transition-colors ${focus}`}>
                        Review stories
                    </Link>
                </div>
            </header>

            <div className="grid lg:grid-cols-[minmax(0,1fr)_21rem] gap-6">
                {lead ? (
                    <Link
                        to={`/article/${lead.slug}`}
                        className={`group relative flex items-end min-h-90 lg:min-h-112 rounded-3xl overflow-hidden bg-surface-dark ${focus}`}
                    >
                        {lead.image && (
                            <img
                                src={lead.image}
                                alt=""
                                onError={hideBroken}
                                className="absolute inset-0 w-full h-full object-cover motion-safe:transition-transform motion-safe:duration-700 motion-safe:group-hover:scale-[1.02]"
                            />
                        )}
                        {/* Keeps the headline readable over any photo. */}
                        <div className="absolute inset-0 bg-linear-to-t from-black/85 via-black/60 to-black/10 sm:via-black/35 sm:to-transparent" />
                        <div className="relative p-6 sm:p-9 text-white max-w-2xl">
                            <p className="text-sm font-medium text-white/85">Your most read story</p>
                            <h2 className="mt-2 font-display font-bold text-2xl sm:text-3xl lg:text-4xl leading-tight text-balance">{lead.title}</h2>
                            <p className="mt-3 text-sm text-white/85">
                                {lead.views.toLocaleString()} reads{lead.categoryName ? ` in ${lead.categoryName}` : ''}
                            </p>
                        </div>
                    </Link>
                ) : (
                    <div className={`flex flex-col items-start justify-end min-h-90 rounded-3xl border border-dashed ${rule} p-8`}>
                        <h2 className={`font-display font-bold text-3xl ${ink}`}>Nothing published yet</h2>
                        <p className={`mt-2 ${soft}`}>Publish a story and the most read one will lead this page.</p>
                    </div>
                )}

                {plan ? (
                    <PlanPass
                        plan={plan}
                        action={(needsPayment) => (
                            <Link
                                to={`${base}/subscription`}
                                className={`block text-center px-5 py-3 text-sm font-semibold rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#13203D] ${needsPayment
                                    ? 'bg-primary hover:bg-primary-dark text-white'
                                    : 'bg-white/10 hover:bg-white/20 text-white'}`}
                            >
                                {needsPayment ? 'Renew plan' : 'Manage plan'}
                            </Link>
                        )}
                    />
                ) : (
                    <div className={`rounded-3xl border ${rule} flex items-center justify-center min-h-60`}>
                        {planError ? <ErrorState error={planError} onRetry={refetchPlan} /> : <LoadingState label="Loading your plan…" />}
                    </div>
                )}
            </div>

            <dl className={`grid grid-cols-2 lg:grid-cols-4 gap-y-8 my-10 lg:my-12 py-8 border-y ${rule}`}>
                {STATS.map(([key, label], i) => (
                    <div key={key} className={`flex flex-col ${rule} ${['', 'pl-5 border-l lg:pl-8', 'lg:pl-8 lg:border-l', 'pl-5 border-l lg:pl-8'][i]}`}>
                        <dt className={`text-sm ${soft}`}>{label}</dt>
                        <dd className={`mt-1 text-4xl font-semibold tracking-tight ${ink}`}>{formatNumber(stats[key]?.value ?? 0)}</dd>
                        {trend(stats[key]?.change) && <dd className={`mt-1.5 text-sm ${soft}`}>{trend(stats[key].change)}</dd>}
                    </div>
                ))}
            </dl>

            <div className="grid lg:grid-cols-[minmax(0,1fr)_21rem] gap-x-12 gap-y-12">
                <div className="space-y-12 min-w-0">
                    {rest.length > 0 && (
                        <section>
                            <SectionHead title="Also widely read" to={`${base}/analytics`} link="All analytics" />
                            <ol className={`divide-y divide-border dark:divide-border-dark`}>
                                {rest.map((post) => (
                                    <li key={post.id}>
                                        <Link to={`/article/${post.slug}`} className={`group flex items-center gap-5 py-4 rounded-lg ${focus}`}>
                                            <div className="flex-1 min-w-0">
                                                <h3 className={`font-display font-semibold text-lg leading-snug group-hover:text-primary transition-colors ${ink}`}>{post.title}</h3>
                                                <p className={`mt-1 text-sm ${soft}`}>
                                                    {post.views.toLocaleString()} reads{post.categoryName ? ` in ${post.categoryName}` : ''}
                                                </p>
                                            </div>
                                            {post.image && <img src={post.image} alt="" loading="lazy" onError={hideBroken} className="w-24 h-18 sm:w-28 sm:h-20 rounded-xl object-cover shrink-0" />}
                                        </Link>
                                    </li>
                                ))}
                            </ol>
                        </section>
                    )}

                    <section>
                        <SectionHead title="Reads this week" />
                        <WeekChart days={weeklyTraffic} />
                    </section>
                </div>

                <div className="space-y-12">
                    <section>
                        <SectionHead title="Waiting for you" />
                        {waiting.length === 0 ? (
                            <p className={`py-4 text-sm ${soft}`}>Nothing right now. New stories and comments will show up here.</p>
                        ) : (
                            <ul className="divide-y divide-border dark:divide-border-dark">
                                {waiting.map(([count, one, many, path]) => (
                                    <li key={path}>
                                        <Link to={`${base}/${path}`} className={`group flex items-baseline gap-3 py-3.5 rounded-lg ${focus}`}>
                                            <span className={`min-w-12 text-2xl font-semibold tracking-tight ${ink}`}>{count.toLocaleString()}</span>
                                            <span className={`flex-1 text-sm ${soft}`}>{count === 1 ? one : many}</span>
                                            <ChevronRight size={17} className="self-center text-text-muted group-hover:text-primary transition-colors" />
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    <section>
                        <SectionHead title="Latest in the newsroom" />
                        {activity.length === 0 ? (
                            <p className={`py-4 text-sm ${soft}`}>Edits, imports and payments will be listed here.</p>
                        ) : (
                            <ul className="pt-4 space-y-5">
                                {activity.slice(0, 6).map((item) => (
                                    <li key={item.id} className="text-sm">
                                        <p className={`font-medium ${ink}`}>{item.action}</p>
                                        {item.detail && <p className={`mt-0.5 line-clamp-2 ${soft}`}>{item.detail}</p>}
                                        <p className="mt-0.5 text-text-secondary dark:text-text-muted">
                                            {formatRelativeDate(item.createdAt)}{item.user ? ` by ${item.user}` : ''}
                                        </p>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            </div>
        </div>
    );
}

function SectionHead({ title, to, link }) {
    return (
        <div className={`flex items-baseline justify-between gap-4 pb-3 border-b-2 border-text-primary dark:border-text-inverse`}>
            <h2 className={`font-display font-bold text-xl ${ink}`}>{title}</h2>
            {to && <Link to={to} className={`text-sm font-medium text-primary dark:text-red-400 hover:underline rounded ${focus}`}>{link}</Link>}
        </div>
    );
}

/** One bar a day. The best day is labelled; the rest answer to hover or focus. */
function WeekChart({ days }) {
    const [picked, setPicked] = useState(null);
    const total = days.reduce((sum, d) => sum + d.views, 0);
    const peak = Math.max(...days.map((d) => d.views));
    const peakIndex = days.findIndex((d) => d.views === peak);

    if (total === 0) {
        return <p className={`py-5 text-sm ${soft}`}>No reads recorded in the last seven days. This fills in as people open stories.</p>;
    }

    const shown = picked ?? peakIndex;

    return (
        <div className="pt-5">
            <p className={`text-4xl font-semibold tracking-tight ${ink}`}>{total.toLocaleString()}</p>
            <ul className="flex items-end h-52 mt-6" onMouseLeave={() => setPicked(null)}>
                {days.map((d, i) => (
                    <li key={d.date} className="flex-1 h-full">
                        <button
                            type="button"
                            onMouseEnter={() => setPicked(i)}
                            onFocus={() => setPicked(i)}
                            onBlur={() => setPicked(null)}
                            onClick={() => setPicked(i)}
                            aria-label={`${d.day}: ${plural(d.views, 'read')}`}
                            className={`w-full h-full flex flex-col items-center justify-end rounded-lg ${focus}`}
                        >
                            <span className={`mb-1.5 text-sm font-semibold ${ink} ${shown === i ? '' : 'invisible'}`}>{formatNumber(d.views)}</span>
                            <span
                                className={`w-full max-w-10 rounded-t bg-primary transition-opacity ${picked === null || picked === i ? '' : 'opacity-40'}`}
                                style={{ height: `${(d.views / peak) * 72}%`, minHeight: d.views ? 3 : 0 }}
                            />
                            <span className={`w-full border-t ${rule} pt-2 text-sm ${soft}`}>{d.day}</span>
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
}
