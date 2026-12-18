import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

/**
 * The site's own replacements for window.alert / confirm / prompt:
 *   const notify = useToast();     notify({ tone: 'success', text: 'Saved.' })
 *   const confirm = useConfirm();  if (await confirm({ title, message, danger: true })) …
 *   const prompt = usePrompt();    const name = await prompt({ title, label })  // null on cancel
 */
const FeedbackContext = createContext(null);

const TONES = {
    success: { icon: CheckCircle2, bar: 'bg-success', text: 'text-success' },
    error: { icon: XCircle, bar: 'bg-danger', text: 'text-danger' },
    warning: { icon: AlertTriangle, bar: 'bg-accent', text: 'text-accent' },
    info: { icon: Info, bar: 'bg-info', text: 'text-info' },
};

const MAX_TOASTS = 4;
let nextId = 0;

export function FeedbackProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const [dialog, setDialog] = useState(null);

    const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

    const notify = useCallback((notice) => {
        if (!notice?.text) return;
        const tone = TONES[notice.tone] ? notice.tone : 'info';
        const id = ++nextId;
        setToasts((list) => [...list, { id, tone, text: String(notice.text) }].slice(-MAX_TOASTS));
        return id;
    }, []);

    // Both dialogs resolve a promise, so callers read like the native ones did.
    const open = useCallback((options, withInput) => new Promise((resolve) => {
        setDialog({ ...options, withInput, resolve });
    }), []);

    const confirm = useCallback((options) => open(typeof options === 'string' ? { message: options } : options, false), [open]);
    const prompt = useCallback((options) => open(typeof options === 'string' ? { title: options } : options, true), [open]);

    const close = (value) => {
        dialog?.resolve(value);
        setDialog(null);
    };

    const value = useMemo(() => ({ notify, confirm, prompt }), [notify, confirm, prompt]);

    return (
        <FeedbackContext.Provider value={value}>
            {children}
            <ToastStack toasts={toasts} onDismiss={dismiss} />
            {dialog && <Dialog key={dialog.title + dialog.message} dialog={dialog} onClose={close} />}
        </FeedbackContext.Provider>
    );
}

const useFeedback = () => {
    const context = useContext(FeedbackContext);
    if (!context) throw new Error('Wrap the app in <FeedbackProvider>.');
    return context;
};

export const useToast = () => useFeedback().notify;
export const useConfirm = () => useFeedback().confirm;
export const usePrompt = () => useFeedback().prompt;

function ToastStack({ toasts, onDismiss }) {
    return (
        <div
            aria-live="polite"
            className="fixed z-100 bottom-4 inset-x-4 sm:inset-x-auto sm:right-4 sm:w-96 flex flex-col gap-2 pointer-events-none"
        >
            {toasts.map((toast) => <Toast key={toast.id} toast={toast} onDismiss={onDismiss} />)}
        </div>
    );
}

function Toast({ toast, onDismiss }) {
    const { icon: Icon, bar, text } = TONES[toast.tone];
    const [paused, setPaused] = useState(false);
    const [shown, setShown] = useState(false);

    useEffect(() => {
        const frame = requestAnimationFrame(() => setShown(true));
        return () => cancelAnimationFrame(frame);
    }, []);

    // Errors stay a little longer; hovering keeps any toast open.
    useEffect(() => {
        if (paused) return undefined;
        const timer = setTimeout(() => onDismiss(toast.id), toast.tone === 'error' ? 7000 : 4500);
        return () => clearTimeout(timer);
    }, [paused, toast.id, toast.tone, onDismiss]);

    return (
        <div
            role={toast.tone === 'error' ? 'alert' : 'status'}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            className={`pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-xl border border-border dark:border-border-dark bg-white dark:bg-surface-dark-alt shadow-lg pl-4 pr-2 py-3 transition-all duration-200 ${shown ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'}`}
        >
            <span className={`absolute inset-y-0 left-0 w-1 ${bar}`} aria-hidden="true" />
            <Icon size={18} className={`mt-0.5 shrink-0 ${text}`} aria-hidden="true" />
            <p className="flex-1 min-w-0 text-sm leading-snug text-text-primary dark:text-text-inverse wrap-break-word">{toast.text}</p>
            <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label="Dismiss"
                className="p-1 rounded-md text-text-muted hover:text-text-primary dark:hover:text-white hover:bg-surface-alt dark:hover:bg-surface-dark cursor-pointer"
            >
                <X size={16} />
            </button>
        </div>
    );
}

