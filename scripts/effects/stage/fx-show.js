// Gameshow staples: sweeping spotlights, opening credits, a gold title with
// a sheen and marquee bulbs, a contestant lineup, and a dreary wallpaper backdrop.

import { registerStageFx, el, animate, random, createMedia, cssUrl, playLocalSound } from "./core.js";


/*  Spotlights  */

registerStageFx("spotlights", {

    layer: "back",

    start(ctx, {
        count = 4,
        colors = ["#fff6c8", "#ffd86b", "#9fd3ff", "#ffb3f0"],
        opacity = 0.35,
        speed = 1
    } = {}) {

        for (let i = 0; i < count; i++) {

            const beam = el("div", "cfx-spotlight", ctx.el);

            const x = (i + 0.5) / count * 100;

            beam.style.left = `${x}%`;
            beam.style.opacity = opacity;
            beam.style.setProperty("--beam", colors[i % colors.length]);

            // Lean toward the middle, then swing back and forth
            const base = (x - 50) * -0.6;
            const swing = random(15, 30);

            animate(beam, [
                { rotate: `${base - swing}deg` },
                { rotate: `${base + swing}deg` }
            ], {
                duration: random(3500, 6000) / speed,
                delay: -random(0, 3000),
                direction: "alternate",
                iterations: Infinity,
                easing: "ease-in-out"
            });

        }

        animate(ctx.el, [{ opacity: 0 }, { opacity: 1 }], { duration: 1200 });

    }

});


/*  Credits  */

// entries: ["Name"] or [{ role: "Hosted by", name: "Someone" }], spread evenly over duration

registerStageFx("credits", {

    layer: "front",

    durations: { start: options => options.duration ?? 50000 },

    start(ctx, { entries = [], duration = 50000, fade = 700 } = {}) {

        const list = entries
            .map(entry => typeof entry === "string" ? { name: entry } : entry)
            .filter(entry => entry && (entry.role || entry.name));

        if (!list.length)
            return;

        const slot = duration / list.length;

        list.forEach((entry, i) =>
            ctx.later(i * slot, () => showCredit(ctx, entry, slot, fade))
        );

    }

});


function showCredit(ctx, entry, slot, fade) {

    const card = el("div", "cfx-credit", ctx.el);

    if (entry.role)
        el("div", "cfx-credit-role", card).textContent = entry.role;

    if (entry.name)
        el("div", "cfx-credit-name", card).textContent = entry.name;

    fade = Math.min(fade, (slot - 200) / 2);

    const fadeIn = fade / slot;
    const fadeOut = 1 - fade / slot;

    animate(card, [
        { opacity: 0, scale: "0.92", filter: "blur(6px)" },
        { opacity: 1, scale: "1", filter: "blur(0px)", offset: fadeIn },
        { opacity: 1, scale: "1.04", filter: "blur(0px)", offset: fadeOut },
        { opacity: 0, scale: "1.08", filter: "blur(4px)" }
    ], { duration: slot, easing: "linear" })
        .finished.then(() => card.remove(), () => {});

}


/*  Title  */

registerStageFx("title", {

    layer: "front",

    durations: { start: 1600, out: 900 },

    start(ctx, {
        text = "",
        subtitle = "",
        rays = true,
        marquee = true,
        sparkles = true,
        sheenEvery = 3500,
        sound = null,
        volume = 0.8
    } = {}) {

        let raysElement = null;

        if (rays) {

            raysElement = el("div", "cfx-title-rays", ctx.el);

            animate(raysElement, [
                { opacity: 0, scale: "0.5" },
                { opacity: 1, scale: "1" }
            ], { duration: 1400, delay: 700, easing: "ease-out", fill: "both" });

        }

        const block = el("div", "cfx-title", ctx.el);

        const frame = el("div", marquee ? "cfx-title-frame" : "cfx-title-plain", block);

        const stack = el("div", "cfx-title-stack", frame);

        el("span", "cfx-title-shadow", stack).textContent = text;

        const gold = el("span", "cfx-title-gold", stack);

        gold.textContent = text;
        gold.style.setProperty("--sheen-every", `${sheenEvery}ms`);

        if (subtitle)
            el("div", "cfx-title-sub", frame).textContent = subtitle;

        if (marquee)
            addBulbs(frame);

        animate(block, [
            { scale: "3", opacity: 0, filter: "blur(14px)" },
            { scale: "0.95", opacity: 1, filter: "blur(0px)", offset: 0.7 },
            { scale: "1", opacity: 1, filter: "blur(0px)" }
        ], { duration: 1100, easing: "cubic-bezier(.2,.7,.3,1)" });

        playLocalSound(sound, volume);

        ctx.later(800, () => {

            ctx.flash("radial-gradient(circle, rgba(255,240,180,0.9), rgba(255,200,60,0.3) 50%, transparent 80%)", 600);

            ctx.shake(10, 350);

            if (sparkles)
                addSparkles(ctx, block);

        });

        return {

            out() {

                animate(block, [
                    { opacity: 1, scale: "1", filter: "blur(0px)" },
                    { opacity: 0, scale: "1.3", filter: "blur(8px)" }
                ], { duration: 800, easing: "ease-in" });

                if (raysElement)
                    animate(raysElement, [{ opacity: 1 }, { opacity: 0 }], { duration: 800 });

            }

        };

    }

});


