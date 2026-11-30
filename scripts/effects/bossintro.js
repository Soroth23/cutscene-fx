// Boss intro: replaces the combat carousel with a huge horned portrait,
// tendrils of hate lashing out from it, and a temporary carousel underneath.
// collapse() shatters the whole thing and brings the real carousel back.
//
// Runs on every client. Nothing is written to the database.

import { localShake } from "./shake.js";


export const BOSS_INTRO_DURATION = 1800;
export const BOSS_COLLAPSE_DURATION = 3200;

// The real carousel is hidden while the boss display is up
const DEFAULT_HIDE_SELECTOR = "#combat-carousel, .combat-carousel";

// The boss artwork is drawn in this coordinate space (the SVG viewBox)
const VB_W = 600;
const VB_H = 290;

const CX = 300;
const CY = 165;
const R = 100;

const SVG_NS = "http://www.w3.org/2000/svg";

let state = null;

const random = (min, max) => min + Math.random() * (max - min);


/*  Images  */

// SVG <image> can't play video, so animated tokens fall back to a still image

function pickImage(src, fallback) {

    if (src && !/\.(webm|mp4|ogv)$/i.test(src))
        return src;

    return fallback ?? src;

}


/*  Horns  */

// Each horn is a tapered spiral. It starts hidden behind the portrait,
// rises up and outward, then curls down and back in like a ram's horn.

function spiralPoint(t) {

    const angle = (179 + 506 * t) * Math.PI / 180;

    const radius = 104 + (18 - 104) * t;

    return [
        450 + radius * Math.cos(angle),
        115 + radius * Math.sin(angle)
    ];

}


function hornShape(mirror) {

    const N = 90;

    const centre = [];

    for (let i = 0; i <= N; i++)
        centre.push(spiralPoint(i / N));

    const outer = [];
    const inner = [];

    for (let i = 0; i <= N; i++) {

        const t = i / N;

        const [ax, ay] = centre[Math.max(i - 1, 0)];
        const [bx, by] = centre[Math.min(i + 1, N)];

        const length = Math.hypot(bx - ax, by - ay) || 1;

        const nx = -(by - ay) / length;
        const ny = (bx - ax) / length;

        const half = (4 + 46 * Math.pow(1 - t, 0.8)) / 2;

        const [x, y] = centre[i];

        outer.push([x + nx * half, y + ny * half]);
        inner.push([x - nx * half, y - ny * half]);

    }

    const fix = ([x, y]) =>
        `${(mirror ? VB_W - x : x).toFixed(1)} ${y.toFixed(1)}`;

    // Ridges across the horn
    let ridges = "";

    for (let i = 5; i < N - 4; i += 4)
        ridges += `M${fix(outer[i])} L${fix(inner[i])} `;

    const shape =
        `M${outer.map(fix).join(" L")} L${inner.reverse().map(fix).join(" L")} Z`;

    return { shape, ridges };

}