function Dialog({ dialog, onClose }) {
    const {
        title, message, withInput, danger = false,
        confirmLabel = withInput ? 'OK' : danger ? 'Delete' : 'Confirm',
        cancelLabel = 'Cancel', label, placeholder, defaultValue = '', required = false,
    } = dialog;

    const [text, setText] = useState(defaultValue);
    const inputRef = useRef(null);
    const cancelRef = useRef(null);
    const confirmRef = useRef(null);
    const panelRef = useRef(null);
    const cancelValue = withInput ? null : false;
    const blocked = withInput && required && !text.trim();

    const submit = () => {
        if (blocked) return;
        onClose(withInput ? text : true);
    };

    // Destructive choices start on Cancel so Enter can't delete by accident.
    useEffect(() => {
        const previous = document.activeElement;
        (withInput ? inputRef : danger ? cancelRef : confirmRef).current?.focus();
        const { overflow } = document.body.style;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = overflow;
            previous?.focus?.();
        };
    }, [withInput, danger]);

    const onKeyDown = (e) => {
        if (e.key === 'Escape') {
            e.stopPropagation();
            onClose(cancelValue);
        }
        // Keeps Tab inside the dialog.
        if (e.key === 'Tab') {
            const items = panelRef.current.querySelectorAll('input,button:not([disabled])');
            const first = items[0];
            const last = items[items.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
    };

    return (
        <div className="fixed inset-0 z-110 flex items-end sm:items-center justify-center p-4" onKeyDown={onKeyDown}>
            <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => onClose(cancelValue)} aria-hidden="true" />
            <div
                ref={panelRef}
                role={danger ? 'alertdialog' : 'dialog'}
                aria-modal="true"
                aria-labelledby="feedback-dialog-title"
                className="relative w-full max-w-md rounded-2xl bg-white dark:bg-surface-dark-alt border border-border dark:border-border-dark shadow-2xl p-6"
            >
                <div className="flex gap-4">
                    {danger && (
                        <span className="shrink-0 grid place-items-center w-10 h-10 rounded-full bg-danger/10 text-danger" aria-hidden="true">
                            <AlertTriangle size={20} />
                        </span>
                    )}
                    <div className="flex-1 min-w-0">
                        <h2 id="feedback-dialog-title" className="text-lg font-bold font-display text-text-primary dark:text-text-inverse">
                            {title || (danger ? 'Are you sure?' : 'Please confirm')}
                        </h2>
                        {message && <p className="mt-1.5 text-sm leading-relaxed text-text-secondary dark:text-text-muted">{message}</p>}

                        {withInput && (
                            <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="mt-4">
                                {label && <label htmlFor="feedback-dialog-input" className="block mb-1.5 text-sm font-semibold text-text-primary dark:text-text-inverse">{label}</label>}
                                <input
                                    id="feedback-dialog-input"
                                    ref={inputRef}
                                    value={text}
                                    placeholder={placeholder}
                                    onChange={(e) => setText(e.target.value)}
                                    className="w-full px-4 py-2.5 text-sm rounded-xl border border-border dark:border-border-dark bg-surface-alt dark:bg-surface-dark text-text-primary dark:text-text-inverse focus:outline-none focus:ring-2 focus:ring-primary/30"
                                />
                            </form>
                        )}
                    </div>
                </div>

                <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                    <button
                        ref={cancelRef}
                        type="button"
                        onClick={() => onClose(cancelValue)}
                        className="px-4 py-2.5 text-sm font-semibold rounded-xl border border-border dark:border-border-dark text-text-primary dark:text-text-inverse hover:bg-surface-alt dark:hover:bg-surface-dark cursor-pointer"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        ref={confirmRef}
                        type="button"
                        disabled={blocked}
                        onClick={submit}
                        className={`px-4 py-2.5 text-sm font-semibold rounded-xl text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${danger ? 'bg-danger hover:bg-red-600' : 'bg-primary hover:bg-primary-dark'}`}
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
