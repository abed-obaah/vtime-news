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

/** Cleaned HTML ready to edit: bare text becomes a paragraph. */
export function toEditable(html) {
    const clean = cleanHtml(html);
    if (!clean) return '<p><br></p>';

    const { body } = new DOMParser().parseFromString(clean, 'text/html');
    return body.querySelector(BLOCKS) ? clean : `<p>${clean}</p>`;
}

export const escapeHtml = (text) =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const countWords = (html) =>
    (html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').split(/\s+/).filter(Boolean).length;
