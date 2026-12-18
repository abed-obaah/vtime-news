import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, ChevronDown, Circle, Clock, ExternalLink, X } from 'lucide-react';
import { adminApi } from '@/lib/api';
import { useApi } from '@/hooks/useApi';
import { countWords, splitParagraphs } from '@/lib/articleHtml';
import { formatDateTime } from '@/utils/helpers';
import { Spinner } from '@/components/ui/States';
import ImageUploadField from '@/components/ui/ImageUploadField';
import StoryEditor from '@/components/admin/StoryEditor';
import { useConfirm } from '@/contexts/FeedbackContext';

const EMPTY = {
    title: '',
    excerpt: '',
    content: '',
    image: '',
    category_id: '',
    author: '',
    tags: [],
    is_featured: false,
    is_breaking: false,
};

const STATUS = {
    pending: { label: 'Waiting for review', dot: 'bg-accent' },
    draft: { label: 'Draft', dot: 'bg-text-muted' },
    published: { label: 'Live on the site', dot: 'bg-success' },
    rejected: { label: 'Rejected', dot: 'bg-danger' },
    archived: { label: 'Archived', dot: 'bg-text-muted' },
};

const fromPost = (post) => ({
    title: post.title || '',
    excerpt: post.excerpt || '',
    content: post.content || '',
    image: post.image || '',
    category_id: post.categoryId ? String(post.categoryId) : '',
    author: post.author || '',
    tags: post.tags || [],
    is_featured: Boolean(post.isFeatured),
    is_breaking: Boolean(post.isBreaking),
});

const origin = (post) => {
    if (post.source === 'rss') return `Imported from ${post.sourceName || 'an RSS feed'}`;
    if (post.source === 'user') return 'Sent in by a reader';
    return 'Written in the newsroom';
};

// Fields sit directly on the page; the tint shows where they are.
const inPlace =
    'rounded-lg bg-transparent placeholder:text-text-muted hover:bg-surface-alt focus:bg-surface-alt dark:hover:bg-surface-dark dark:focus:bg-surface-dark focus:outline-none focus:ring-2 focus:ring-primary/30 transition-colors';

const quietButton =
    'px-4 py-2 text-sm font-semibold rounded-lg border border-border dark:border-border-dark text-text-primary dark:text-text-inverse hover:bg-surface-alt dark:hover:bg-surface-dark transition-colors disabled:opacity-50 cursor-pointer';

/** Opens the original in its own window on the right half of the screen. */
const openBeside = (e) => {
    const { availWidth, availHeight, availLeft = 0 } = window.screen;
    const width = Math.round(availWidth / 2);
    const opened = window.open('', 'original-story', `popup,width=${width},height=${availHeight},left=${availLeft + width},top=0`);

    // Blocked: let the link open a normal tab instead.
    if (!opened) return;

    e.preventDefault();
    opened.opener = null;
    opened.location.href = e.currentTarget.href;
    opened.focus();
};

/** A text box that grows with its text, so a long headline is never cut off. */
function GrowingText({ className = '', ...props }) {
    const ref = useRef(null);

    useLayoutEffect(() => {
        const el = ref.current;
        const fit = () => {
            el.style.height = 'auto';
            el.style.height = `${el.scrollHeight}px`;
        };

        fit();
        document.fonts?.ready.then(fit);
        window.addEventListener('resize', fit);
        return () => window.removeEventListener('resize', fit);
    }, [props.value]);

    return <textarea ref={ref} rows={1} className={`block w-full resize-none overflow-hidden ${className}`} {...props} />;
}

/**
 * One editor for both "write a new story" and "proofread a wire story". It is
 * laid out like ArticlePage, so editors work on what readers will see.
 *
 * @param {object|null} post   existing story (edit mode) or null (create mode)
 * @param {Function} onSubmit  async ({ payload, status }) => saved story, or null if it failed.
 *                             No status means "save it where it is".
 */
