/**
 * Serves /article/:slug to everyone: the normal app page, with the story's
 * title, description, link-preview tags, structured data and full text already
 * in the HTML.
 *
 * Without this, search engines and link previews get an empty page until the
 * app's JavaScript runs. WhatsApp, Facebook, X and LinkedIn never run it, Bing
 * often doesn't, and Google queues it, which delays indexing. Readers get the
 * same app as before; React replaces the pre-filled content as soon as it
 * starts. If anything fails, the plain app page is served instead.
 */
const SITE_NAME = 'Vtime News';
const SITE_URL = (process.env.VITE_SITE_URL || 'https://www.vtimenews.com').replace(/\/$/, '');
const API_URL = (process.env.VITE_API_URL || 'https://api.vtimenews.com/api').replace(/\/$/, '');

const DEFAULT_IMAGE = `${SITE_URL}/og-image.png`;
const DEFAULT_DESCRIPTION =
    'Breaking news, in-depth analysis and trending stories from around the world, checked by the Vtime News desk.';

const escapeHtml = (value) =>
    String(value).replace(
        /[&<>"']/g,
        (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );

const summarise = (text, max = 160) => {
    const clean = String(text || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    return clean.length <= max ? clean : `${clean.slice(0, max).replace(/\s+\S*$/, '')}…`;
};

/** WhatsApp drops oversized images, so ask Cloudinary for a share-sized JPEG. */
const shareImage = (image) => {
    if (!image) return DEFAULT_IMAGE;
    const url = new URL(image, API_URL).href;
    return url.replace(
        /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(v\d+\/)/,
        '$1c_fill,w_1200,h_630,q_auto,f_jpg/$2'
    );
};

// JSON inside <script> must not be able to close the tag.
const safeJson = (data) => JSON.stringify(data).replace(/</g, '\\u003c');

async function fetchJson(url) {
    const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
    return response.json();
}

let shell = null;

/** The built index.html, read from this same deployment. */
async function appShell(req) {
    if (shell) return shell;
    const proto = req.headers['x-forwarded-proto'] || 'https';
    const response = await fetch(`${proto}://${req.headers.host}/index.html`, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`index.html: HTTP ${response.status}`);
    shell = await response.text();
    return shell;
}

function render(html, post, slug) {
    const url = `${SITE_URL}/article/${encodeURIComponent(post.slug || slug)}`;
    const title = `${post.title} | ${SITE_NAME}`;
    const description = summarise(post.excerpt || post.content) || DEFAULT_DESCRIPTION;
    const image = shareImage(post.image);
    const published = post.publishedAt || post.createdAt;
    const modified = post.updatedAt || published;
    const tags = Array.isArray(post.tags) ? post.tags : [];

    const meta = [
        ['name', 'description', description],
        ['name', 'robots', 'index, follow, max-image-preview:large, max-snippet:-1'],
        ['name', 'author', post.author],
        ['property', 'og:site_name', SITE_NAME],
        ['property', 'og:type', 'article'],
        ['property', 'og:title', title],
        ['property', 'og:description', description],
        ['property', 'og:url', url],
        ['property', 'og:image', image],
        ['property', 'og:image:width', image === DEFAULT_IMAGE ? null : '1200'],
        ['property', 'og:image:height', image === DEFAULT_IMAGE ? null : '630'],
        ['property', 'og:locale', 'en_US'],
        ['property', 'article:published_time', published],
        ['property', 'article:modified_time', modified],
        ['property', 'article:section', post.categoryName],
        ...tags.slice(0, 8).map((tag) => ['property', 'article:tag', tag]),
        ['name', 'twitter:card', 'summary_large_image'],
        ['name', 'twitter:title', title],
        ['name', 'twitter:description', description],
        ['name', 'twitter:image', image],
    ]
        .filter(([, , content]) => content)
        .map(([attr, key, content]) => `<meta ${attr}="${key}" content="${escapeHtml(content)}" data-pulsenews-seo>`);

    const structured = [
        {
            '@context': 'https://schema.org',
            '@type': 'NewsArticle',
            headline: post.title.slice(0, 110),
            description,
            image: [image],
            datePublished: published,
            dateModified: modified,
            author: { '@type': 'Person', name: post.author || SITE_NAME },
            publisher: {
                '@type': 'Organization',
                name: SITE_NAME,
                logo: { '@type': 'ImageObject', url: `${SITE_URL}/favicon.png` },
            },
            mainEntityOfPage: { '@type': 'WebPage', '@id': url },
            articleSection: post.categoryName || undefined,
            keywords: tags.join(', ') || undefined,
        },
        {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
                post.category && {
                    '@type': 'ListItem', position: 2, name: post.categoryName, item: `${SITE_URL}/category/${post.category}`,
                },
                { '@type': 'ListItem', position: post.category ? 3 : 2, name: post.title, item: url },
            ].filter(Boolean),
        },
    ];

    const head = [
        // Readers with JavaScript get the app's own article; the copy below is for crawlers and no-JS readers.
        "<script>document.documentElement.classList.add('js-on')</script><style>.js-on #prerendered{display:none}</style>",
        `<link rel="canonical" href="${escapeHtml(url)}" data-pulsenews-seo>`,
        `<link rel="alternate" type="application/rss+xml" title="${SITE_NAME} — Latest News" href="${SITE_URL}/feed.xml" data-pulsenews-seo>`,
        ...meta,
        ...structured.map((node) => `<script type="application/ld+json" data-pulsenews-seo>${safeJson(node)}</script>`),
        // The app reads this instead of the API when the API can't be reached (src/lib/preload.js).
        `<script type="application/json" id="preloaded-post">${safeJson({ ...post, viewer: undefined })}</script>`,
    ].join('\n    ');

    // The story itself, readable before (or without) JavaScript.
    const body = `<article id="prerendered" class="max-w-3xl mx-auto px-4 py-8">
      <p><a href="${SITE_URL}/">${SITE_NAME}</a>${post.category ? ` › <a href="${SITE_URL}/category/${escapeHtml(post.category)}">${escapeHtml(post.categoryName)}</a>` : ''}</p>
      <h1 class="text-4xl font-bold font-display my-4">${escapeHtml(post.title)}</h1>
      ${post.excerpt ? `<p class="text-lg text-text-secondary mb-4">${escapeHtml(post.excerpt)}</p>` : ''}
      <p class="text-sm text-text-muted mb-6">${post.author ? `By ${escapeHtml(post.author)} · ` : ''}<time datetime="${escapeHtml(published || '')}">${escapeHtml(published ? new Date(published).toUTCString().slice(0, 16) : '')}</time></p>
      ${post.image ? `<img src="${escapeHtml(new URL(post.image, API_URL).href)}" alt="${escapeHtml(post.title)}" class="w-full rounded-2xl mb-8">` : ''}
      <div class="prose max-w-none">${post.content || ''}</div>
    </article>`;

    return html
        .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`)
        // The shell's site-wide defaults would contradict the story's own tags.
        .replace(/\s*<meta[^>]+data-pulsenews-seo[^>]*>/gi, '')
        .replace(/\s*<meta\s+name="(description|keywords)"[^>]*>/gi, '')
        .replace('</head>', `    ${head}\n  </head>`)
        .replace('<div id="root"></div>', `<div id="root">${body}</div>`);
}

export default async function handler(req, res) {
    const slug = String(req.query.slug || '');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');

    let html;
    try {
        html = await appShell(req);
    } catch (error) {
        console.error('article page: could not read index.html', error);
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).send(`<!doctype html><meta http-equiv="refresh" content="0;url=${SITE_URL}/">`);
    }

    try {
        const { data: post } = await fetchJson(`${API_URL}/posts/${encodeURIComponent(slug)}`);
        if (!post?.title) throw new Error('No post in response');

        // Short shared cache: edits show within a couple of minutes, and a
        // burst of readers on one story doesn't hit the API for each of them.
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=120, stale-while-revalidate=600');
        return res.status(200).send(render(html, post, slug));
    } catch (error) {
        // A story that doesn't exist is a real 404 to search engines; the app shows its own page.
        if (error.status === 404) {
            res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
            return res.status(404).send(html.replace(/<head>/i, '<head>\n    <meta name="robots" content="noindex">'));
        }
        console.error('article page: API request failed', error);
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).send(html);
    }
}