function buildBossSvg(image) {

    const svg = document.createElementNS(SVG_NS, "svg");

    svg.setAttribute("viewBox", `0 0 ${VB_W} ${VB_H}`);

    const left = hornShape(true);
    const right = hornShape(false);

    const horn = ({ shape, ridges }) => `
        <path d="${shape}" fill="url(#cfxHornGrad)" stroke="#6a1010" stroke-width="1.5"/>
        <path d="${ridges}" fill="none" stroke="rgba(0,0,0,0.6)" stroke-width="2.5" stroke-linecap="round"/>
    `;

    svg.innerHTML = `
        <defs>
            <linearGradient id="cfxHornGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#2b0b0b"/>
                <stop offset="50%" stop-color="#4f1515"/>
                <stop offset="100%" stop-color="#110303"/>
            </linearGradient>
            <radialGradient id="cfxBossAura">
                <stop offset="0%" stop-color="rgba(255,30,30,0.55)"/>
                <stop offset="60%" stop-color="rgba(120,0,0,0.25)"/>
                <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
            </radialGradient>
            <clipPath id="cfxBossClip">
                <circle cx="${CX}" cy="${CY}" r="${R - 3}"/>
            </clipPath>
        </defs>

        <circle cx="${CX}" cy="${CY}" r="${R * 1.45}" fill="url(#cfxBossAura)"/>

        ${horn(left)}
        ${horn(right)}

        <circle cx="${CX}" cy="${CY}" r="${R + 4}" fill="#050000"/>
        <image x="${CX - R}" y="${CY - R}" width="${R * 2}" height="${R * 2}"
            preserveAspectRatio="xMidYMid slice" clip-path="url(#cfxBossClip)"/>
        <circle cx="${CX}" cy="${CY}" r="${R - 6}" fill="none" stroke="rgba(0,0,0,0.55)" stroke-width="10"/>
        <circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="#1a0000" stroke-width="8"/>
        <circle cx="${CX}" cy="${CY}" r="${R + 4}" fill="none" stroke="#c01010" stroke-width="3"/>
    `;

    // Set separately so the path can't break the markup
    svg.querySelector("image").setAttribute("href", image);

    return svg;

}


/*  Tendrils of hate  */

function makeBolt(x, y, angle, length, width, depth, paths) {

    const steps = Math.max(4, Math.round(length / 18));

    const stepLength = length / steps;

    const points = [[x, y]];

    let heading = angle;

    for (let i = 0; i < steps; i++) {

        // Wander, but keep getting pulled back toward the original direction
        heading += (Math.random() - 0.5) * 0.9;
        heading += (angle - heading) * 0.3;

        x += Math.cos(heading) * stepLength;
        y += Math.sin(heading) * stepLength;

        points.push([x, y]);

        if (depth < 2 && i > 1 && Math.random() < 0.18) {

            const side = Math.random() < 0.5 ? -1 : 1;

            makeBolt(
                x, y,
                heading + side * random(0.4, 1),
                length * random(0.25, 0.55) * (1 - i / steps),
                width * 0.55,
                depth + 1,
                paths
            );

        }

    }

    paths.push({ points, width });

}


function spawnBolt(st, origin, lengthScale = 1) {

    // Mostly downward and to the sides, since the portrait sits near the top
    const angle = Math.random() < 0.75
        ? random(-0.3, Math.PI + 0.3)
        : random(0, Math.PI * 2);

    const reach = Math.max(window.innerWidth, window.innerHeight);

    const length = reach * random(0.25, 0.7) * st.reach * lengthScale;

    const startX = origin.x + Math.cos(angle) * origin.radius * 1.02;
    const startY = origin.y + Math.sin(angle) * origin.radius * 1.02;

    const paths = [];

    makeBolt(startX, startY, angle, length, random(4, 7), 0, paths);

    st.bolts.push({
        paths,
        born: performance.now(),
        life: random(160, 420)
    });

}


function strokeRange(ctx, points, from, to) {

    ctx.beginPath();

    ctx.moveTo(points[from][0], points[from][1]);

    for (let i = from + 1; i <= to; i++)
        ctx.lineTo(points[i][0], points[i][1]);

    ctx.stroke();

}


function drawBolts(st, now) {

    const ctx = st.ctx;

    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    st.bolts = st.bolts.filter(bolt => now - bolt.born < bolt.life);

    for (const bolt of st.bolts) {

        const age = now - bolt.born;

        const grow = Math.min(1, age / 80);

        const alpha = (1 - age / bolt.life) * random(0.55, 1);

        ctx.globalAlpha = alpha;

        for (const { points, width } of bolt.paths) {

            const last = Math.max(1, Math.ceil((points.length - 1) * grow));

            // Black body with a red glow, thinning toward the tip
            ctx.shadowColor = st.glowColor;
            ctx.shadowBlur = 16;
            ctx.strokeStyle = "#000";

            const third = Math.max(1, Math.ceil(last / 3));

            for (let part = 0; part < 3; part++) {

                const from = part * third;
                const to = Math.min(last, from + third);

                if (from >= to)
                    break;

                ctx.lineWidth = width * [1, 0.6, 0.3][part];

                strokeRange(ctx, points, from, to);

            }

            // Dark red core
            ctx.shadowBlur = 0;
            ctx.strokeStyle = st.coreColor;
            ctx.lineWidth = Math.max(1, width * 0.25);

            strokeRange(ctx, points, 0, last);

        }

    }

    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;

}