export default function PostForm({ post = null, onSubmit, submitting }) {
    const confirm = useConfirm();
    const navigate = useNavigate();
    const { data: categories } = useApi(() => adminApi.categories(), [], { initialData: [] });

    const [form, setForm] = useState(() => (post ? fromPost(post) : EMPTY));
    const [saved, setSaved] = useState(form);
    const [loadedId, setLoadedId] = useState(post?.id ?? null);
    const [tagInput, setTagInput] = useState('');

    // Re-fill the form when a different story is handed in.
    if (post && loadedId !== post.id) {
        setLoadedId(post.id);
        setForm(fromPost(post));
        setSaved(fromPost(post));
    }

    const isEdit = Boolean(post);
    const isLive = post?.status === 'published';
    const isPending = post?.status === 'pending';
    const isDirty = JSON.stringify(form) !== JSON.stringify(saved);

    useEffect(() => {
        if (!isDirty) return undefined;

        const warn = (e) => e.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [isDirty]);

    const change = (field, value) => setForm((f) => ({ ...f, [field]: value }));
    const set = (field) => (e) => change(field, e.target.type === 'checkbox' ? e.target.checked : e.target.value);

    const addTag = () => {
        const tag = tagInput.trim().toLowerCase();
        if (tag && !form.tags.includes(tag) && form.tags.length < 12) change('tags', [...form.tags, tag]);
        setTagInput('');
    };

    const submit = async (status) => {
        if (submitting) return;

        const result = await onSubmit({
            status,
            payload: {
                title: form.title.trim(),
                // Blank asks the server to use the opening lines.
                excerpt: form.excerpt.trim() || null,
                content: splitParagraphs(form.content),
                image: form.image.trim() || null,
                category_id: form.category_id ? Number(form.category_id) : null,
                author: form.author.trim() || undefined,
                tags: form.tags,
                is_featured: form.is_featured,
                is_breaking: form.is_breaking,
            },
        });

        if (!result) return;

        const excerpt = form.excerpt.trim() ? form.excerpt : result.excerpt || '';
        setForm((f) => (f.excerpt === form.excerpt ? { ...f, excerpt } : f));
        setSaved({ ...form, excerpt });
    };

    const save = () => submit(isEdit ? undefined : 'draft');

    const category = (categories || []).find((c) => String(c.id) === form.category_id);
    const words = countWords(form.content);
    // Most feeds send a sentence or two, which looks like a story cut short.
    const isSummaryOnly = post?.source === 'rss' && Boolean(post.sourceUrl) && words < 120;
    const status = STATUS[post?.status] || STATUS.draft;

    const checks = [
        ['Headline', form.title.trim().length >= 3],
        ['Story', words > 0],
        ['Summary', Boolean(form.excerpt.trim()), 'Left blank, the opening lines are used.'],
        ['Section', Boolean(form.category_id), 'Without one, the story isn’t listed in any section.'],
        ['Lead photo', Boolean(form.image.trim()), 'Also shown when the link is shared on WhatsApp.'],
    ];

    return (
        <form
            onSubmit={(e) => e.preventDefault()}
            onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
                    e.preventDefault();
                    save();
                }
            }}
            className="min-h-screen"
        >
            <div className="sticky top-0 z-20 bg-white dark:bg-surface-dark-alt border-b border-border dark:border-border-dark">
                <div className="min-h-16 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 lg:px-6 py-2.5">
                    <Link
                        to={isPending ? '/onlyadmindashboard/moderation' : '/onlyadmindashboard/posts'}
                        onClick={async (e) => {
                            if (!isDirty) return;
                            e.preventDefault();
                            const to = e.currentTarget.getAttribute('href');
                            if (await confirm({ title: 'Leave without saving?', message: 'Your changes to this story will be lost.', confirmLabel: 'Leave', cancelLabel: 'Keep editing', danger: true })) navigate(to);
                        }}
                        className="p-2 -ml-2 rounded-lg text-text-secondary dark:text-text-muted hover:bg-surface-alt dark:hover:bg-surface-dark"
                        aria-label={isPending ? 'Back to moderation' : 'Back to posts'}
                    >
                        <ArrowLeft size={20} />
                    </Link>

                    <div className="flex-1 min-w-0">
                        <h1 className="flex items-center gap-2 text-sm font-semibold text-text-primary dark:text-text-inverse">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${status.dot}`} />
                            {isEdit ? status.label : 'New story'}
                        </h1>
                        <p role="status" className="text-xs text-text-secondary dark:text-text-muted">
                            {submitting ? 'Saving…' : isDirty ? 'Unsaved changes' : isEdit ? 'All changes saved' : 'Not saved yet'}
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        {submitting && <Spinner size={16} className="text-text-muted" />}
                        {isPending && (
                            <button type="button" onClick={() => submit('rejected')} disabled={submitting} className="px-3 py-2 text-sm font-semibold rounded-lg text-danger hover:bg-danger/10 transition-colors disabled:opacity-50 cursor-pointer">
                                Reject
                            </button>
                        )}
                        {!isLive && (
                            <button type="button" onClick={save} disabled={submitting} className={quietButton}>
                                {isEdit ? 'Save' : 'Save draft'}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => (isLive ? save() : submit('published'))}
                            disabled={submitting}
                            className="px-5 py-2 text-sm font-semibold rounded-lg bg-primary text-white hover:bg-primary-dark transition-colors disabled:opacity-50 cursor-pointer"
                        >
                            {isLive ? 'Update live story' : 'Publish'}
                        </button>
                    </div>
                </div>
            </div>

            <div className="grid xl:grid-cols-[minmax(0,1fr)_19rem]">
                {/* The story, laid out as on ArticlePage */}
                <div className="bg-white dark:bg-surface-dark-alt xl:border-r border-border dark:border-border-dark">
                    <div className="max-w-3xl mx-auto px-5 sm:px-10 pt-10 pb-24">
                        <div className="flex flex-wrap items-center gap-2 mb-4">
                            <div className="relative">
                                <select
                                    aria-label="Section"
                                    value={form.category_id}
                                    onChange={set('category_id')}
                                    style={category ? { backgroundColor: category.color || '#6B7280' } : undefined}
                                    className={`appearance-none pl-3.5 pr-8 py-1.5 text-sm font-semibold rounded-full cursor-pointer focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary/50 ${category
                                        ? 'text-white'
                                        : 'border border-dashed border-text-muted text-text-secondary dark:text-text-muted bg-transparent'}`}
                                >
                                    <option value="" className="text-black bg-white">Choose a section</option>
                                    {(categories || []).map((c) => (
                                        <option key={c.id} value={c.id} className="text-black bg-white">{c.name}</option>
                                    ))}
                                </select>
                                <ChevronDown size={15} className={`absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${category ? 'text-white' : 'text-text-muted'}`} />
                            </div>
                            {form.is_breaking && (
                                <span className="px-3.5 py-1.5 text-sm font-semibold rounded-full bg-primary text-white">Breaking</span>
                            )}
                        </div>

                        <GrowingText
                            aria-label="Headline"
                            placeholder="Headline"
                            value={form.title}
                            onChange={(e) => change('title', e.target.value.replace(/\n/g, ' '))}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') e.preventDefault();
                            }}
                            maxLength={480}
                            className={`${inPlace} -mx-3 px-3 py-1 mb-2 w-[calc(100%+1.5rem)]! text-3xl lg:text-[2.75rem] font-bold leading-tight font-display text-text-primary dark:text-text-inverse`}
                        />

                        <GrowingText
                            aria-label="Summary"
                            placeholder="Summary. Leave blank to use the opening lines."
                            value={form.excerpt}
                            onChange={set('excerpt')}
                            maxLength={1000}
                            className={`${inPlace} -mx-3 px-3 py-2 mb-3 w-[calc(100%+1.5rem)]! text-lg leading-relaxed text-text-secondary dark:text-text-muted`}
                        />

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pb-6 mb-8 border-b border-border dark:border-border-dark text-sm text-text-secondary dark:text-text-muted">
                            <label className="flex items-center gap-1">
                                By
                                <input
                                    type="text"
                                    value={form.author}
                                    onChange={set('author')}
                                    placeholder="Vtime News"
                                    maxLength={120}
                                    className={`${inPlace} px-2 py-1 w-48 font-semibold text-text-primary dark:text-text-inverse`}
                                />
                            </label>
                            {isLive && <span>{formatDateTime(post.publishedAt)}</span>}
                            <span className="flex items-center gap-1.5">
                                <Clock size={14} /> {Math.max(1, Math.ceil(words / 200))} min read
                            </span>
                        </div>

                        <div className="mb-8">
                            <ImageUploadField value={form.image} onChange={(url) => change('image', url)} />
                        </div>

                        {isSummaryOnly && (
                            <div className="mb-6 p-4 rounded-lg bg-surface-alt dark:bg-surface-dark text-sm leading-relaxed text-text-secondary dark:text-text-muted">
                                <p className="font-semibold text-text-primary dark:text-text-inverse">This is only a summary</p>
                                <p>
                                    {post.sourceName || 'This feed'} doesn’t send the full article. Open the original beside this page, then write your own version below.
                                </p>
                                <a href={post.sourceUrl} onClick={openBeside} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 mt-2 font-semibold text-primary hover:underline">
                                    Open the original <ExternalLink size={14} />
                                </a>
                            </div>
                        )}

                        <StoryEditor key={loadedId ?? 'new'} value={form.content} onChange={(html) => change('content', html)} />

                        <div className="mt-10 pt-6 border-t border-border dark:border-border-dark">
                            <h2 className="mb-3 text-sm font-semibold text-text-primary dark:text-text-inverse">Tags</h2>
                            <div className="flex flex-wrap items-center gap-2">
                                {form.tags.map((tag) => (
                                    <span key={tag} className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 text-sm rounded-full border border-border dark:border-border-dark text-text-secondary dark:text-text-muted">
                                        #{tag}
                                        <button type="button" onClick={() => change('tags', form.tags.filter((t) => t !== tag))} aria-label={`Remove ${tag}`} className="p-0.5 rounded-full hover:text-danger cursor-pointer">
                                            <X size={14} />
                                        </button>
                                    </span>
                                ))}
                                {form.tags.length < 12 && (
                                    <input
                                        type="text"
                                        aria-label="Add a tag"
                                        value={tagInput}
                                        onChange={(e) => setTagInput(e.target.value)}
                                        onBlur={addTag}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' || e.key === ',') {
                                                e.preventDefault();
                                                addTag();
                                            }
                                        }}
                                        placeholder="Add a tag, then press Enter"
                                        maxLength={60}
                                        className={`${inPlace} px-3 py-1.5 w-56 text-sm text-text-primary dark:text-text-inverse`}
                                    />
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Everything readers don't see */}
                <aside className="px-5 sm:px-10 xl:px-6 py-8">
                    <div className="xl:sticky xl:top-24 space-y-8 text-sm text-text-secondary dark:text-text-muted">
                        <section>
                            <h2 className="mb-3 font-semibold text-text-primary dark:text-text-inverse">{isLive ? 'Story check' : 'Before you publish'}</h2>
                            <ul className="space-y-2.5">
                                {checks.map(([label, done, hint]) => (
                                    <li key={label} className="flex gap-2.5">
                                        {done
                                            ? <Check size={17} className="mt-0.5 shrink-0 text-success" aria-label="Done" />
                                            : <Circle size={17} className="mt-0.5 shrink-0 text-text-muted" aria-label="Missing" />}
                                        <span>
                                            <span className={done ? '' : 'font-medium text-text-primary dark:text-text-inverse'}>{label}</span>
                                            {!done && hint && <span className="block text-xs leading-relaxed">{hint}</span>}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </section>

                        <section>
                            <h2 className="mb-3 font-semibold text-text-primary dark:text-text-inverse">Placement</h2>
                            <div className="space-y-3">
                                <label className="flex items-center gap-2.5 cursor-pointer">
                                    <input type="checkbox" checked={form.is_featured} onChange={set('is_featured')} className="w-4 h-4 accent-primary cursor-pointer" />
                                    Feature on the homepage
                                </label>
                                <label className="flex items-center gap-2.5 cursor-pointer">
                                    <input type="checkbox" checked={form.is_breaking} onChange={set('is_breaking')} className="w-4 h-4 accent-primary cursor-pointer" />
                                    Mark as breaking news
                                </label>
                            </div>
                        </section>

                        <section>
                            <h2 className="mb-3 font-semibold text-text-primary dark:text-text-inverse">About this story</h2>
                            <div className="space-y-2">
                                <p>{words.toLocaleString()} {words === 1 ? 'word' : 'words'}</p>
                                {isEdit && <p>{origin(post)}, {formatDateTime(post.createdAt)}</p>}
                                {post?.reviewedBy && <p>Last reviewed by {post.reviewedBy}</p>}
                                {post?.reviewNote && <p>Review note: {post.reviewNote}</p>}
                                {post?.sourceUrl && (
                                    <a href={post.sourceUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 font-medium text-primary hover:underline">
                                        Read the original <ExternalLink size={14} />
                                    </a>
                                )}
                                {isLive && (
                                    <Link to={`/article/${post.slug}`} target="_blank" className="flex items-center gap-1.5 font-medium text-primary hover:underline">
                                        View on the site <ExternalLink size={14} />
                                    </Link>
                                )}
                            </div>
                        </section>

                        {isEdit && post.status !== 'draft' && (
                            <button
                                type="button"
                                disabled={submitting}
                                onClick={async () => {
                                    if (!isLive || await confirm({ title: 'Unpublish this story?', message: 'It comes off the site and moves to drafts. You can publish it again later.', confirmLabel: 'Unpublish', danger: true })) submit('draft');
                                }}
                                className={quietButton}
                            >
                                {isLive ? 'Take off the site' : 'Move to drafts'}
                            </button>
                        )}
                    </div>
                </aside>
            </div>
        </form>
    );
}
