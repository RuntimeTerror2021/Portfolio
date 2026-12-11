/*

ARTICLE BEHAVIOR
================
Reading progress, table of contents, heading anchors, and copy actions
for hand-written entries in blog/.

==============================================
*/

import { animate, inView, stagger } from 'motion';
import {
    initializeNavigation,
    initializeScrollEffects,
    initializeSmoothScrolling,
    initializeBackToTop,
    initializeAccessibility,
    initializeMediaSlots
} from './site.js';

document.addEventListener('DOMContentLoaded', function() {
    document.documentElement.classList.add('js');

    initializeNavigation({ scrollSpy: false });
    initializeScrollEffects();
    initializeSmoothScrolling();
    initializeBackToTop();
    initializeAccessibility();
    initializeMediaSlots();

    initializeArticle();
});

function initializeArticle() {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const prose = document.querySelector('.prose');
    if (!prose) return;

    const progressBar = document.querySelector('.reading-progress span');
    const headings = Array.from(prose.querySelectorAll('h2'));
    const toc = document.querySelector('.toc');
    const tocList = document.getElementById('tocList');
    const copyLinkButton = document.querySelector('[data-copy-link]');

    // ---------- Heading anchors + table of contents ----------
    const tocLinks = [];

    headings.forEach((heading, index) => {
        const label = heading.textContent.trim();

        if (!heading.id) {
            heading.id = slugify(label) || `section-${index + 1}`;
        }

        const anchor = document.createElement('a');
        anchor.className = 'heading-anchor';
        anchor.href = `#${heading.id}`;
        anchor.setAttribute('aria-label', `Link directly to ${label}`);
        anchor.textContent = '#';
        heading.appendChild(anchor);

        if (tocList) {
            const item = document.createElement('li');
            const link = document.createElement('a');
            link.href = `#${heading.id}`;
            link.textContent = label;
            item.appendChild(link);
            tocList.appendChild(item);
            tocLinks.push({ link, heading });
        }
    });

    if (toc && headings.length === 0) {
        toc.hidden = true;
    }

    // ---------- Reading progress + active heading ----------
    let frame = null;

    function updateReadingState() {
        frame = null;

        if (progressBar) {
            const scrollable = document.documentElement.scrollHeight - window.innerHeight;
            const progress = scrollable > 0
                ? Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100))
                : 0;
            progressBar.style.width = `${progress}%`;
        }

        if (!tocLinks.length) return;

        let active = tocLinks[0];
        const offset = 150;

        tocLinks.forEach(item => {
            if (item.heading.getBoundingClientRect().top <= offset) {
                active = item;
            }
        });

        tocLinks.forEach(item => {
            const isActive = item === active;
            item.link.classList.toggle('is-active', isActive);
            if (isActive) {
                item.link.setAttribute('aria-current', 'location');
            } else {
                item.link.removeAttribute('aria-current');
            }
        });
    }

    function scheduleReadingState() {
        if (frame !== null) return;
        frame = window.requestAnimationFrame(updateReadingState);
    }

    window.addEventListener('scroll', scheduleReadingState, { passive: true });
    window.addEventListener('resize', scheduleReadingState);
    updateReadingState();

    // ---------- Copy code blocks ----------
    prose.querySelectorAll('pre').forEach(block => {
        const code = block.querySelector('code');
        if (!code) return;

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'code-copy';
        button.innerHTML = '<i class="fa-regular fa-copy" aria-hidden="true"></i><span>copy</span>';

        button.addEventListener('click', async () => {
            const copied = await copyText(code.innerText);

            if (!copied) return;

            button.classList.add('is-copied');
            button.querySelector('span').textContent = 'copied';

            window.setTimeout(() => {
                button.classList.remove('is-copied');
                button.querySelector('span').textContent = 'copy';
            }, 1600);
        });

        block.appendChild(button);
    });

    // ---------- Copy page link ----------
    if (copyLinkButton) {
        const label = copyLinkButton.querySelector('[data-copy-label]');
        const originalLabel = label ? label.textContent : '';

        copyLinkButton.addEventListener('click', async () => {
            const copied = await copyText(window.location.href);
            if (!copied) return;

            copyLinkButton.classList.add('is-copied');
            if (label) label.textContent = 'Link copied';

            window.setTimeout(() => {
                copyLinkButton.classList.remove('is-copied');
                if (label) label.textContent = originalLabel;
            }, 1800);
        });
    }

    // ---------- Entrance motion ----------
    if (!reduceMotion) {
        const heroItems = document.querySelectorAll('.article-hero-inner > *');
        if (heroItems.length) {
            animate(heroItems, { opacity: [0, 1], y: [18, 0] }, {
                duration: 0.7,
                delay: stagger(0.07),
                easing: [0.22, 1, 0.36, 1]
            });
        }

        document.querySelectorAll('.callout, .quick-picks, .tool, .listicle-summary').forEach(element => {
            inView(element, () => {
                animate(element, { opacity: [0, 1], y: [18, 0] }, {
                    duration: 0.5,
                    easing: [0.22, 1, 0.36, 1]
                });
            }, { margin: '0px 0px -60px 0px' });
        });
    }
}

async function copyText(text) {
    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch (error) {
        // Fall through to the textarea fallback.
    }

    try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand('copy');
        document.body.removeChild(textarea);
        return copied;
    } catch (error) {
        return false;
    }
}

function slugify(value) {
    return value
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');
}

const serviceLinks = document.querySelectorAll("footer .footer-section.services li a")
// const subjDrop = document.getElementById('subject')

serviceLinks.forEach(link => {
    link.addEventListener('click', function(e) {
        localStorage.serviceSel = this.getAttribute('data-target');
    })
})