function getOrigin(st) {

    const rect = st.frame.getBoundingClientRect();

    return {
        x: rect.left + rect.width * (CX / VB_W),
        y: rect.top + rect.height * (CY / VB_H),
        radius: rect.width * (R / VB_W)
    };

}


function burst(st, count) {

    const origin = getOrigin(st);

    for (let i = 0; i < count; i++)
        spawnBolt(st, origin, 1.2);

}


function tick(now) {

    const st = state;

    if (!st)
        return;

    if (st.mode === "sputter") {

        const progress = (now - st.sputterStart) / 900;

        if (progress >= 1) {

            st.mode = "off";

        } else {

            st.reach = 1 - progress * 0.8;
            st.spawnEvery = st.baseSpawnEvery + progress * 220;

        }

    }

    if (st.mode !== "off" && now - st.lastSpawn > st.spawnEvery * random(0.5, 1.5)) {

        st.lastSpawn = now;

        spawnBolt(st, getOrigin(st));

    }

    drawBolts(st, now);

    st.raf = requestAnimationFrame(tick);

}


function resizeCanvas(st) {

    const dpr = window.devicePixelRatio || 1;

    st.canvas.width = window.innerWidth * dpr;
    st.canvas.height = window.innerHeight * dpr;

    st.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

}


/*  Temporary carousel  */

function renderRow() {

    const st = state;

    if (!st || st.collapsing)
        return;

    const combat = game.combat;

    const turns = combat?.turns ?? [];

    const cards = turns
        .filter(combatant => combatant.tokenId !== st.bossTokenId)
        .filter(combatant => game.user.isGM || !combatant.hidden)
        .map(combatant => {

            const card = document.createElement("div");

            card.className = "cfx-boss-card";

            if (combat.combatant?.id === combatant.id)
                card.classList.add("current");

            if (combatant.isDefeated)
                card.classList.add("defeated");

            const img = document.createElement("img");

            img.src = pickImage(
                combatant.img ?? combatant.token?.texture.src,
                combatant.actor?.img
            );

            const name = document.createElement("span");

            // Players only see names of their own side, so monsters stay unidentified
            if (game.user.isGM || combatant.hasPlayerOwner)
                name.textContent = combatant.name;

            card.append(img, name);

            return card;

        });

    st.row.replaceChildren(...cards);

    st.frame.classList.toggle(
        "cfx-boss-turn",
        !!st.bossTokenId && combat?.combatant?.tokenId === st.bossTokenId
    );

}


/*  Helpers  */

function later(st, ms, fn) {

    st.timers.push(setTimeout(() => {

        if (state === st)
            fn();

    }, ms));

}


function jitter(element, intensity, duration) {

    const frames = [];

    const count = Math.max(2, Math.round(duration / 40));

    for (let i = 0; i < count; i++) {

        const falloff = 1 - i / count;

        frames.push({
            transform: `translate(${random(-1, 1) * intensity * falloff}px, ${random(-1, 1) * intensity * falloff}px)`
        });

    }

    frames.push({ transform: "translate(0, 0)" });

    element.animate(frames, { duration });

}


function flash(st, color) {

    const element = document.createElement("div");

    element.className = "cfx-boss-flash";

    element.style.background = color;

    st.root.appendChild(element);

    element.animate(
        [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }],
        { duration: 450, easing: "ease-out" }
    ).finished.then(() => element.remove());

}


