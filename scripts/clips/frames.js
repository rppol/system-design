// The page side of the build: checks the picture of a clip, and draws its contact sheet.
(() => {
  // At the end of each step the full drawing check runs. Between the ends only the places of moving parts matter.
  window.CLIP_check = (clip) => {
    const { fig, player, close } = mount(clip), svg = fig.querySelector("svg"), faults = [];
    let small = Infinity;
    clip.steps.forEach((_, i) => {
      player.seek(player.ends[i]);
      for (const el of svg.querySelectorAll("[data-pic]")) {
        const seen = shown(el);
        for (const key of ["n", "p"]) if (seen) el.dataset[key] = el.dataset.pic; else delete el.dataset[key];
      }
      const { why, t } = DIA_check(svg);
      small = Math.min(small, t);
      faults.push(...why.map((w) => ({ step: i, why: w })));
    });
    const view = svg.getBoundingClientRect(), landings = new Map();
    for (const [id, prop, keys] of clip.tracks) if (prop === "transform") for (const [t] of keys) landings.set(t, [...(landings.get(t) || []), id]);
    for (const [t, ids] of landings) {
      player.seek(Math.max(0, t - 1));
      for (const id of new Set(ids)) for (const el of svg.querySelectorAll(`[id$="-${id}"] :is(text,rect,circle,path,svg), circle[id$="-${id}"]`)) {
        const b = el.getBoundingClientRect(), out = Math.max(view.left - b.left, view.top - b.top, b.right - view.right, b.bottom - view.bottom);
        if (out > 2 && b.width && shown(el)) { faults.push({ step: Math.max(0, clip.steps.findLastIndex((s) => s.t <= t)), why: `a part leaves the stage by ${Math.round(out)} as it moves` }); break; }
      }
    }
    close();
    return { faults: [...new Map(faults.map((f) => [`${f.step} ${f.why}`, f])).values()], small };
  };

  // Two frames for each step: in the middle of its motion and at its end.
  window.CLIP_sheet = (clip, columns) => {
    const { box, close } = mount();
    box.style.cssText = `position:absolute;left:0;top:0;z-index:9999;box-sizing:border-box;width:${columns * 374 + 6}px;max-width:none;padding:10px;background:#000;display:grid;grid-template-columns:repeat(${columns},360px);gap:14px`;
    clip.steps.forEach((step, i) => [step.t + 1250, 0].forEach((t) => {
      const { fig, player } = figure(box, clip);
      fig.style.cssText = "margin:0;outline:1px solid #223";
      player.rest(t || player.ends[i]);
      fig.children[1].textContent = `${t ? "" : "END: "}${step.text}`;
      fig.children[2].remove();
    }));
    return new Promise((ok) => { window.CLIP_done = () => { close(); delete window.CLIP_done; }; requestAnimationFrame(ok); });
  };

  function mount(clip) {
    const box = document.createElement("div");
    box.className = "md-body";
    box.style.cssText = "position:absolute;left:0;top:0;width:360px;padding:0";
    document.body.append(box);
    return { box, close: () => box.remove(), ...(clip && figure(box, clip)) };
  }
  function figure(box, clip) {
    box.insertAdjacentHTML("beforeend", '<figure class="clip"><div class="clip-stage"></div><figcaption class="clip-say"></figcaption><div class="clip-bar"></div></figure>');
    const fig = box.lastElementChild;
    return { fig, player: playClip(fig, clip) };
  }
  const shown = (el) => { for (let e = el; e?.tagName !== "DIV"; e = e.parentElement) if (+getComputedStyle(e).opacity < 0.05) return false; return true; };
})();
