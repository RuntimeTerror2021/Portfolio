/*

BLOG INDEX BEHAVIOR
===================
Powers the blog landing page (blog.html). The page content itself is static
HTML; this script only adds interaction on top of it.

What this file handles:
- Reads blog entry metadata from data-* attributes on each [data-entry] card.
- Filters by topic, year, and free-text search (with URL state for topic/year).
- Sorts the ledger list newest/oldest (the featured card stays pinned on top).
- Picks a random *linked* entry that matches the current filters.
- Updates counts, the "current view" path, empty states, and a11y announcements.
- Adds small UI polish: sticky toolbar state, hover spotlight, reveals,
  and the hero typewriter.

Data model (lives in blog.html, not here):
- Each entry is an <article data-entry ...> with data-topic, data-date,
  data-title, data-excerpt, data-status, and optional data-image.
- "Published" entries have a real link (<a href="...">). "Writing" entries are
  plain divs with no href, so they can be shown but not opened.

==============================================
*/

import { animate, inView } from 'motion';
import {
    initializeNavigation,
    initializeScrollEffects,
    initializeSmoothScrolling,
    initializeBackToTop,
    initializeAccessibility,
    initializeMediaSlots
} from './site.js';

document.addEventListener('DOMContentLoaded', function () {
    // Opt into JS-only styles/animations (CSS gates some effects on .js).
    document.documentElement.classList.add('js');

    // Shared site chrome (nav, scroll helpers, back-to-top, a11y). scrollSpy is
    // off because the blog page doesn't have in-page section anchors to track.
    initializeNavigation({ scrollSpy: false });
    initializeScrollEffects();
    initializeSmoothScrolling();
    initializeBackToTop();
    initializeAccessibility();

    initializeBlog();
    hydrateEntryImages();
    initializeMediaSlots();
    initializeBlogTypewriter();
});

/**
 * Copy each entry's data-image into its image slots (featured cover / thumbnail).
 * This keeps the image source in one place per entry. Entries with no data-image
 * leave the decorative placeholder visible.
 */
function hydrateEntryImages() {
    document.querySelectorAll('[data-entry]').forEach(function (entry) {
        const src = (entry.dataset.image || '').trim();
        if (!src) return;

        entry.querySelectorAll('.media-slot-img').forEach(function (img) {
            img.src = src;
            // Provide a fallback alt when the markup didn't set one.
            if (!img.getAttribute('alt')) {
                img.alt = entry.dataset.title ? `${entry.dataset.title} image` : '';
            }
        });
    });
}

