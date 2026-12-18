/**
 * robots.txt, the sitemaps and the RSS feeds, served on www.vtimenews.com.
 *
 * The backend builds them (backend/app/Http/Controllers/SeoController.php),
 * but search engines look for them on the site's own domain, where the app's
 * catch-all rewrite would otherwise answer with the homepage. Links are
 * rewritten to the www address so none of them redirects.
 */
const SITE_URL = (process.env.VITE_SITE_URL || 'https://www.vtimenews.com').replace(/\/$/, '');
const BACKEND = (process.env.VITE_API_URL || 'https://api.vtimenews.com/api').replace(/\/api\/?$/, '');

const FILES = {
    'robots.txt': 'text/plain; charset=utf-8',
    'sitemap.xml': 'application/xml; charset=utf-8',
    'news-sitemap.xml': 'application/xml; charset=utf-8',
    'feed.xml': 'application/rss+xml; charset=utf-8',
};

// The same site under its other addresses (bare domain, http).
const host = new URL(SITE_URL).host.replace(/^www\./, '');
const otherOrigins = new RegExp(`https?://(?:www\\.)?${host.replace(/\./g, '\\.')}(?=[/"'<\\s]|$)`, 'g');

export default async function handler(req, res) {
    const file = String(req.query.file || '');
    const category = String(req.query.category || '');

    const isCategoryFeed = file === 'feed' && /^[a-z0-9-]{1,80}$/i.test(category);
    if (!FILES[file] && !isCategoryFeed) return res.status(404).send('Not found');

    const path = isCategoryFeed ? `feed/${category}.xml` : file;
    const type = FILES[file] || FILES['feed.xml'];

    try {
        const response = await fetch(`${BACKEND}/${path}`, { signal: AbortSignal.timeout(8000) });
        if (!response.ok) {
            res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
            return res.status(response.status === 404 ? 404 : 502).send('Not available');
        }

        const body = (await response.text()).replace(otherOrigins, SITE_URL);

        res.setHeader('Content-Type', type);
        // Fresh enough for news; a crawler burst never reaches the backend.
        res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=3600');
        return res.status(200).send(body);
    } catch (error) {
        console.error(`seo-file: ${path} failed`, error);
        res.setHeader('Cache-Control', 'no-store');
        return res.status(502).send('Not available');
    }
}
