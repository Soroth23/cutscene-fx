// Psychedelic stuff: a colour-cycling hypno spiral backdrop, and glowing runes
// that orbit the token while it gets brainwashed. frenzy() turns it all up.

import { registerStageFx, animate, random } from "./core.js";


/*  Hypno spiral  */

registerStageFx("hypnoSpiral", {

    layer: "back",

    start(ctx, { arms = 8, speed = 1, twist = 0.012, saturation = 85, y = 40 } = {}) {

        const { g, size } = ctx.canvas({ dprCap: 1 });

        let spin = speed;

        ctx.loop(now => {

            const { w, h } = size();

            const cx = w / 2;
            const cy = h * y / 100;

            const reach = Math.hypot(w, h);

            const rotation = now * 0.0012 * spin;

            const hue = (now * 0.05) % 360;

            g.fillStyle = `hsl(${(hue + 180) % 360}, ${saturation}%, 18%)`;
            g.fillRect(0, 0, w, h);

            g.fillStyle = `hsl(${hue}, ${saturation}%, 55%)`;

            const width = Math.PI / arms;

            for (let arm = 0; arm < arms; arm++) {

                const offset = rotation + arm * Math.PI * 2 / arms;

                g.beginPath();
                g.moveTo(cx, cy);

                for (let r = 0; r <= reach; r += 24) {

                    const angle = offset + r * twist;

                    g.lineTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);

                }

                for (let r = reach; r >= 0; r -= 24) {

                    const angle = offset + width + r * twist;

                    g.lineTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);

                }

                g.closePath();
                g.fill();

            }

            // Darken the rim so the eye goes to the middle
            const vignette = g.createRadialGradient(cx, cy, Math.min(w, h) * 0.2, cx, cy, reach * 0.6);

            vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
            vignette.addColorStop(1, "rgba(0, 0, 0, 0.75)");

            g.fillStyle = vignette;
            g.fillRect(0, 0, w, h);

        });

        animate(ctx.el, [{ opacity: 0 }, { opacity: 1 }], { duration: 800 });

        return {

            faster(multiplier = 2.5) {

                spin = speed * multiplier;

            }

        };

    }

});


/*  Runes  */

// Each rune is a few strokes in a unit box, loosely after the Elder Futhark
const GLYPHS = [
    [[0.3, 0, 0.3, 1], [0.3, 0.05, 0.8, 0.25], [0.3, 0.35, 0.8, 0.55]],
    [[0.25, 1, 0.25, 0], [0.25, 0, 0.75, 0.3], [0.75, 0.3, 0.75, 1]],
    [[0.3, 0, 0.3, 1], [0.3, 0.25, 0.75, 0.5], [0.75, 0.5, 0.3, 0.75]],
    [[0.3, 0, 0.3, 1], [0.3, 0, 0.75, 0.25], [0.3, 0.3, 0.75, 0.55]],
    [[0.3, 0, 0.3, 1], [0.3, 0, 0.7, 0.25], [0.7, 0.25, 0.3, 0.5], [0.3, 0.5, 0.75, 1]],
    [[0.7, 0, 0.3, 0.5], [0.3, 0.5, 0.7, 1]],
    [[0.2, 0, 0.8, 1], [0.8, 0, 0.2, 1]],
    [[0.5, 0, 0.5, 1], [0.5, 0.45, 0.15, 0], [0.5, 0.45, 0.85, 0]],
    [[0.7, 0, 0.3, 0.4], [0.3, 0.4, 0.7, 0.6], [0.7, 0.6, 0.3, 1]],
    [[0.5, 0, 0.85, 0.35], [0.85, 0.35, 0.2, 1], [0.5, 0, 0.15, 0.35], [0.15, 0.35, 0.8, 1]],
    [[0.2, 0, 0.2, 1], [0.8, 0, 0.8, 1], [0.2, 0, 0.8, 0.5], [0.8, 0, 0.2, 0.5]],
    [[0.5, 0, 0.5, 1], [0.2, 0.2, 0.8, 0.8], [0.8, 0.2, 0.2, 0.8]]
];