// Chasing light bulbs around the title's frame

function addBulbs(frame) {

    const w = frame.offsetWidth;
    const h = frame.offsetHeight;

    const perimeter = 2 * (w + h);

    const count = Math.max(16, Math.round(perimeter / 34));

    for (let i = 0; i < count; i++) {

        let d = i / count * perimeter;

        let x;
        let y;

        if (d < w) {
            x = d; y = 0;
        } else if ((d -= w) < h) {
            x = w; y = d;
        } else if ((d -= h) < w) {
            x = w - d; y = h;
        } else {
            d -= w; x = 0; y = h - d;
        }

        const bulb = el("span", "cfx-bulb", frame);

        bulb.style.left = `${x}px`;
        bulb.style.top = `${y}px`;
        bulb.style.animationDelay = `${(i % 3) * 0.25}s`;

    }

}


function addSparkles(ctx, block) {

    const rect = block.getBoundingClientRect();

    for (let i = 0; i < 18; i++) {

        const spark = el("span", "cfx-sparkle", ctx.el);

        spark.textContent = "✦";

        spark.style.left = `${rect.left + random(-0.05, 1.05) * rect.width}px`;
        spark.style.top = `${rect.top + random(-0.15, 1.15) * rect.height}px`;
        spark.style.fontSize = `${random(14, 34)}px`;
        spark.style.animationDelay = `${random(0, 2.5).toFixed(2)}s`;
        spark.style.animationDuration = `${random(1.4, 2.6).toFixed(2)}s`;

    }

}


/*  Lineup  */

// contestants: [{ image, name }], best fetched with Cutscene.stage.tokenInfo()

registerStageFx("lineup", {

    layer: "front",

    durations: {
        start: options => (options.contestants?.length ?? 0) * (options.stagger ?? 350) + 600
    },

    start(ctx, { contestants = [], stagger = 350, size = null, y = 38, sound = null, volume = 0.6 } = {}) {

        const row = el("div", "cfx-lineup", ctx.el);

        row.style.top = `${y}%`;

        const count = Math.max(contestants.length, 1);

        const px = size ?? Math.min(window.innerWidth * 0.85 / count - 16, window.innerHeight * 0.26);

        contestants.forEach((contestant, i) => {

            const cell = el("div", "cfx-lineup-cell", row);

            cell.style.width = `${px}px`;

            const media = createMedia(contestant.image, "cfx-lineup-media");

            media.style.width = media.style.height = `${px}px`;

            cell.appendChild(media);

            el("div", "cfx-lineup-name", cell).textContent = contestant.name ?? "";

            animate(cell, [
                { opacity: 0, translate: "0 50px", scale: "0.5" },
                { opacity: 1, translate: "0 0", scale: "1" }
            ], { duration: 550, delay: i * stagger, easing: "cubic-bezier(.3,1.6,.5,1)", fill: "both" });

            ctx.later(i * stagger, () => playLocalSound(sound, volume));

        });

    }

});


/*  Wallpaper  */

// A dreary striped wallpaper with stains, a vignette and a tired flickering light.
// Pass image to use your own wallpaper; the stains, vignette and flicker still go on top.

registerStageFx("wallpaper", {

    layer: "back",

    start(ctx, { image = null, flicker = true, stains = true } = {}) {

        const wall = el("div", "cfx-wallpaper", ctx.el);

        if (image) {

            wall.classList.add("cfx-wallpaper-custom");
            wall.style.backgroundImage = cssUrl(image);

        }

        if (stains)
            el("div", "cfx-wallpaper-stains", ctx.el);

        el("div", "cfx-wallpaper-vignette", ctx.el);

        if (flicker)
            el("div", "cfx-wallpaper-flicker", ctx.el);

        animate(ctx.el, [{ opacity: 0 }, { opacity: 1 }], { duration: 700 });

    }

});
