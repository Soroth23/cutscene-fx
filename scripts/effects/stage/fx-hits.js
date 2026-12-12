// Big hits: a slash across the screen (optionally splitting a black cover open
// to reveal what's behind it), and a giant ball that squashes the token flat.

import { registerStageFx, el, animate, random, playLocalSound } from "./core.js";


/*  Slash  */

registerStageFx("slash", {

    layer: "over",

    durations: { start: options => (options.delay ?? 250) + (options.reveal ? 1400 : 700) },

    start(ctx, {
        angle = -22,
        color = "#ff3030",
        reveal = false,
        coverColor = "#000",
        delay = 250,
        sound = null,
        volume = 0.9
    } = {}) {

        const w = window.innerWidth;
        const h = window.innerHeight;

        const cx = w / 2;
        const cy = h / 2;

        const reach = Math.hypot(w, h);

        const rad = angle * Math.PI / 180;

        const along = { x: Math.cos(rad), y: Math.sin(rad) };
        const across = { x: -Math.sin(rad), y: Math.cos(rad) };

        // Two halves of a cover, split along the slash
        const halves = [];

        if (reveal) {

            for (const side of [1, -1]) {

                const half = el("div", "cfx-slash-half", ctx.el);

                half.style.background = coverColor;

                const p1 = [cx - along.x * reach, cy - along.y * reach];
                const p2 = [cx + along.x * reach, cy + along.y * reach];
                const p3 = [p2[0] + across.x * reach * side, p2[1] + across.y * reach * side];
                const p4 = [p1[0] + across.x * reach * side, p1[1] + across.y * reach * side];

                half.style.clipPath = `polygon(${[p1, p2, p3, p4].map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(", ")})`;

                halves.push({ half, side });

            }

        }

        const line = el("div", "cfx-slash-line", ctx.el);

        line.style.width = `${reach * 1.1}px`;
        line.style.left = `${cx - reach * 0.55}px`;
        line.style.top = `${cy}px`;
        line.style.rotate = `${angle}deg`;
        line.style.setProperty("--slash", color);

        ctx.later(delay, () => {

            playLocalSound(sound, volume);

            animate(line, [
                { clipPath: "inset(0 100% 0 0)", opacity: 1, scale: "1 1" },
                { clipPath: "inset(0 0 0 0)", opacity: 1, scale: "1 1", offset: 0.22 },
                { clipPath: "inset(0 0 0 0)", opacity: 1, scale: "1 3", offset: 0.4 },
                { clipPath: "inset(0 0 0 0)", opacity: 0, scale: "1 0.4" }
            ], { duration: 750, easing: "ease-out" });

            ctx.later(160, () => {

                ctx.flash("rgba(255, 30, 30, 0.5)", 400);

                ctx.shake(18, 400);

                for (const { half, side } of halves) {

                    const distance = h * 0.9;

                    animate(half, [
                        { translate: "0 0", rotate: "0deg" },
                        { translate: `${across.x * side * distance}px ${across.y * side * distance}px`, rotate: `${side * 5}deg` }
                    ], { duration: 1000, delay: 150, easing: "cubic-bezier(.6,0,.4,1)", fill: "both" });

                }

            });

        });

    }

});


/*  Squash  */

registerStageFx("squash", {

    layer: "front",

    durations: { start: 2600 },

    start(ctx, {
        color = "#e0262b",
        size = null,
        flatten = 0.14,
        impactText = "SPLAT!",
        sound = null,
        bounceSound = null,
        volume = 0.9
    } = {}) {

        const token = ctx.token();

        const rect = ctx.tokenRect();

        const D = size ?? rect.width * 0.85;

        const ball = el("div", "cfx-ball", ctx.el);

        ball.style.width = ball.style.height = `${D}px`;
        ball.style.left = `${rect.left + rect.width / 2 - D / 2}px`;
        ball.style.top = `${rect.top - D}px`;
        ball.style.setProperty("--ball", color);

        // Spins on its own element so squashing the ball doesn't skew with the spin
        const spinner = el("div", "cfx-ball-inner", ball);

        // How far the top of the token sinks
        const press = rect.height * (1 - flatten);

        const total = 1800;
        const hitAt = 450;
        const pressAt = 560;

        animate(ball, [
            { translate: `0 ${-(rect.top + D * 0.2)}px`, scale: "1 1", easing: "cubic-bezier(.55,0,1,.45)" },
            { translate: "0 0", scale: "1 1", offset: hitAt / total, easing: "ease-out" },
            { translate: `0 ${press}px`, scale: "1.2 0.8", offset: pressAt / total, easing: "ease-out" },
            { translate: `${rect.width * 0.35}px ${press - rect.height * 0.7}px`, scale: "0.95 1.05", offset: 0.55, easing: "ease-in" },
            { translate: `${window.innerWidth * 0.7}px ${press + rect.height * 0.1}px`, scale: "1 1" }
        ], { duration: total });

        animate(spinner, [{ rotate: "0deg" }, { rotate: "900deg" }], { duration: total, easing: "ease-in" });

        ctx.later(hitAt, () => {

            playLocalSound(sound, volume);

            ctx.shake(26, 550);

            token?.body.animate([
                { scale: "1 1" },
                { scale: `1.5 ${flatten * 1.5}`, offset: 0.35 },
                { scale: `1.85 ${flatten * 0.8}`, offset: 0.6 },
                { scale: `1.7 ${flatten}` }
            ], { duration: 500, easing: "ease-out", fill: "forwards" });

            dustPuffs(ctx, rect);

            if (impactText) {

                const text = el("div", "cfx-bonk", ctx.el);

                text.textContent = impactText;
                text.style.left = `${rect.left + rect.width / 2}px`;
                text.style.top = `${rect.top + rect.height * 0.35}px`;

                text.animate([
                    { scale: "0", opacity: 1 },
                    { scale: "1.3", opacity: 1, offset: 0.15 },
                    { scale: "1", opacity: 1, offset: 0.25 },
                    { scale: "1", opacity: 1, offset: 0.8 },
                    { scale: "1.1", opacity: 0 }
                ], { duration: 1800, easing: "ease-out", fill: "forwards" });

            }

        });

        ctx.later(pressAt + 280, () => playLocalSound(bounceSound, volume * 0.7));

    }

});


function dustPuffs(ctx, rect) {

    for (let i = 0; i < 12; i++) {

        const puff = el("div", "cfx-puff", ctx.el);

        const side = i % 2 ? 1 : -1;

        const size = random(30, 70);

        puff.style.width = puff.style.height = `${size}px`;
        puff.style.left = `${rect.left + rect.width / 2 + side * rect.width * random(0.3, 0.8) - size / 2}px`;
        puff.style.top = `${rect.bottom - size * 0.7}px`;

        puff.animate([
            { translate: "0 0", scale: "0.4", opacity: 0.9 },
            { translate: `${side * random(60, 200)}px ${-random(10, 70)}px`, scale: "1.6", opacity: 0 }
        ], { duration: random(700, 1200), easing: "ease-out", fill: "forwards" });

    }

}
