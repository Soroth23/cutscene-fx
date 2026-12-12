// TV static that creeps in from the edges of the screen.
//   level 0 = none, 0.5 = heavy around the edges, 1 = nothing but static
//   set(level, duration) eases to a new level
// While it's up, the token glitches with an RGB split.

import { registerStageFx, clamp, random, loopSound } from "./core.js";


registerStageFx("static", {

    layer: "over",

    durations: {
        start: options => options.duration ?? 0,
        set: (options, level, duration = 1000) => duration
    },

    start(ctx, {
        from = 0,
        to = 1,
        duration = 10000,
        grain = 2.5,
        glitchToken = true,
        sound = null,
        volume = 0.5
    } = {}) {

        const { g, size } = ctx.canvas({ dprCap: 1 });

        const noise = document.createElement("canvas");
        const ng = noise.getContext("2d");

        let image = null;
        let pixels = null;

        const ramp = { from, to, start: performance.now(), duration };

        let level = from;

        const hiss = loopSound(sound, 0);

        ctx.onDispose(() => hiss?.stop(300));


        // RGB split on the token, stronger as the static builds

        const token = glitchToken ? ctx.token() : null;

        if (token)
            token.body.classList.add("cfx-rgb-glitch");

        ctx.onDispose(() => {

            if (!token)
                return;

            token.body.classList.remove("cfx-rgb-glitch");
            token.body.style.removeProperty("--glitch");
            token.motion.style.translate = "";

        });


        const fitNoise = (w, h) => {

            const nw = Math.max(64, Math.ceil(w / grain));
            const nh = Math.max(36, Math.ceil(h / grain));

            if (noise.width === nw && noise.height === nh && image)
                return;

            noise.width = nw;
            noise.height = nh;

            image = ng.createImageData(nw, nh);
            pixels = new Uint32Array(image.data.buffer);

        };


        ctx.loop(now => {

            const { w, h } = size();

            const p = ramp.duration > 0 ? clamp((now - ramp.start) / ramp.duration) : 1;

            level = ramp.from + (ramp.to - ramp.from) * p;

            hiss?.setVolume(volume * level);

            g.clearRect(0, 0, w, h);

            if (token) {

                token.body.style.setProperty("--glitch", level.toFixed(3));

                // The odd horizontal tear
                token.motion.style.translate = Math.random() < level * 0.12
                    ? `${random(-1, 1) * 30 * level}px 0`
                    : "";

            }

            if (level <= 0.001)
                return;

            fitNoise(w, h);

            for (let i = 0; i < pixels.length; i++) {

                const v = (Math.random() * 255) | 0;

                pixels[i] = 0xff000000 | (v << 16) | (v << 8) | v;

            }

            ng.globalCompositeOperation = "source-over";
            ng.putImageData(image, 0, 0);

            // A bright band rolling down the picture
            const bandY = ((now * 0.08) % (noise.height + 40)) - 20;

            ng.fillStyle = "rgba(255, 255, 255, 0.12)";
            ng.fillRect(0, bandY, noise.width, 14);

            // Keep only the edges until it takes over: alpha rises from the rim inward
            if (level < 1) {

                const cx = noise.width / 2;
                const cy = noise.height / 2;

                const radius = Math.hypot(cx, cy);

                const mask = ng.createRadialGradient(cx, cy, 0, cx, cy, radius);

                mask.addColorStop(0, `rgba(0, 0, 0, ${clamp(level * 2 - 1)})`);
                mask.addColorStop(0.55, `rgba(0, 0, 0, ${clamp(level * 2 - 0.45)})`);
                mask.addColorStop(1, `rgba(0, 0, 0, ${clamp(level * 2.2)})`);

                ng.globalCompositeOperation = "destination-in";
                ng.fillStyle = mask;
                ng.fillRect(0, 0, noise.width, noise.height);

            }

            g.imageSmoothingEnabled = false;
            g.drawImage(noise, 0, 0, w, h);

        });

        return {

            set(target, rampDuration = 1000) {

                ramp.from = level;
                ramp.to = target;
                ramp.start = performance.now();
                ramp.duration = rampDuration;

            }

        };

    }

});
