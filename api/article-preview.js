/**
 * Link-preview page for /article/:slug.
 *
 * WhatsApp, Facebook, X, LinkedIn etc. do not run JavaScript, so the tags
 * src/lib/seo.js adds in the browser are invisible to them. vercel.json sends
 * only those bots here (matched on User-Agent); readers and search engines
 * still get the normal app.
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

const summarise = (text, max = 200) => {
    const clean = String(text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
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

async function fetchPost(slug) {
    try {
        const response = await fetch(`${API_URL}/posts/${encodeURIComponent(slug)}`, {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(6000),
        });
        return response.ok ? (await response.json()).data : null;
    } catch (error) {
        console.error('article-preview: API request failed', error);
        return null;
    }
}

export default async function handler(req, res) {
    const slug = String(req.query.slug || '');
    const post = slug ? await fetchPost(slug) : null;

    const title = post?.title || `${SITE_NAME} — Breaking News & Analysis`;
    const description = summarise(post?.excerpt || post?.content) || DEFAULT_DESCRIPTION;
    const url = `${SITE_URL}/article/${encodeURIComponent(post?.slug || slug)}`;
    const image = shareImage(post?.image);

    const tags = [
        ['property', 'og:site_name', SITE_NAME],
        ['property', 'og:type', post ? 'article' : 'website'],
        ['property', 'og:title', title],
        ['property', 'og:description', description],
        ['property', 'og:url', url],
        ['property', 'og:image', image],
        ['property', 'og:locale', 'en_US'],
        ['property', 'article:published_time', post?.publishedAt],
        ['property', 'article:section', post?.categoryName],
        ['name', 'description', description],
        ['name', 'twitter:card', 'summary_large_image'],
        ['name', 'twitter:title', title],
        ['name', 'twitter:description', description],
        ['name', 'twitter:image', image],
    ]
        .filter(([, , content]) => content)
        .map(([attr, key, content]) => `    <meta ${attr}="${key}" content="${escapeHtml(content)}">`)
        .join('\n');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    // Never cached: this shares its public URL with the page readers get.
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>${escapeHtml(title)}</title>
    <link rel="canonical" href="${escapeHtml(url)}">
${tags}
  </head>
  <body>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(description)}</p>
    <p><a href="${escapeHtml(url)}">Read on ${SITE_NAME}</a></p>
  </body>
</html>
`);
}
