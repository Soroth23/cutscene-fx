// A house of cards that builds up over the token one level per grow() call,
// until collapse() drops a bottle on top and the whole thing comes down.

import { registerStageFx, el, animate, random, playLocalSound } from "./core.js";


export const BOTTLE_SVG = `
<svg viewBox="0 0 40 120" width="100%" height="100%">
    <defs>
        <linearGradient id="cfxBottleGlass" x1="0" x2="1">
            <stop offset="0" stop-color="#3b1a05"/>
            <stop offset="0.35" stop-color="#8a4a12"/>
            <stop offset="0.6" stop-color="#5a2a08"/>
            <stop offset="1" stop-color="#2a1003"/>
        </linearGradient>
    </defs>
    <path d="M15 4 h10 v26 c0 10 12 16 12 30 v54 q0 4 -4 4 h-26 q-4 0 -4 -4 v-54 c0 -14 12 -20 12 -30 z"
        fill="url(#cfxBottleGlass)" stroke="#1d0b02" stroke-width="1"/>
    <rect x="14" y="0" width="12" height="6" rx="1.5" fill="#c9a227"/>
    <rect x="5" y="66" width="30" height="28" rx="2" fill="#efe3c2"/>
    <text x="20" y="84" font-size="9" text-anchor="middle" fill="#7a1010" font-family="Georgia" font-weight="bold">XXX</text>
    <path d="M9 42 q-3 20 -1 70" stroke="rgba(255,255,255,0.35)" stroke-width="3" fill="none"/>
</svg>`;


registerStageFx("houseOfCards", {

    layer: "front",

    durations: { grow: 1300, collapse: 3200 },

    start(ctx, { levels = 5, cardHeight = 110, sound = null, crashSound = null, volume = 0.7 } = {}) {

        const H = cardHeight;
        const W = Math.round(H * 0.42);

        const tilt = 16 * Math.PI / 180;

        const lean = H / 2 * Math.sin(tilt);

        // Half the gap between the two cards of a triangle, and between triangles
        const dx = lean + W * 0.33;
        const spacing = 2 * (dx + lean + W / 2 * Math.cos(tilt)) - 10;

        const standing = H * Math.cos(tilt);
        const levelH = standing + 6;

        // A zero-size anchor at the token's feet; cards are placed around it (y goes up as negative)
        const house = el("div", "cfx-house", ctx.el);

        let scale = 1;

        const place = () => {

            const rect = ctx.tokenRect();

            scale = Math.min(
                1,
                window.innerHeight * 0.75 / (levels * levelH),
                window.innerWidth * 0.9 / (levels * spacing)
            );

            house.style.left = `${rect.left + rect.width / 2}px`;
            house.style.top = `${rect.bottom + 6}px`;
            house.style.scale = scale;

        };

        place();

        ctx.onResize(place);

        const cards = [];

        let built = 0;
        let collapsed = false;

        const addCard = (x, y, angle, level, delay, flat) => {

            const card = el("div", flat ? "cfx-hflat" : "cfx-hcard cfx-card-pattern", house);

            if (flat) {

                const width = spacing * 0.92;

                card.style.width = `${width}px`;
                card.style.left = `${x - width / 2}px`;
                card.style.top = `${y}px`;

            } else {

                card.style.width = `${W}px`;
                card.style.height = `${H}px`;
                card.style.left = `${x - W / 2}px`;
                card.style.top = `${y - H / 2}px`;
                card.style.transform = `rotate(${angle}rad)`;

            }

            animate(card, [
                { translate: `${random(-120, 120)}px ${-random(150, 320)}px`, opacity: 0 },
                { translate: "0 0", opacity: 1 }
            ], { duration: 600, delay, easing: "cubic-bezier(.2,.9,.3,1)", fill: "both" });

            cards.push({ card, x, level });

        };

        return {

            grow() {

                if (built >= levels || collapsed)
                    return;

                const level = built++;

                let delay = 0;

                // Flat cards across the tops of the level below
                if (level > 0) {

                    const below = levels - level + 1;

                    for (let j = 0; j < below - 1; j++) {

                        addCard((j + 0.5 - (below - 1) / 2) * spacing, -level * levelH, 0, level, delay, true);

                        delay += 70;

                    }

                }

                const count = levels - level;

                const y = -level * levelH - standing / 2;

                for (let j = 0; j < count; j++) {

                    const x = (j - (count - 1) / 2) * spacing;

                    addCard(x - dx, y, tilt, level, delay, false);
                    addCard(x + dx, y, -tilt, level, delay + 70, false);

                    delay += 140;

                }

                playLocalSound(sound, volume);

            },

            collapse() {

                if (collapsed)
                    return;

                collapsed = true;

                const topY = -Math.max(built, 1) * levelH;

                const bw = 46;
                const bh = 140;

                const bottle = el("div", "cfx-bottle", house);

                bottle.innerHTML = BOTTLE_SVG;

                bottle.style.width = `${bw}px`;
                bottle.style.height = `${bh}px`;
                bottle.style.left = `${-bw / 2 + random(-12, 12)}px`;
                bottle.style.top = `${topY - bh}px`;

                const anchorY = house.getBoundingClientRect().top;

                const startOffset = -anchorY / scale - topY - 60;

                animate(bottle, [
                    { translate: `0 ${startOffset}px`, rotate: "-10deg" },
                    { translate: "0 0", rotate: "8deg" }
                ], { duration: 600, easing: "cubic-bezier(.55,0,1,.45)" });

                ctx.later(600, () => {

                    playLocalSound(crashSound, volume);

                    ctx.shake(18, 500);

                    for (const { card, x, level } of cards) {

                        const fromTop = built - 1 - level;

                        const dir = Math.sign(x) || (Math.random() < 0.5 ? -1 : 1);

                        const drop = level * levelH + random(20, 60);

                        card.animate([
                            { translate: "0 0", rotate: "0deg" },
                            {
                                translate: `${dir * random(10, 50)}px ${-random(10, 50)}px`,
                                rotate: `${dir * random(10, 40)}deg`,
                                offset: 0.2,
                                easing: "cubic-bezier(.5,0,.9,.5)"
                            },
                            {
                                translate: `${dir * random(80, 320)}px ${drop}px`,
                                rotate: `${dir * random(70, 200)}deg`
                            }
                        ], {
                            duration: random(800, 1200),
                            delay: fromTop * 80 + random(0, 120),
                            fill: "forwards"
                        });

                    }

                    // The bottle drops through the wreckage and rolls off
                    const side = Math.random() < 0.5 ? -1 : 1;

                    const floor = -topY + bh / 2 - bw / 2;

                    bottle.animate([
                        { translate: "0 0", rotate: "8deg", easing: "cubic-bezier(.55,0,1,.45)" },
                        { translate: `${side * 40}px ${floor}px`, rotate: `${side * 90}deg`, offset: 0.45, easing: "ease-out" },
                        { translate: `${side * 80}px ${floor - 40}px`, rotate: `${side * 140}deg`, offset: 0.6, easing: "ease-in" },
                        { translate: `${side * 260}px ${floor}px`, rotate: `${side * 450}deg` }
                    ], { duration: 1800, fill: "forwards" });

                });

            }

        };

    }

});