function makeRune(orbiting) {

    return {
        glyph: GLYPHS[(Math.random() * GLYPHS.length) | 0],
        orbiting,
        angle: random(0, Math.PI * 2),
        radius: random(0.75, 1.35),
        speed: random(0.4, 1) * (Math.random() < 0.5 ? -1 : 1),
        size: random(34, 70),
        hue: random(0, 360),
        tilt: random(-0.4, 0.4),
        bob: random(0, Math.PI * 2),
        // Flyers cross the whole screen
        x: random(0, 1),
        y: random(0, 1),
        vx: random(-0.25, 0.25),
        vy: random(-0.25, 0.25)
    };

}


registerStageFx("runes", {

    layer: "front",

    durations: { frenzy: 0 },

    start(ctx, { count = 10, flyers = 4, brainwash = true } = {}) {

        const { g, size } = ctx.canvas({ dprCap: 1.5 });

        const runes = [];

        for (let i = 0; i < count; i++)
            runes.push(makeRune(true));

        for (let i = 0; i < flyers; i++)
            runes.push(makeRune(false));

        let pace = 1;

        const token = brainwash ? ctx.token() : null;

        if (token)
            token.body.classList.add("cfx-brainwash");

        ctx.onDispose(() => token?.body.classList.remove("cfx-brainwash", "cfx-brainwash-frenzy"));

        ctx.loop((now, dt) => {

            const { w, h } = size();

            const rect = ctx.tokenRect();

            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;

            const rx = rect.width * 0.75;
            const ry = rect.width * 0.5;

            g.clearRect(0, 0, w, h);

            g.lineCap = "round";
            g.lineJoin = "round";

            for (const rune of runes) {

                let x;
                let y;

                if (rune.orbiting) {

                    rune.angle += rune.speed * pace * dt * 0.0012;

                    x = cx + Math.cos(rune.angle) * rx * rune.radius;
                    y = cy + Math.sin(rune.angle) * ry * rune.radius + Math.sin(now * 0.003 + rune.bob) * 10;

                } else {

                    rune.x = (rune.x + rune.vx * pace * dt * 0.001 + 1.2) % 1.2;
                    rune.y = (rune.y + rune.vy * pace * dt * 0.001 + 1.2) % 1.2;

                    x = (rune.x - 0.1) * w;
                    y = (rune.y - 0.1) * h;

                }

                const hue = (rune.hue + now * 0.12) % 360;

                const pulse = 0.65 + 0.35 * Math.sin(now * 0.006 + rune.bob);

                const s = rune.size;

                g.save();

                g.translate(x, y);
                g.rotate(rune.tilt + Math.sin(now * 0.002 + rune.bob) * 0.3 * pace);

                g.globalAlpha = pulse;
                g.strokeStyle = `hsl(${hue}, 100%, 65%)`;
                g.shadowColor = `hsl(${hue}, 100%, 55%)`;
                g.shadowBlur = 22;
                g.lineWidth = Math.max(3, s * 0.09);

                g.beginPath();

                for (const [x1, y1, x2, y2] of rune.glyph) {

                    g.moveTo((x1 - 0.5) * s * 0.7, (y1 - 0.5) * s);
                    g.lineTo((x2 - 0.5) * s * 0.7, (y2 - 0.5) * s);

                }

                g.stroke();

                g.restore();

            }

        });

        animate(ctx.el, [{ opacity: 0 }, { opacity: 1 }], { duration: 700 });

        return {

            frenzy({ extra = 16, speed = 2.4 } = {}) {

                pace = speed;

                for (let i = 0; i < extra; i++)
                    runes.push(makeRune(Math.random() < 0.6));

                token?.body.classList.add("cfx-brainwash-frenzy");

                ctx.flash("radial-gradient(circle, rgba(255,0,255,0.5), rgba(0,255,255,0.3) 50%, transparent 80%)", 600);

                ctx.shake(12, 500);

            },

            calm() {

                pace = 1;

                token?.body.classList.remove("cfx-brainwash-frenzy");

            }

        };

    }

});
