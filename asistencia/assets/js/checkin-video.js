'use strict';

{
    const video = document.querySelector('#checkin-video');
    const toggle = document.querySelector('.checkin-video-toggle');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const loginPanel = video.closest('#admin-login');

    async function playBackground() {
        if (!video.getAttribute('src')) video.src = video.dataset.src;
        try {
            await video.play();
            toggle.hidden = false;
        } catch {
            toggle.hidden = !video.currentTime;
        }
    }

    function updateToggle() {
        const label = video.paused ? 'Reproducir fondo' : 'Pausar fondo';
        toggle.setAttribute('aria-label', label);
        toggle.title = label;
        toggle.firstElementChild.textContent = video.paused ? '▶' : 'Ⅱ';
    }

    video.addEventListener('play', updateToggle);
    video.addEventListener('pause', updateToggle);
    toggle.addEventListener('click', () => {
        if (video.paused) void playBackground();
        else video.pause();
    });
    motion.addEventListener('change', event => {
        if (event.matches) video.pause();
    });
    if (loginPanel) {
        let resumeOnLogin = !motion.matches;
        function syncLoginVideo() {
            if (loginPanel.hidden) {
                resumeOnLogin = !video.paused;
                video.pause();
            } else if (resumeOnLogin && !motion.matches) {
                void playBackground();
            }
        }
        new MutationObserver(syncLoginVideo).observe(loginPanel, { attributes: true, attributeFilter: ['hidden'] });
        if (!loginPanel.hidden) syncLoginVideo();
    } else if (!motion.matches) {
        void playBackground();
    }
}