function initializeBlog() {
    // Core containers. If the blog layout isn't on this page, bail out safely.
    const controls = document.getElementById('blogControls');
    const entryList = document.getElementById('entryList');
    const featured = document.querySelector('.featured-entry');
    if (!controls || !entryList || !featured) return;

    // Respect OS motion preferences and only enable pointer effects on real mice.
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hoverFine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    // The featured card is pinned; only the ledger rows inside #entryList get sorted.
    // "allEntries" is used anywhere we need to filter/count across the whole blog.
    const ledgerEntries = Array.from(entryList.querySelectorAll('[data-entry]'));
    const allEntries = [featured, ...ledgerEntries];

    // Controls / output elements.
    const topicButtons = Array.from(document.querySelectorAll('[data-filter]'));
    const archiveButtons = Array.from(document.querySelectorAll('[data-year]'));
    const searchInput = document.getElementById('blogSearch');
    const searchClear = document.getElementById('searchClear');
    const sortToggle = document.getElementById('sortToggle');
    const sortLabel = sortToggle ? sortToggle.querySelector('.sort-label') : null;
    const sortIcon = sortToggle ? sortToggle.querySelector('i') : null;
    const resultCount = document.getElementById('resultCount');
    const resultsAnnouncement = document.getElementById('resultsAnnouncement');
    const streamPath = document.getElementById('streamPath');
    const clearFilters = document.getElementById('clearFilters');
    const emptyState = document.getElementById('blogEmpty');
    const emptyMatch = document.getElementById('emptyMatch');
    const emptyClear = document.getElementById('emptyClear');
    const randomEntry = document.getElementById('randomEntry');

    // Single source of truth for the current view. Topic/year are mirrored to
    // the URL; query and sort are intentionally local-only UI state.
    const state = {
        topic: 'all',
        year: '',
        query: '',
        order: 'newest'
    };

    // Debounce handle for search input so we don't filter on every keystroke.
    let searchTimer = null;

    // ---------- Derived metadata ----------
    updateStats();

    function updateStats() {
        // Fill the small "entries / topics / last updated" stat row from the DOM.
        const topics = new Set(allEntries.map(entry => entry.dataset.topic));
        const statEntries = document.getElementById('statEntries');
        const statTopics = document.getElementById('statTopics');
        const statUpdated = document.getElementById('statUpdated');

        if (statEntries) statEntries.textContent = String(allEntries.length);
        if (statTopics) statTopics.textContent = String(topics.size);

        if (statUpdated) {
            const newest = allEntries
                .map(entry => entry.dataset.date)
                .filter(Boolean)
                .sort()
                .pop();

            if (newest) statUpdated.textContent = formatDate(newest);
        }
    }

    // ---------- URL state ----------
    function readUrlState() {
        // Restore topic/year from the query string (e.g. ?topic=security&year=2026).
        // Invalid values are ignored so a bad URL can't break the page.
        const params = new URLSearchParams(window.location.search);
        const topic = params.get('topic');
        const year = params.get('year');

        if (topic && topicButtons.some(button => button.dataset.filter === topic)) {
            state.topic = topic;
        }

        if (year && /^\d{4}$/.test(year)) {
            state.year = year;
        }
    }

    function writeUrlState() {
        // Keep the URL shareable without creating history entries for every click.
        const params = new URLSearchParams();

        if (state.topic !== 'all') params.set('topic', state.topic);
        if (state.year) params.set('year', state.year);

        const query = params.toString();
        const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}`;

        if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
            window.history.replaceState(null, '', nextUrl);
        }
    }

    // ---------- Filtering ----------
    function matchesEntry(entry, { ignoreTopic = false, ignoreYear = false } = {}) {
        // Match a single entry against the active filters. ignoreTopic/ignoreYear
        // let the count logic ask "what would happen if this filter changed?"
        const topic = entry.dataset.topic || '';
        const date = entry.dataset.date || '';
        const year = date.slice(0, 4);
        const haystack = [
            entry.dataset.title,
            entry.dataset.excerpt,
            entry.dataset.format,
            topic,
            entry.textContent
        ].join(' ').toLowerCase();

        if (!ignoreTopic && state.topic !== 'all' && topic !== state.topic) return false;
        if (!ignoreYear && state.year && year !== state.year) return false;
        if (state.query && !haystack.includes(state.query.toLowerCase())) return false;

        return true;
    }

    function applyFilters({ animateResults = true, announce = true } = {}) {
        // Central render pass: compute visibility, then sync every dependent UI
        // (counts, path, buttons, empty state, random availability, URL, a11y).
        let visibleCount = 0;

        allEntries.forEach(entry => {
            const isVisible = matchesEntry(entry);
            entry.hidden = !isVisible; // native [hidden] hides the card via CSS/UA styles
            if (isVisible) visibleCount += 1;
        });

        const hasFilters = state.topic !== 'all' || Boolean(state.year) || Boolean(state.query);

        if (resultCount) resultCount.textContent = String(visibleCount);
        if (clearFilters) clearFilters.hidden = !hasFilters;
        if (emptyState) emptyState.hidden = visibleCount !== 0;

        updatePath();
        updateCounts();
        updateRandomAvailability();

        if (emptyMatch) {
            const pieces = [];
            if (state.query) pieces.push(`“${state.query}”`);
            if (state.topic !== 'all') pieces.push(state.topic);
            if (state.year) pieces.push(state.year);
            emptyMatch.textContent = pieces.join(' · ') || 'anything at all';
        }

        // Reflect active state on the filter chips/buttons for visuals + assistive tech.
        topicButtons.forEach(button => {
            const isActive = button.dataset.filter === state.topic;
            button.classList.toggle('is-active', isActive);
            button.setAttribute('aria-pressed', String(isActive));
        });

        archiveButtons.forEach(button => {
            const isActive = button.dataset.year === state.year;
            button.classList.toggle('is-active', isActive);
            button.setAttribute('aria-pressed', String(isActive));
        });

        if (searchClear) searchClear.hidden = !state.query;

        if (announceResults(announce, visibleCount)) {
            // The announcement text lives in the DOM for screen readers.
        }

        writeUrlState();
        if (animateResults) animateVisibleEntries();
    }

    function announceResults(shouldAnnounce, visibleCount) {
        // Write a plain-language summary into the aria-live region.
        if (!shouldAnnounce || !resultsAnnouncement) return false;

        const filters = [];
        if (state.topic !== 'all') filters.push(state.topic);
        if (state.year) filters.push(state.year);
        if (state.query) filters.push(`matching “${state.query}”`);

        const suffix = filters.length ? ` for ${filters.join(', ')}` : '';
        resultsAnnouncement.textContent = `${visibleCount} ${visibleCount === 1 ? 'entry' : 'entries'}${suffix}.`;
        return true;
    }

    function updatePath() {
        // The little terminal-style "current view" line (e.g. ~/blog/security?q="x").
        if (!streamPath) return;

        const segments = ['~/blog'];
        if (state.topic !== 'all') segments.push(state.topic);
        if (state.year) segments.push(state.year);

        let path = segments.join('/');
        if (state.query) path += `?q="${state.query}"`;
        streamPath.textContent = path;
    }

    function updateCounts() {
        // Topic counts respect the current year + search, so each pill
        // previews exactly how many entries selecting it would reveal.
        topicButtons.forEach(button => {
            const filter = button.dataset.filter;
            const count = allEntries.filter(entry => {
                const matchesYearAndQuery = matchesEntry(entry, { ignoreTopic: true });
                return matchesYearAndQuery && (filter === 'all' || entry.dataset.topic === filter);
            }).length;

            const countEl = button.querySelector('.filter-count');
            if (countEl) countEl.textContent = String(count);
        });

        // Year counts respect the current topic + search for the same reason.
        archiveButtons.forEach(button => {
            const year = button.dataset.year;
            const count = allEntries.filter(entry => {
                const matchesTopicAndQuery = matchesEntry(entry, { ignoreYear: true });
                return matchesTopicAndQuery && entry.dataset.date.startsWith(year);
            }).length;

            const countEl = button.querySelector('.archive-count');
            if (countEl) countEl.textContent = String(count);
        });
    }

    // ---------- Random entry ----------
    // Only entries that actually link somewhere can be picked. "Writing" entries
    // render as plain divs with no href, so they stay out of the pool on purpose.
    function getEntryLink(entry) {
        return entry.querySelector('.featured-link[href], .entry-row[href], a[href]');
    }

    function getRandomPool() {
        // Pool = visible (matches current filters) AND has a real link to land on.
        return allEntries.filter(entry => !entry.hidden && getEntryLink(entry));
    }

    function updateRandomAvailability() {
        if (!randomEntry) return;
        randomEntry.disabled = getRandomPool().length === 0;
    }

    // ---------- Reveal (single mechanism: Motion inView, one-shot) ----------
    function revealElement(element, delay = 0) {
        if (reduceMotion || !element || element.dataset.revealed === 'true') return;
        element.dataset.revealed = 'true';
        inView(element, () => {
            animate(element, { opacity: [0, 1], y: [18, 0] }, {
                duration: 0.55,
                delay,
                easing: [0.22, 1, 0.36, 1]
            });
        }, { margin: '0px 0px -60px 0px' });
    }

    function animateVisibleEntries() {
        // Stagger only the entries that are visible now and haven't been revealed.
        if (reduceMotion) return;

        const fresh = allEntries.filter(entry => !entry.hidden && entry.dataset.revealed !== 'true');
        fresh.forEach((entry, index) => {
            entry.dataset.revealed = 'true';
            animate(entry, { opacity: [0, 1], y: [10, 0] }, {
                duration: 0.32,
                delay: Math.min(index * 0.035, 0.22),
                easing: [0.22, 1, 0.36, 1]
            });
        });
    }

    // ---------- Sorting ----------
    function sortEntries({ animateResults = true } = {}) {
        // Reorder only the ledger rows; the featured entry is a separate block.
        const sorted = [...ledgerEntries].sort((a, b) => {
            const dateA = a.dataset.date || '';
            const dateB = b.dataset.date || '';
            return state.order === 'newest'
                ? dateB.localeCompare(dateA)
                : dateA.localeCompare(dateB);
        });

        const fragment = document.createDocumentFragment();
        sorted.forEach(entry => fragment.appendChild(entry));
        entryList.appendChild(fragment);

        // Keep the button label/icon/aria in sync with the current sort order.
        if (sortLabel) sortLabel.textContent = state.order === 'newest' ? 'Newest' : 'Oldest';
        if (sortIcon) {
            sortIcon.className = state.order === 'newest'
                ? 'fas fa-arrow-down-short-wide'
                : 'fas fa-arrow-up-short-wide';
        }
        if (sortToggle) {
            sortToggle.setAttribute(
                'aria-label',
                state.order === 'newest'
                    ? 'Sort entries oldest first'
                    : 'Sort entries newest first'
            );
            sortToggle.dataset.order = state.order;
        }

        if (animateResults) animateVisibleEntries();
    }

    // ---------- Event wiring ----------
    topicButtons.forEach(button => {
        button.addEventListener('click', () => {
            state.topic = button.dataset.filter || 'all';
            applyFilters();
        });
    });

    archiveButtons.forEach(button => {
        button.addEventListener('click', () => {
            const year = button.dataset.year || '';
            // Clicking the active year again clears it (toggle behavior).
            state.year = state.year === year ? '' : year;
            applyFilters();
        });
    });

    if (searchInput) {
        // Debounce search so filtering runs after the user pauses typing.
        searchInput.addEventListener('input', () => {
            const nextQuery = searchInput.value.trim();

            if (searchClear) searchClear.hidden = !nextQuery;

            window.clearTimeout(searchTimer);
            searchTimer = window.setTimeout(() => {
                state.query = nextQuery;
                applyFilters();
            }, 140);
        });

        searchInput.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                clearSearch();
            }
        });
    }

    if (searchClear) {
        searchClear.addEventListener('click', clearSearch);
    }

    function clearSearch() {
        if (searchInput) searchInput.value = '';
        state.query = '';
        applyFilters();
        if (searchInput) searchInput.focus();
    }

    if (sortToggle) {
        sortToggle.addEventListener('click', () => {
            state.order = state.order === 'newest' ? 'oldest' : 'newest';
            sortEntries();
            if (resultsAnnouncement) {
                resultsAnnouncement.textContent =
                    `Sorted ${state.order === 'newest' ? 'newest' : 'oldest'} first.`;
            }
        });
    }

    function clearAllFilters() {
        state.topic = 'all';
        state.year = '';
        state.query = '';
        if (searchInput) searchInput.value = '';
        applyFilters();
    }

    if (clearFilters) clearFilters.addEventListener('click', clearAllFilters);
    if (emptyClear) emptyClear.addEventListener('click', clearAllFilters);

    if (randomEntry) {
        let lastRandomEntry = null;

        randomEntry.addEventListener('click', () => {
            const available = getRandomPool();

            if (!available.length) {
                if (resultsAnnouncement) {
                    resultsAnnouncement.textContent = 'No entries with a published link match the current filters.';
                }
                return;
            }

            let pick = available[Math.floor(Math.random() * available.length)];

            // Avoid landing on the same entry twice in a row when there is
            // more than one option to choose from.
            if (available.length > 1 && pick === lastRandomEntry) {
                const others = available.filter(entry => entry !== lastRandomEntry);
                pick = others[Math.floor(Math.random() * others.length)];
            }

            lastRandomEntry = pick;

            const target = getEntryLink(pick);
            if (!target) return;

            // Scroll to the picked entry and flash it. We don't auto-navigate;
            // opening the article is still an explicit user action.
            target.scrollIntoView({
                behavior: reduceMotion ? 'auto' : 'smooth',
                block: 'center'
            });

            pick.classList.add('is-flashing');
            window.setTimeout(() => pick.classList.remove('is-flashing'), 1800);

            if (typeof target.focus === 'function') target.focus({ preventScroll: true });

            if (resultsAnnouncement) {
                resultsAnnouncement.textContent = `Random entry: ${pick.dataset.title}.`;
            }
        });
    }

    // ---------- Keyboard shortcuts ----------
    document.addEventListener('keydown', event => {
        // Don't hijack typing inside inputs/textareas/contenteditable fields.
        const target = event.target;
        const isTyping = target instanceof HTMLElement && (
            target.matches('input, textarea, select') || target.isContentEditable
        );

        if (isTyping) return;

        // "/" or Cmd/Ctrl+K focuses the search box (common list-page shortcut).
        if (event.key === '/' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')) {
            if (!searchInput) return;
            event.preventDefault();
            searchInput.focus();
            searchInput.select();
        }
    });

    // ---------- Sticky toolbar state ----------
    // A 1px sentinel just above the toolbar lets us know when it has stuck to
    // the top, so CSS can add a shadow/border treatment via `.is-stuck`.
    const sentinel = document.createElement('div');
    sentinel.setAttribute('aria-hidden', 'true');
    controls.before(sentinel);

    if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                controls.classList.toggle('is-stuck', !entry.isIntersecting);
            });
        }, { rootMargin: '-96px 0px 0px 0px', threshold: 0 });

        observer.observe(sentinel);
    }

    // ---------- Pointer spotlight for published rows ----------
    // Feeds --mx/--my CSS vars used by the row hover glow (desktop pointers only).
    if (hoverFine) {
        entryList.addEventListener('pointermove', event => {
            const row = event.target.closest('.entry-row[href]');
            if (!row) return;
            const rect = row.getBoundingClientRect();
            row.style.setProperty('--mx', `${event.clientX - rect.left}px`);
            row.style.setProperty('--my', `${event.clientY - rect.top}px`);
        });

        entryList.addEventListener('pointerleave', event => {
            const row = event.target.closest('.entry-row[href]');
            if (!row) return;
            row.style.removeProperty('--mx');
            row.style.removeProperty('--my');
        });
    }

    // ---------- Entrance + scroll reveals ----------
    if (!reduceMotion) {
        // Hero/terminal get a one-time intro animation on load.
        const heroItems = Array.from(document.querySelectorAll('.blog-intro > *'));
        heroItems.forEach((item, index) => {
            item.dataset.revealed = 'true';
            animate(item, { opacity: [0, 1], y: [18, 0] }, {
                duration: 0.7,
                delay: index * 0.08,
                easing: [0.22, 1, 0.36, 1]
            });
        });

        const terminal = document.querySelector('.recent-terminal');
        if (terminal) {
            terminal.dataset.revealed = 'true';
            animate(terminal, { opacity: [0, 1], y: [24, 0] }, {
                duration: 0.8,
                delay: 0.18,
                easing: [0.22, 1, 0.36, 1]
            });
        }

        // Reveal remaining sections (toolbar, sidebar cards, etc.) once on scroll.
        document.querySelectorAll('.reveal:not([data-entry])').forEach((element) => revealElement(element));
    }

    // ---------- Initialize ----------
    // Read URL first, then render once without entry animation/announcement noise.
    readUrlState();
    if (searchInput && state.query) searchInput.value = state.query;
    sortEntries({ animateResults: false });
    applyFilters({ animateResults: false, announce: false });

    // Keep the UI in sync with browser back/forward navigation.
    window.addEventListener('popstate', () => {
        state.topic = 'all';
        state.year = '';
        state.query = '';
        readUrlState();
        applyFilters({ animateResults: false, announce: false });
    });
}

/** Format an ISO-ish date (YYYY-MM-DD) as YYYY.MM.DD for display. */
function formatDate(value) {
    const [year, month, day] = value.split('-');
    if (!year || !month || !day) return value;
    return `${year}.${month}.${day}`;
}

/** Type the blog hero title in character-by-character (skipped for reduced motion). */
function initializeBlogTypewriter() {
    const target = document.getElementById('blogTypeText');
    if (!target) return;

    const text = target.textContent.trim() || 'Blog';
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        target.textContent = text;
        return;
    }

    target.textContent = '';
    let index = 0;

    function typeNext() {
        if (index >= text.length) return;
        target.textContent += text.charAt(index);
        index += 1;
        // Slight randomness keeps the typing from feeling mechanical.
        const delay = 90 + Math.random() * 70;
        window.setTimeout(typeNext, delay);
    }

    window.setTimeout(typeNext, 260);
}

const serviceLinks = document.querySelectorAll("footer .footer-section.services li a")
// const subjDrop = document.getElementById('subject')

serviceLinks.forEach(link => {
    link.addEventListener('click', function(e) {
        localStorage.serviceSel = this.getAttribute('data-target');
    })
})