function playSound(src, volume) {

    if (!src)
        return;

    // Local only: this already runs on every client
    foundry.audio.AudioHelper.play(
        { src, volume, autoplay: true, loop: false },
        false
    );

}


function setCarouselHidden(st, hidden) {

    const fade = "transition: opacity 0.6s ease !important;";

    st.hideStyle.textContent = hidden
        ? `${st.hideSelector} { opacity: 0 !important; pointer-events: none !important; ${fade} }`
        : `${st.hideSelector} { ${fade} }`;

}


function teardown() {

    const st = state;

    if (!st)
        return;

    state = null;

    cancelAnimationFrame(st.raf);

    for (const timer of st.timers)
        clearTimeout(timer);

    for (const [hook, id] of st.hooks)
        Hooks.off(hook, id);

    window.removeEventListener("resize", st.onResize);

    st.root.remove();

    st.hideStyle.remove();

}


/*  Intro  */

export function localBossIntro({

    image,

    title = "",

    bossTokenId = null,

    width = 600,

    top = "10px",

    hideSelector = DEFAULT_HIDE_SELECTOR,

    dim = 1,

    intensity = 1,

    glowColor = "rgba(255, 20, 20, 0.9)",

    coreColor = "#7a0000",

    sound = null,

    volume = 0.8

} = {}) {

    teardown();

    if (!image)
        return;


    // Layers

    const root = document.createElement("div");

    root.className = "cfx-boss-root";

    const dimLayer = document.createElement("div");

    dimLayer.className = "cfx-boss-dim";

    const canvasElement = document.createElement("canvas");

    canvasElement.className = "cfx-boss-canvas";

    const stack = document.createElement("div");

    stack.className = "cfx-boss-stack";

    stack.style.width = `${width}px`;
    stack.style.top = top;

    const frame = document.createElement("div");

    frame.className = "cfx-boss-frame";

    const inner = document.createElement("div");

    inner.className = "cfx-boss-breathe";

    const svg = buildBossSvg(image);

    inner.appendChild(svg);

    frame.appendChild(inner);

    const titleElement = document.createElement("div");

    titleElement.className = "cfx-boss-title";

    titleElement.textContent = title;

    const row = document.createElement("div");

    row.className = "cfx-boss-row";

    stack.append(frame, titleElement, row);

    root.append(dimLayer, canvasElement, stack);

    document.body.appendChild(root);


    // Hide the real carousel. A style rule survives the carousel re-rendering.

    const hideStyle = document.createElement("style");

    hideStyle.id = "cutscene-fx-boss-hide";

    document.head.appendChild(hideStyle);


    const st = {

        root, dimLayer, canvas: canvasElement, ctx: canvasElement.getContext("2d"),
        stack, frame, inner, svg, titleElement, row,

        hideStyle, hideSelector,

        bossTokenId,

        glowColor, coreColor,

        bolts: [],
        mode: "off",
        reach: 1,
        baseSpawnEvery: 75 / Math.max(intensity, 0.1),
        spawnEvery: 75 / Math.max(intensity, 0.1),
        lastSpawn: 0,
        sputterStart: 0,

        raf: null,
        timers: [],
        hooks: [],

        collapsing: false,

        onResize: null

    };

    state = st;

    setCarouselHidden(st, true);

    st.onResize = () => resizeCanvas(st);

    window.addEventListener("resize", st.onResize);

    resizeCanvas(st);


    // Keep the temporary carousel in sync with the real combat

    for (const hook of ["updateCombat", "createCombatant", "updateCombatant", "deleteCombatant", "deleteCombat", "createCombat"])
        st.hooks.push([hook, Hooks.on(hook, () => renderRow())]);

    renderRow();

    st.raf = requestAnimationFrame(tick);


    // Entrance

    dimLayer.animate(
        [{ opacity: 0 }, { opacity: dim }],
        { duration: 700, easing: "ease-out", fill: "forwards" }
    );

    later(st, 350, () => {

        frame.animate(
            [
                { transform: "scale(2.6)", opacity: 0 },
                { transform: "scale(0.94)", opacity: 1, offset: 0.75 },
                { transform: "scale(1)", opacity: 1 }
            ],
            { duration: 550, easing: "ease-in", fill: "forwards" }
        );

    });

    // The slam
    later(st, 770, () => {

        st.mode = "on";

        burst(st, Math.round(18 * intensity));

        flash(st, "radial-gradient(circle at 50% 15%, rgba(255, 40, 40, 0.55), rgba(60, 0, 0, 0.4) 60%, transparent)");

        jitter(stack, 18, 500);

        if (canvas.ready)
            localShake(25, 600);

        playSound(sound, volume);

    });

    later(st, 1000, () => {

        titleElement.animate(
            [
                { transform: "translateY(12px)", opacity: 0 },
                { transform: "translateY(0)", opacity: 1 }
            ],
            { duration: 600, easing: "ease-out", fill: "forwards" }
        );

    });

    later(st, 1250, () => {

        row.animate(
            [
                { transform: "translateY(-10px)", opacity: 0 },
                { transform: "translateY(0)", opacity: 1 }
            ],
            { duration: 500, easing: "ease-out", fill: "forwards" }
        );

    });

}


