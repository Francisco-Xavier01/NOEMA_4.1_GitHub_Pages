(() => {
  const button = document.querySelector('.motion');
  const artwork = document.querySelector('.abstract-art');
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  function setMotion(active) {
    artwork.classList.toggle('playing', active);
    button.textContent = active ? 'Ⅱ' : '▶︎';
    button.setAttribute('aria-label', active ? 'Pausar animación' : 'Reproducir animación');
  }
  button.hidden = false;
  button.onclick = () => setMotion(!artwork.classList.contains('playing'));
  preference.addEventListener('change', () => setMotion(!preference.matches));
  setMotion(!preference.matches);
})();
