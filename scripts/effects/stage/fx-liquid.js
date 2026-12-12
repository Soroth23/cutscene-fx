// Liquid rising until it fills the whole screen. Beer, water, slime, whatever.
//   foam:   a colour for a frothy head on top (leave null for plain liquid)
//   pour:   a stream pouring in from the top while it fills
//   waves:  how rough the surface is (1 = gentle, 2+ = sloshing)

import { registerStageFx, random, playLocalSound } from "./core.js";


registerStageFx("liquidFill", {

    layer: "over",

    durations: { start: options => options.duration ?? 6000 },

    start(ctx, {
        color = "#2a7fd4",
        deep = "#0b2d5c",
        foam = null,
        foamHeight = 44,
        duration = 6000,
        waves = 1,
        bubbles = true,
        pour = false,
        pourColor = null,
        sound = null,
        volume = 0.8
    } = {}) {

        const { g, size } = ctx.canvas({ dprCap: 1.5 });

        const started = performance.now();

        const rising = [];
        const splashes = [];

        // Fixed lumps in the foam so it doesn't boil every frame
        const foamLumps = Array.from({ length: 140 }, () => ({
            x: Math.random(),
            dy: Math.random(),
            r: random(4, 13)
        }));

        playLocalSound(sound, volume);

        ctx.loop((now, dt) => {

            const { w, h } = size();

            const t = now - started;

            const progress = Math.min(1, t / duration);

            const eased = -(Math.cos(Math.PI * progress) - 1) / 2;

            const amp = (8 + 12 * waves) * (1 - 0.3 * progress);

            const head = foam ? foamHeight : 0;

            // Rise far enough that even the wave troughs and foam leave the top
            const baseY = h - eased * (h + head + amp * 2 + 20);

            const pourX = w * 0.5 + Math.sin(t * 0.003) * 12;
            const pouring = pour && progress < 0.95;

            const surface = x => {

                let y = baseY
                    + Math.sin(x * 0.011 + t * 0.0021) * amp * 0.6
                    + Math.sin(x * 0.027 - t * 0.0033) * amp * 0.4;

                // The stream pushes the surface down where it lands
                if (pouring)
                    y += Math.exp(-(((x - pourX) / 70) ** 2)) * amp * 0.8;

                return y;

            };

            g.clearRect(0, 0, w, h);


            // Body

            g.beginPath();
            g.moveTo(0, h);

            for (let x = 0; x <= w + 16; x += 16)
                g.lineTo(x, surface(x));

            g.lineTo(w, h);
            g.closePath();

            const body = g.createLinearGradient(0, Math.max(baseY, -h), 0, h);

            body.addColorStop(0, color);
            body.addColorStop(1, deep);

            g.fillStyle = body;
            g.fill();

            // Shine along the surface
            g.beginPath();

            for (let x = 0; x <= w + 16; x += 16) {

                const y = surface(x) + 4;

                x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);

            }

            g.strokeStyle = "rgba(255, 255, 255, 0.3)";
            g.lineWidth = 3;
            g.stroke();


            // Bubbles

            if (bubbles && Math.random() < dt / 30) {

                rising.push({
                    x: random(0, w),
                    y: h + 10,
                    r: random(2, 7),
                    speed: random(0.05, 0.16),
                    wobble: random(0, Math.PI * 2)
                });

            }

            g.strokeStyle = "rgba(255, 255, 255, 0.55)";
            g.lineWidth = 1.5;

            for (let i = rising.length - 1; i >= 0; i--) {

                const bubble = rising[i];

                bubble.y -= bubble.speed * dt;

                const x = bubble.x + Math.sin(bubble.y * 0.03 + bubble.wobble) * 4;

                if (bubble.y < surface(x) + bubble.r) {

                    rising.splice(i, 1);
                    continue;

                }

                g.beginPath();
                g.arc(x, bubble.y, bubble.r, 0, Math.PI * 2);
                g.stroke();

            }


            // Foam head

            if (foam) {

                g.beginPath();

                for (let x = 0; x <= w + 12; x += 12) {

                    const y = surface(x) - head + Math.sin(x * 0.09 + t * 0.002) * 5;

                    x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);

                }

                for (let x = w + 12; x >= 0; x -= 12)
                    g.lineTo(x, surface(x) + 2);

                g.closePath();

                g.fillStyle = foam;
                g.fill();

                g.fillStyle = "rgba(255, 255, 255, 0.5)";

                for (const lump of foamLumps) {

                    const x = lump.x * w;

                    g.beginPath();
                    g.arc(x, surface(x) - head * (0.2 + 0.7 * lump.dy), lump.r, 0, Math.PI * 2);
                    g.fill();

                }

            }


            // Pouring stream and splashes

            if (pouring) {

                const landY = Math.max(0, surface(pourX) - head);

                const width = 26 + Math.sin(t * 0.02) * 4;

                const stream = g.createLinearGradient(pourX - width, 0, pourX + width, 0);

                stream.addColorStop(0, pourColor ?? color);
                stream.addColorStop(0.5, "rgba(255, 255, 255, 0.55)");
                stream.addColorStop(1, pourColor ?? color);

                g.fillStyle = stream;

                g.beginPath();
                g.moveTo(pourX - width * 0.6, 0);
                g.lineTo(pourX + width * 0.6, 0);
                g.lineTo(pourX + width / 2 + Math.sin(t * 0.03) * 3, landY);
                g.lineTo(pourX - width / 2 + Math.sin(t * 0.03) * 3, landY);
                g.closePath();
                g.fill();

                for (let i = 0; i < 2; i++) {

                    splashes.push({
                        x: pourX + random(-10, 10),
                        y: landY,
                        vx: random(-0.35, 0.35),
                        vy: random(-0.7, -0.3),
                        r: random(2, 5),
                        life: 1
                    });

                }

            }

            g.fillStyle = foam ?? "rgba(255, 255, 255, 0.8)";

            for (let i = splashes.length - 1; i >= 0; i--) {

                const drop = splashes[i];

                drop.vy += 0.0018 * dt;
                drop.x += drop.vx * dt;
                drop.y += drop.vy * dt;
                drop.life -= dt / 700;

                if (drop.life <= 0) {

                    splashes.splice(i, 1);
                    continue;

                }

                g.globalAlpha = drop.life;

                g.beginPath();
                g.arc(drop.x, drop.y, drop.r, 0, Math.PI * 2);
                g.fill();

            }

            g.globalAlpha = 1;

        });

    }

});
