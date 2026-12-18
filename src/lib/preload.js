/**
 * Story data the server put into the article page (api/article-preview.js).
 *
 * Lets the story show at once, and still show when the API can't be reached
 * from where the page is being rendered, such as Google's renderer, which
 * obeys the API host's robots.txt.
 */
export function preloadedPost(slug) {
    if (typeof document === 'undefined') return null;

    try {
        const el = document.getElementById('preloaded-post');
        const post = el ? JSON.parse(el.textContent) : null;
        return post?.slug === slug ? post : null;
    } catch {
        return null;
    }
}
