/**
 * Mirrors the whitelist in backend/app/Services/HtmlSanitizer.php, so what the
 * editor shows is what the server will keep. The server stays the authority.
 */
const ALLOWED = {
    a: ['href', 'title'],
    img: ['src', 'alt', 'title', 'width', 'height'],
    ol: ['start'],
    blockquote: ['cite'],
    th: ['colspan', 'rowspan'],
    td: ['colspan', 'rowspan'],
    time: ['datetime'],
};

const PLAIN = new Set(
    ('p br hr h1 h2 h3 h4 h5 h6 strong b em i u s ul li figure figcaption table thead tbody tr '
        + 'code pre div section article sub sup small mark').split(' ')
);

const REMOVE = 'script,style,iframe,object,embed,form,input,button,select,textarea,noscript,svg,math,link,meta,base,title';

const BLOCKS = 'p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote,figure,table,div,section,article,pre';

const safeUrl = (url) => /^(https?:|\/|#)/i.test(url.trim());

// Google Docs wraps everything it copies in <b style="font-weight:normal">.
const isFakeBold = (el) => el.localName === 'b' && /font-weight:\s*(normal|400)/i.test(el.getAttribute('style') || '');

export function cleanHtml(html) {
    const { body } = new DOMParser().parseFromString(html || '', 'text/html');

    body.querySelectorAll(REMOVE).forEach((el) => el.remove());

    body.querySelectorAll('*').forEach((el) => {
        const allowed = ALLOWED[el.localName] || [];

        if (isFakeBold(el) || !(el.localName in ALLOWED || PLAIN.has(el.localName))) {
            el.replaceWith(...el.childNodes);
            return;
        }

        [...el.attributes].forEach(({ name, value }) => {
            const isUrl = name === 'href' || name === 'src';
            if (!allowed.includes(name) || (isUrl && !safeUrl(value))) el.removeAttribute(name);
        });

        if (el.localName === 'img' && !el.getAttribute('src')) el.remove();
    });

    return body.innerHTML.trim();
}

const isBreak = (node) => node.nodeType === Node.ELEMENT_NODE && node.localName === 'br';
const isBlank = (nodes) => nodes.every((n) => isBreak(n) || (n.nodeType === Node.TEXT_NODE && !n.textContent.replace(/\u00a0/g, ' ').trim()));

/**
 * Gives every line its own paragraph. Pasted stories often arrive as one
 * paragraph with line breaks between the real paragraphs, or as bare text,
 * and readers then see one solid block.
 */
export function splitParagraphs(html) {
    const source = (html || '').trim();
    if (!source) return '';

    // Bare text with no tags at all: each line is a paragraph.
    if (!/<[a-z][^>]*>/i.test(source)) {
        return source.split(/\n+/).map((line) => line.trim()).filter(Boolean)
            .map((line) => `<p>${escapeHtml(line)}</p>`).join('');
    }

    const { body } = new DOMParser().parseFromString(source, 'text/html');
    const doc = body.ownerDocument;

    const paragraphsFrom = (nodes) => {
        const groups = [[]];
        nodes.forEach((node) => (isBreak(node) ? groups.push([]) : groups[groups.length - 1].push(node)));

        return groups.filter((group) => !isBlank(group)).map((group) => {
            const p = doc.createElement('p');
            p.append(...group);
            return p;
        });
    };

    // A paragraph holding line breaks becomes one paragraph per line.
    body.querySelectorAll('p').forEach((p) => {
        if (!p.querySelector(':scope > br')) return;
        const parts = paragraphsFrom([...p.childNodes]);
        if (parts.length > 1) p.replaceWith(...parts);
        else if (parts.length === 1) p.replaceChildren(...parts[0].childNodes);
    });

    // A caption left blank holds only a line break; empty it so it stays hidden.
    body.querySelectorAll('figcaption').forEach((caption) => {
        if (!caption.textContent.trim()) caption.replaceChildren();
    });

    // Loose text sitting between blocks gets wrapped the same way.
    let run = [];
    const flush = (before) => {
        if (run.length) paragraphsFrom(run).forEach((p) => body.insertBefore(p, before));
        run.filter(isBreak).forEach((br) => br.remove());
        run = [];
    };
    [...body.childNodes].forEach((node) => {
        if (node.nodeType === Node.ELEMENT_NODE && node.matches(BLOCKS)) flush(node);
        else run.push(node);
    });
    flush(null);

    return body.innerHTML;
}

/** Cleaned HTML ready to edit: every line is its own paragraph. */
export function toEditable(html) {
    const clean = splitParagraphs(cleanHtml(html));
    return clean || '<p><br></p>';
}

export const escapeHtml = (text) =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const countWords = (html) =>
    (html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').split(/\s+/).filter(Boolean).length;
