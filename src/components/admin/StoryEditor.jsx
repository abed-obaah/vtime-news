import { useEffect, useRef, useState } from 'react';
import {
    ArrowDown, ArrowUp, Bold, Code, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, Loader2, Quote, Redo2, Trash2, Underline, Undo2, Unlink,
} from 'lucide-react';
import { cleanHtml, escapeHtml, splitParagraphs, toEditable } from '@/lib/articleHtml';
import { ACCEPTED_IMAGES, uploadImage } from '@/lib/uploadImage';

const run = (command, value) => document.execCommand(command, false, value);

const TOOLS = [
    [['h2', 'Subheading', Heading2], ['h3', 'Small subheading', Heading3]],
    [['bold', 'Bold', Bold], ['italic', 'Italic', Italic], ['underline', 'Underline', Underline]],
    [['quote', 'Quote', Quote], ['ul', 'Bulleted list', List], ['ol', 'Numbered list', ListOrdered]],
    [['link', 'Link', Link2], ['photo', 'Add photo', ImagePlus]],
    [['undo', 'Undo', Undo2], ['redo', 'Redo', Redo2]],
];

const COMMANDS = { ul: 'insertUnorderedList', ol: 'insertOrderedList' };

/** Writes the story body in the same type readers see, with an HTML view for hand edits. */
export default function StoryEditor({ value, onChange }) {
    const editorRef = useRef(null);
    const fileRef = useRef(null);
    const rangeRef = useRef(null);
    const shownRef = useRef(null);

    const [htmlView, setHtmlView] = useState(false);
    const [active, setActive] = useState({});
    const [link, setLink] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState(null);
    const [picked, setPicked] = useState(null);

    // The browser owns the editable DOM; only write to it when the story
    // changes from outside (first load, or coming back from the HTML view).
    useEffect(() => {
        const editor = editorRef.current;
        if (!editor || (shownRef.current === value && editor.innerHTML)) return;

        editor.innerHTML = toEditable(value);
        shownRef.current = value;
    }, [value, htmlView]);

    // Keeps the toolbar in step with the cursor.
    useEffect(() => {
        const update = () => {
            const selection = document.getSelection();
            const node = selection?.anchorNode;
            if (!node || !editorRef.current?.contains(node)) return;

            const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
            const inside = (tag) => {
                const match = el.closest(tag);
                return Boolean(match && editorRef.current.contains(match));
            };

            rangeRef.current = selection.getRangeAt(0).cloneRange();
            setActive({
                bold: document.queryCommandState('bold'),
                italic: document.queryCommandState('italic'),
                underline: document.queryCommandState('underline'),
                h2: inside('h2'),
                h3: inside('h3'),
                quote: inside('blockquote'),
                ul: inside('ul'),
                ol: inside('ol'),
                link: inside('a'),
            });
        };

        document.addEventListener('selectionchange', update);
        return () => document.removeEventListener('selectionchange', update);
    }, []);

    const emit = () => {
        const editor = editorRef.current;
        const isEmpty = !editor.textContent.trim() && !editor.querySelector('img,table,hr');
        const html = isEmpty ? '' : editor.innerHTML.replace(/ class="is-selected"/g, '');

        shownRef.current = html;
        onChange(html);
    };

    const restoreSelection = () => {
        editorRef.current.focus();
        if (!rangeRef.current) return;

        const selection = document.getSelection();
        selection.removeAllRanges();
        selection.addRange(rangeRef.current);
    };

    const format = (command, commandValue) => {
        restoreSelection();
        run('defaultParagraphSeparator', 'p');
        run(command, commandValue);

        // Removing a quote can leave its text outside any paragraph.
        if (document.getSelection().anchorNode?.parentNode === editorRef.current
            && document.getSelection().anchorNode.nodeType === Node.TEXT_NODE) run('formatBlock', 'p');

        // Chrome can leave a new list inside its old paragraph, which is invalid HTML.
        editorRef.current.querySelectorAll('p > ul, p > ol').forEach((list) => {
            const selection = document.getSelection();
            const { anchorNode, anchorOffset } = selection;
            list.parentElement.replaceWith(...list.parentElement.childNodes);
            if (anchorNode?.isConnected) selection.collapse(anchorNode, anchorOffset);
        });

        emit();
    };

    const applyLink = () => {
        const typed = link.trim();
        if (!typed) return setLink(null);

        const url = /^(https?:|\/|#)/i.test(typed) ? typed : `https://${typed}`;
        const hasSelection = rangeRef.current && !rangeRef.current.collapsed;

        if (hasSelection) format('createLink', url);
        else format('insertHTML', `<a href="${escapeHtml(url)}">${escapeHtml(typed)}</a>`);

        return setLink(null);
    };

    // The top-level block (paragraph, heading, photo…) holding the cursor.
    const blockAtCursor = () => {
        const editor = editorRef.current;
        const node = rangeRef.current?.startContainer;
        if (!node || !editor.contains(node) || node === editor) return null;

        let block = node;
        while (block.parentNode !== editor) block = block.parentNode;
        return block;
    };

    const select = (figure) => {
        editorRef.current?.querySelectorAll('figure.is-selected').forEach((f) => f.classList.remove('is-selected'));
        if (figure) figure.classList.add('is-selected');
        setPicked(figure ? {
            figure,
            top: figure.offsetTop,
            first: !figure.previousElementSibling,
            last: !figure.nextElementSibling,
        } : null);
    };

    // Photos go between paragraphs: after the one holding the cursor, or in
    // place of an empty line, or at the end when nothing is selected.
    const placePhotos = (urls) => {
        const editor = editorRef.current;
        const figures = urls.map((url) => {
            const figure = document.createElement('figure');
            figure.innerHTML = `<img src="${escapeHtml(url)}" alt=""><figcaption></figcaption>`;
            return figure;
        });

        const anchor = blockAtCursor();
        const emptyLine = anchor?.localName === 'p' && !anchor.textContent.trim() && !anchor.querySelector('img');

        if (emptyLine) anchor.replaceWith(...figures);
        else if (anchor) anchor.after(...figures);
        else editor.append(...figures);

        // Always leave a line after the photo to keep writing on.
        const last = figures[figures.length - 1];
        let next = last.nextElementSibling;
        if (!next || next.localName === 'figure') {
            next = document.createElement('p');
            next.innerHTML = '<br>';
            last.after(next);
        }

        const range = document.createRange();
        range.setStart(next, 0);
        range.collapse(true);
        rangeRef.current = range;

        editor.focus();
        const selection = document.getSelection();
        selection.removeAllRanges();
        selection.addRange(range.cloneRange());

        emit();
    };

    const insertImages = async (fileList) => {
        const files = [...(fileList || [])].filter((file) => file.type.startsWith('image/'));
        if (!files.length) return;

        setError(null);
        setUploading(true);

        try {
            const urls = await Promise.all(files.map((file) => uploadImage(file)));
            placePhotos(urls);
        } catch (err) {
            setError(err?.message || 'The photo could not be uploaded. Try again.');
        } finally {
            setUploading(false);
        }
    };

    const movePhoto = (direction) => {
        const { figure } = picked;
        const sibling = direction === 'up' ? figure.previousElementSibling : figure.nextElementSibling;
        if (!sibling) return;

        if (direction === 'up') sibling.before(figure);
        else sibling.after(figure);

        emit();
        select(figure);
        figure.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };

    const removePhoto = () => {
        picked.figure.remove();
        if (!editorRef.current.firstElementChild) editorRef.current.innerHTML = '<p><br></p>';
        select(null);
        emit();
    };

    const onDrop = (e) => {
        if (!e.dataTransfer?.files?.length) return;
        e.preventDefault();

        const range = document.caretRangeFromPoint?.(e.clientX, e.clientY);
        if (range && editorRef.current.contains(range.startContainer)) rangeRef.current = range;
        insertImages(e.dataTransfer.files);
    };

    const onPaste = (e) => {
        const html = e.clipboardData.getData('text/html');
        const text = e.clipboardData.getData('text/plain');
        const images = [...e.clipboardData.files].filter((file) => file.type.startsWith('image/'));

        // A copied photo or screenshot is uploaded and placed like any other.
        if (images.length && !text) {
            e.preventDefault();
            insertImages(images);
            return;
        }
        if (!html && !text) return;

        e.preventDefault();
        // Every line becomes its own paragraph, so a pasted story never lands as one block.
        const lines = text.split(/\n/).map((p) => p.trim()).filter(Boolean);

        if (html) run('insertHTML', splitParagraphs(cleanHtml(html)));
        else if (lines.length > 1) run('insertHTML', lines.map((p) => `<p>${escapeHtml(p)}</p>`).join(''));
        else run('insertText', text);

        emit();
    };

    const act = (name) => {
        switch (name) {
            case 'h2':
            case 'h3':
                return format('formatBlock', active[name] ? 'p' : name);
            case 'quote':
                return active.quote ? format('outdent') : format('formatBlock', 'blockquote');
            case 'link':
                if (active.link) return format('unlink');
                return setLink(link === null ? '' : null);
            case 'photo':
                return fileRef.current?.click();
            default:
                return format(COMMANDS[name] || name);
        }
    };

    return (
        <div>
            <div className="lg:sticky lg:top-16 z-10 -mx-3 mb-6 bg-white dark:bg-surface-dark-alt border-y border-border dark:border-border-dark">
                <div role="toolbar" aria-label="Story formatting" className="flex flex-wrap items-center gap-y-1 px-1 py-1.5">
                    {!htmlView && TOOLS.map((group) => (
                        <div key={group[0][0]} className="flex items-center pr-1.5 mr-1.5 border-r border-border dark:border-border-dark">
                            {group.map(([name, title, ToolIcon]) => {
                                const on = Boolean(active[name]) || (name === 'link' && link !== null);
                                const Icon = name === 'photo' && uploading ? Loader2 : name === 'link' && active.link ? Unlink : ToolIcon;
                                const label = name === 'link' && active.link ? 'Remove link' : title;

                                return (
                                    <button
                                        key={name}
                                        type="button"
                                        title={label}
                                        aria-label={label}
                                        aria-pressed={on}
                                        disabled={uploading}
                                        // Keeps the text selected while the button is pressed.
                                        onMouseDown={(e) => e.preventDefault()}
                                        onClick={() => act(name)}
                                        className={`p-2 rounded-md transition-colors cursor-pointer disabled:opacity-50 ${on
                                            ? 'bg-text-primary text-white dark:bg-white dark:text-text-primary'
                                            : 'text-text-secondary dark:text-text-muted hover:bg-surface-alt dark:hover:bg-surface-dark hover:text-text-primary dark:hover:text-white'}`}
                                    >
                                        <span className="flex items-center gap-1.5">
                                            <Icon size={17} className={Icon === Loader2 ? 'animate-spin' : ''} />
                                            {name === 'photo' && <span className="text-sm font-medium pr-0.5">{uploading ? 'Uploading…' : 'Photo'}</span>}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                    <button
                        type="button"
                        onClick={() => {
                            shownRef.current = null;
                            rangeRef.current = null;
                            setLink(null);
                            setActive({});
                            setPicked(null);
                            setHtmlView((on) => !on);
                        }}
                        className="ml-auto flex items-center gap-1.5 px-2.5 py-2 text-sm rounded-md text-text-secondary dark:text-text-muted hover:bg-surface-alt dark:hover:bg-surface-dark cursor-pointer"
                    >
                        <Code size={16} /> {htmlView ? 'Back to story' : 'Edit HTML'}
                    </button>
                </div>

                {link !== null && (
                    <div className="flex gap-2 px-2 pb-2">
                        <input
                            type="text"
                            autoFocus
                            aria-label="Link address"
                            placeholder="Paste a link"
                            value={link}
                            onChange={(e) => setLink(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    applyLink();
                                }
                                if (e.key === 'Escape') setLink(null);
                            }}
                            className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-border dark:border-border-dark bg-white dark:bg-surface-dark focus:outline-none focus:ring-2 focus:ring-primary/40"
                        />
                        <button type="button" onClick={applyLink} className="px-4 text-sm font-semibold rounded-lg bg-text-primary text-white dark:bg-surface-dark cursor-pointer">
                            Add link
                        </button>
                    </div>
                )}
            </div>

            {!htmlView && (
                <p className="-mt-4 mb-6 text-xs text-text-muted">
                    To add a photo inside the story, click the paragraph it should follow and press Photo. Add as many as you like, or drag them in. Click a photo to move or remove it.
                </p>
            )}

            {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}

            {htmlView ? (
                <textarea
                    aria-label="Story HTML"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    spellCheck={false}
                    className="w-full min-h-125 p-4 font-mono text-sm leading-relaxed rounded-lg bg-surface-alt dark:bg-surface-dark border border-border dark:border-border-dark focus:outline-none focus:ring-2 focus:ring-primary/40 resize-y"
                />
            ) : (
                <div className="relative">
                    {!value && (
                        <p aria-hidden="true" className="prose absolute inset-x-0 top-0 pointer-events-none text-text-muted">
                            Write the story…
                        </p>
                    )}
                    <div
                        ref={editorRef}
                        contentEditable
                        suppressContentEditableWarning
                        role="textbox"
                        aria-multiline="true"
                        aria-label="Story"
                        onFocus={() => run('defaultParagraphSeparator', 'p')}
                        onInput={emit}
                        onPaste={onPaste}
                        onDrop={onDrop}
                        onKeyDown={() => picked && select(null)}
                        onClick={(e) => select(e.target.localName === 'img' ? e.target.closest('figure') : null)}
                        className="story-editor prose max-w-none min-h-80 text-gray-900 dark:text-white focus:outline-none"
                    />

                    {picked && (
                        <div
                            role="toolbar"
                            aria-label="Photo"
                            style={{ top: picked.top + 8 }}
                            className="absolute right-2 z-10 flex items-center gap-0.5 p-1 rounded-lg shadow-lg bg-text-primary text-white"
                        >
                            <PhotoButton label="Move up" icon={ArrowUp} disabled={picked.first} onClick={() => movePhoto('up')} />
                            <PhotoButton label="Move down" icon={ArrowDown} disabled={picked.last} onClick={() => movePhoto('down')} />
                            <PhotoButton label="Remove photo" icon={Trash2} onClick={removePhoto} />
                        </div>
                    )}
                </div>
            )}

            <input
                ref={fileRef}
                type="file"
                accept={ACCEPTED_IMAGES}
                multiple
                onChange={(e) => {
                    insertImages(e.target.files);
                    e.target.value = '';
                }}
                className="hidden"
            />
        </div>
    );
}

function PhotoButton({ label, icon: Icon, disabled = false, onClick }) {
    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onClick}
            className="p-2 rounded-md hover:bg-white/15 disabled:opacity-40 cursor-pointer"
        >
            <Icon size={16} />
        </button>
    );
}