/*  Collapse  */

// Jagged rays out from the portrait, cut by rings, give the shards and the cracks

function buildFracture() {

    const RAYS = 9;
    const RADII = [0, 55, 120, 230, 700];

    const spin = Math.random() * Math.PI * 2;

    const rays = [];

    for (let i = 0; i < RAYS; i++) {

        const base = spin + i * Math.PI * 2 / RAYS + random(-0.15, 0.15);

        rays.push(RADII.map((radius, j) => {

            if (j === 0)
                return [CX, CY];

            const angle = base + (j < RADII.length - 1 ? random(-0.1, 0.1) : 0);

            return [CX + radius * Math.cos(angle), CY + radius * Math.sin(angle)];

        }));

    }

    const shards = [];

    for (let band = 0; band < RADII.length - 1; band++) {

        for (let i = 0; i < RAYS; i++) {

            const a = rays[i];
            const b = rays[(i + 1) % RAYS];

            const points = band === 0
                ? [a[0], a[1], b[1]]
                : [a[band], a[band + 1], b[band + 1], b[band]];

            shards.push({ points, band });

        }

    }

    const fmt = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;

    const rayCracks = rays.map(ray =>
        `M${fmt(ray[0])} L${fmt(ray[1])} L${fmt(ray[2])} L${fmt(ray[3])}`
    );

    const ringCracks = [];

    for (const band of [1, 2]) {

        for (let i = 0; i < RAYS; i++) {

            if (Math.random() < 0.7)
                ringCracks.push(`M${fmt(rays[i][band])} L${fmt(rays[(i + 1) % RAYS][band])}`);

        }

    }

    return { shards, rayCracks, ringCracks };

}


