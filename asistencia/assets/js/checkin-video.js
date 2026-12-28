'use strict';

{
    const video = document.querySelector('#checkin-video');
    const toggle = document.querySelector('.checkin-video-toggle');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

    async function playBackground() {
        if (!video.getAttribute('src')) video.src = video.dataset.src;
        try {
            await video.play();
            toggle.hidden = false;
        } catch {
            toggle.hidden = !video.currentTime;
        }
    }

    video.addEventListener('play', () => { toggle.textContent = 'Pausar fondo'; });
    video.addEventListener('pause', () => { toggle.textContent = 'Reproducir fondo'; });
    toggle.addEventListener('click', () => {
        if (video.paused) void playBackground();
        else video.pause();
    });
    motion.addEventListener('change', event => {
        if (event.matches) video.pause();
    });
    if (!motion.matches) void playBackground();
}
