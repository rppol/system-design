// The player of a clip: a drawing that the browser animates. No script runs per frame.
// app.js loads this file with the first clip of a page. `esc` and `noMotion` come from there.
(() => {
  const ICON = {
    play: ["M7 4.5v15l12-7.5z", 'fill="currentColor"'],
    pause: ["M7 5h3.5v14H7zM13.5 5H17v14h-3.5z", 'fill="currentColor"'],
    prev: ["M15.5 5.5L9 12l6.5 6.5"],
    next: ["M8.5 5.5L15 12l-6.5 6.5"],
  };
  const LINE = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  const art = ([d, ink = LINE]) => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="${d}" ${ink}/></svg>`;
  const button = (name, label) => `<button type="button" data-do="${name}" aria-label="${label}">${art(ICON[name])}</button>`;
  const EARLY = 50;     // a step ends before the next one starts to fade its lines
  let count = 0;
  let pausePlaying = null;   // one clip plays at a time

  document.addEventListener("visibilitychange", () => { if (document.hidden) pausePlaying?.(); });

  window.playClip = (fig, clip) => {
    const { dur, steps, title } = clip, own = `k${++count}-`, last = steps.length - 1;
    const [stage, say, bar] = fig.children;
    stage.innerHTML = clip.svg.replace(/ id="/g, ` id="${own}`).replace(/url\(#/g, `url(#${own}`).replace(/href="#/g, `href="#${own}`).replace("<svg ", `<svg role="img" aria-label="${esc(title)}" `);
    bar.innerHTML = `${button("play", "Play")}${button("prev", "Step back")}<input type="range" min="0" max="${dur}" step="100" aria-label="Position in the clip">${button("next", "Next step")}`;
    say.textContent = title;
    const [toggleButton, , slider] = bar.children;
    const ends = steps.map((_, i) => (i < last ? steps[i + 1].t - EARLY : dur));

    let time = dur, started = false;   // before the first play the clip shows its last frame and its title
    let anims = [], clock = null, timer = 0;

    const now = () => (clock ? +clock.currentTime : time);
    const stepAt = (t) => steps.findLastIndex((s) => s.t <= t + 1);
    const paint = () => {
      const i = stepAt(now()), words = started ? steps[i].text : title;
      if (say.textContent !== words) say.textContent = words;
      slider.value = now();
      slider.setAttribute("aria-valuetext", `Step ${i + 1} of ${steps.length}`);
    };
    const mode = (name, label) => { toggleButton.innerHTML = art(ICON[name]); toggleButton.setAttribute("aria-label", label); };

    // Every track runs over the whole clip, so one time sets them all.
    const wake = (t) => {
      if (!anims.length) anims = clip.tracks.map(([id, prop, keys, curve]) => stage.querySelector(`#${own}${id}`).animate(
        keys.map(([at, v, easing = curve]) => ({ offset: Math.min(1, at / dur), [prop]: v, easing })), { duration: dur, fill: "both" }));
      anims.forEach((a) => { a.pause(); a.currentTime = t; });
    };
    const stop = () => {
      if (!clock) return;
      time = now();
      clock.cancel();
      clearInterval(timer);
      clock = pausePlaying = null;
      mode("play", "Play");
    };
    const seek = (t) => { stop(); started = true; time = t; wake(t); say.ariaLive = "polite"; paint(); };
    // A still frame keeps its values as styles and drops the animations: the browser then draws sharp text.
    const rest = (t) => {
      seek(t);
      if (!stage.checkVisibility()) return;   // the browser refuses commitStyles on a hidden element
      anims.forEach((a) => a.commitStyles());
      anims.forEach((a) => a.cancel());
      anims = [];
    };
    const pause = () => { stop(); rest(time); };
    const play = (from, to) => {
      if (pausePlaying !== pause) pausePlaying?.();
      seek(from);
      clock = say.animate([], { duration: to });
      clock.currentTime = from;
      clock.onfinish = () => rest(to);
      const speed = +localStorage.getItem("sd_clip_speed") || 1;
      [clock, ...anims].forEach((a) => { a.playbackRate = speed; });
      anims.forEach((a) => a.play());
      timer = setInterval(paint, 100);
      pausePlaying = pause;
      say.ariaLive = to === dur && steps[last].t > from ? "off" : "polite";
      mode("pause", "Pause");
    };

    // Next plays the rest of a paused step or the next step. A key press and reduced motion show the end of the step at once.
    const next = (still = noMotion()) => {
      const at = now(), i = stepAt(at), [k, from] = at >= dur ? [0, 0] : !clock && at < ends[i] ? [i, at] : [i + 1, steps[i + 1]?.t];
      if (k > last) rest(dur);
      else if (still) rest(ends[k]);
      else play(from, ends[k]);
    };
    const prev = () => rest(ends[Math.max(0, stepAt(now()) - 1)]);
    const toggle = () => (clock ? pause() : play(time >= dur ? 0 : time, dur));
    const DO = { play: toggle, prev, next: () => next() };

    bar.addEventListener("click", (e) => DO[e.target.closest("button")?.dataset.do]?.());
    stage.addEventListener("click", () => (noMotion() ? next() : toggle()));
    slider.addEventListener("input", () => seek(+slider.value));
    slider.addEventListener("change", () => rest(+slider.value));
    fig.addEventListener("keydown", (e) => {
      const act = { ArrowRight: () => next(true), ArrowLeft: prev, Home: () => rest(ends[0]), End: () => rest(dur) }[e.key];
      if (!act || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      e.stopPropagation();
      act();
    });
    new IntersectionObserver(([e]) => { if (!e.isIntersecting && clock) pause(); }).observe(fig);
    paint();
    return { seek, rest, ends, playing: () => !!clock, now };
  };
})();