function drawCracks(st, fracture) {

    const svg = document.createElementNS(SVG_NS, "svg");

    svg.setAttribute("viewBox", `0 0 ${VB_W} ${VB_H}`);

    svg.classList.add("cfx-boss-cracks");

    const addCrack = (d, delay, duration) => {

        const path = document.createElementNS(SVG_NS, "path");

        path.setAttribute("d", d);
        path.setAttribute("pathLength", "1");

        path.style.strokeDasharray = "1";
        path.style.strokeDashoffset = "1";

        svg.appendChild(path);

        path.animate(
            [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
            { duration, delay, easing: "ease-out", fill: "forwards" }
        );

    };

    fracture.rayCracks.forEach(d => addCrack(d, random(0, 150), 350));
    fracture.ringCracks.forEach(d => addCrack(d, random(250, 450), 150));

    st.frame.appendChild(svg);

    return svg;

}


function shatter(st, fracture, cracks) {

    cracks.remove();

    const scale = st.frame.getBoundingClientRect().width / VB_W;

    for (const { points, band } of fracture.shards) {

        const shard = document.createElement("div");

        shard.className = "cfx-boss-shard";

        shard.style.clipPath = `polygon(${points
            .map(([x, y]) => `${(x / VB_W * 100).toFixed(2)}% ${(y / VB_H * 100).toFixed(2)}%`)
            .join(", ")})`;

        const unique = band === 0 ? points.slice(1).concat([points[0]]) : points;

        const cx = unique.reduce((sum, p) => sum + p[0], 0) / unique.length;
        const cy = unique.reduce((sum, p) => sum + p[1], 0) / unique.length;

        shard.style.transformOrigin = `${cx / VB_W * 100}% ${cy / VB_H * 100}%`;

        shard.appendChild(st.svg.cloneNode(true));

        st.frame.appendChild(shard);

        // Pop outward from the centre, then fall
        const length = Math.hypot(cx - CX, cy - CY) || 1;

        const dirX = (cx - CX) / length;
        const dirY = (cy - CY) / length;

        const pop = random(15, 50) * scale + 10;

        const rotation = random(-180, 180);

        shard.animate(
            [
                { transform: "translate(0px, 0px) rotate(0deg)", opacity: 1, easing: "ease-out" },
                {
                    transform: `translate(${dirX * pop}px, ${dirY * pop}px) rotate(${rotation * 0.1}deg)`,
                    opacity: 1,
                    offset: 0.15,
                    easing: "cubic-bezier(0.55, 0, 1, 0.45)"
                },
                { opacity: 1, offset: 0.75 },
                {
                    transform: `translate(${dirX * random(40, 160)}px, ${window.innerHeight * random(0.8, 1.3)}px) rotate(${rotation}deg)`,
                    opacity: 0
                }
            ],
            {
                duration: random(1300, 2000),
                delay: band * 90 + random(0, 200),
                fill: "forwards"
            }
        );

    }

    st.inner.style.display = "none";

    const fall = (element, delay, drop) => element.animate(
        [
            { transform: "translateY(0) rotate(0deg)", opacity: 1 },
            { transform: `translateY(${drop}) rotate(${random(-25, 25)}deg)`, opacity: 0 }
        ],
        { duration: random(1200, 1700), delay, easing: "cubic-bezier(0.55, 0, 1, 0.45)", fill: "forwards" }
    );

    fall(st.titleElement, 150, "70vh");

    [...st.row.children].forEach(card => fall(card, random(100, 450), "80vh"));

}


export function localBossCollapse({

    sound = null,

    volume = 0.8

} = {}) {

    const st = state;

    if (!st || st.collapsing)
        return;

    st.collapsing = true;


    // The tendrils sputter out while the portrait cracks

    st.mode = "sputter";
    st.sputterStart = performance.now();

    st.inner.classList.add("cfx-boss-trembling");

    const fracture = buildFracture();

    const cracks = drawCracks(st, fracture);

    if (canvas.ready)
        localShake(8, 650);

    playSound(sound, volume);


    later(st, 650, () => {

        flash(st, "radial-gradient(circle at 50% 15%, rgba(255, 220, 220, 0.6), rgba(120, 0, 0, 0.35) 50%, transparent)");

        shatter(st, fracture, cracks);

        jitter(st.stack, 10, 400);

        if (canvas.ready)
            localShake(30, 500);

    });

    later(st, 1300, () => {

        st.dimLayer.animate(
            [{ opacity: getComputedStyle(st.dimLayer).opacity }, { opacity: 0 }],
            { duration: 1500, easing: "ease-in-out", fill: "forwards" }
        );

        st.canvas.animate(
            [{ opacity: 1 }, { opacity: 0 }],
            { duration: 800, fill: "forwards" }
        );

    });

    later(st, 2500, () => setCarouselHidden(st, false));

    later(st, BOSS_COLLAPSE_DURATION, teardown);

}
