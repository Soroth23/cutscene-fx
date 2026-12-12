// Paper things: dark woods with a flashlight, paper balls pelting the token
// (with an optional "Pages 3/8" counter), and a contract that gets signed and burned.

import { registerStageFx, el, animate, random, clamp, playLocalSound } from "./core.js";


/*  Dark woods  */

registerStageFx("darkWoods", {

    layer: "back",

    start(ctx, { trees = 16, flashlight = true, fog = true } = {}) {

        const { g, size } = ctx.canvas({ dprCap: 1.5 });

        // Fixed layout so a resize redraws the same woods
        const layout = Array.from({ length: trees }, () => ({
            x: Math.random(),
            depth: Math.random(),
            lean: random(-0.02, 0.02),
            branches: Array.from({ length: 4 }, () => ({
                y: random(0.1, 0.7),
                side: Math.random() < 0.5 ? -1 : 1,
                length: random(0.04, 0.12),
                rise: random(0.02, 0.08)
            }))
        })).sort((a, b) => a.depth - b.depth);

        const draw = () => {

            const { w, h } = size();

            const sky = g.createLinearGradient(0, 0, 0, h);

            sky.addColorStop(0, "#020304");
            sky.addColorStop(1, "#0d1114");

            g.fillStyle = sky;
            g.fillRect(0, 0, w, h);

            for (const tree of layout) {

                // Far trees are thin and grey, near trees wide and black
                const width = 14 + (1 - tree.depth) * 70;
                const shade = Math.round(12 + tree.depth * 22);

                g.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 5})`;
                g.strokeStyle = g.fillStyle;

                const x = tree.x * w;

                g.beginPath();
                g.moveTo(x - width / 2, h);
                g.lineTo(x - width * 0.35 + tree.lean * h, -10);
                g.lineTo(x + width * 0.35 + tree.lean * h, -10);
                g.lineTo(x + width / 2, h);
                g.closePath();
                g.fill();

                g.lineCap = "round";

                for (const branch of tree.branches) {

                    const by = branch.y * h;
                    const bx = x + tree.lean * (h - by);

                    g.lineWidth = Math.max(2, width * 0.15);

                    g.beginPath();
                    g.moveTo(bx, by);
                    g.lineTo(bx + branch.side * branch.length * w, by - branch.rise * h);
                    g.stroke();

                }

            }

            if (fog) {

                const mist = g.createLinearGradient(0, h * 0.55, 0, h);

                mist.addColorStop(0, "rgba(120, 135, 145, 0)");
                mist.addColorStop(1, "rgba(120, 135, 145, 0.25)");

                g.fillStyle = mist;
                g.fillRect(0, 0, w, h);

            }

        };

        draw();

        ctx.onResize(draw);

        if (flashlight)
            el("div", "cfx-flashlight", ctx.el);

        animate(ctx.el, [{ opacity: 0 }, { opacity: 1 }], { duration: 800 });

    }

});


/*  Paper balls  */

function makeBall(size) {

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");

    svg.setAttribute("viewBox", "-50 -50 100 100");
    svg.setAttribute("class", "cfx-paperball");
    svg.style.width = svg.style.height = `${size}px`;
    svg.style.marginLeft = svg.style.marginTop = `${-size / 2}px`;

    const points = [];

    const corners = 12;

    for (let i = 0; i < corners; i++) {

        const angle = i / corners * Math.PI * 2;
        const radius = random(36, 48);

        points.push(`${(Math.cos(angle) * radius).toFixed(1)},${(Math.sin(angle) * radius).toFixed(1)}`);

    }

    let creases = "";

    for (let i = 0; i < 5; i++) {

        const a = random(0, Math.PI * 2);
        const b = a + random(1.5, 3.5);

        creases += `M${(Math.cos(a) * random(10, 40)).toFixed(1)},${(Math.sin(a) * random(10, 40)).toFixed(1)} `
            + `L${random(-12, 12).toFixed(1)},${random(-12, 12).toFixed(1)} `
            + `L${(Math.cos(b) * random(10, 40)).toFixed(1)},${(Math.sin(b) * random(10, 40)).toFixed(1)} `;

    }

    svg.innerHTML = `
        <polygon points="${points.join(" ")}" fill="#f1efe4" stroke="#a8a493" stroke-width="2.5"/>
        <path d="${creases}" fill="none" stroke="#b9b5a3" stroke-width="2" stroke-linejoin="round"/>
        <path d="M-30,-15 L-10,-30 L15,-28" fill="none" stroke="#fff" stroke-width="3" opacity="0.7"/>
    `;

    return svg;

}


registerStageFx("paperBalls", {

    layer: "front",

    start(ctx, {
        rate = 450,
        count = null,
        pages = 8,
        label = "Pages",
        hitSound = null,
        throwSound = null,
        volume = 0.6,
        autoStart = true
    } = {}) {

        let collected = 0;
        let thrown = 0;
        let running = false;

        const landed = [];

        let counter = null;

        if (pages) {

            counter = el("div", "cfx-pages-counter", ctx.el);

            counter.textContent = `${label} ${collected}/${pages}`;

        }

        const bumpCounter = () => {

            if (!counter || collected >= pages)
                return;

            collected++;

            counter.textContent = `${label} ${collected}/${pages}`;

            animate(counter, [{ scale: "1.5" }, { scale: "1" }], { duration: 300, easing: "ease-out" });

        };

        const throwBall = () => {

            const rect = ctx.tokenRect();

            const fromLeft = Math.random() < 0.5;

            const dir = fromLeft ? 1 : -1;

            const startX = fromLeft ? -80 : window.innerWidth + 80;
            const startY = window.innerHeight * random(0.25, 0.9);

            const hitX = rect.left + rect.width * random(0.25, 0.75);
            const hitY = rect.top + rect.height * random(0.2, 0.7);

            const peakY = Math.min(startY, hitY) - random(80, 260);

            const ball = makeBall(random(44, 66));

            ctx.el.appendChild(ball);

            const spin = random(400, 900) * dir;

            const flight = [];

            const steps = 12;

            for (let k = 0; k <= steps; k++) {

                const t = k / steps;

                const x = startX + (hitX - startX) * t;
                const y = (1 - t) ** 2 * startY + 2 * (1 - t) * t * peakY + t ** 2 * hitY;

                flight.push({ transform: `translate(${x}px, ${y}px) rotate(${spin * t}deg)` });

            }

            playLocalSound(throwSound, volume * 0.6);

            ball.animate(flight, { duration: random(480, 720), easing: "linear", fill: "forwards" })
                .finished.then(() => {

                    if (!ctx.alive)
                        return;

                    playLocalSound(hitSound, volume);

                    bumpCounter();

                    ctx.token()?.motion.animate([
                        { transform: "none" },
                        { transform: `translate(${dir * 14}px, -4px) rotate(${dir * 6}deg)` },
                        { transform: "none" }
                    ], { duration: 260, composite: "add" });

                    // Bounce back off him and land on the floor
                    const floorY = window.innerHeight * random(0.9, 0.97);
                    const endX = hitX - dir * random(60, 220);

                    ball.animate([
                        { transform: `translate(${hitX}px, ${hitY}px) rotate(${spin}deg)` },
                        { transform: `translate(${(hitX + endX) / 2}px, ${hitY - random(30, 90)}px) rotate(${spin * 1.2}deg)`, easing: "ease-in" },
                        { transform: `translate(${endX}px, ${floorY}px) rotate(${spin * 1.5}deg)` }
                    ], { duration: random(500, 750), easing: "ease-out", fill: "forwards" });

                    landed.push(ball);

                    if (landed.length > 70)
                        landed.shift().remove();

                }, () => {});

        };

        const scheduleNext = () => {

            if (!running)
                return;

            if (count !== null && thrown >= count) {

                running = false;
                return;

            }

            thrown++;

            throwBall();

            ctx.later(rate * random(0.5, 1.4), scheduleNext);

        };

        const methods = {

            resume() {

                if (running)
                    return;

                running = true;

                scheduleNext();

            },

            pause() {

                running = false;

            },

            throw(n = 1) {

                for (let i = 0; i < n; i++)
                    ctx.later(i * 120, throwBall);

            }

        };

        if (autoStart)
            methods.resume();

        return methods;

    }

});


/*  Contract  */

const DEFAULT_CLAUSES = [
    "Know all by these presents, that the undersigned, being of sound mind and questionable judgement, does hereby reclaim full and total ownership of every factory, warehouse, smokestack and assorted rusty bit of the Industrial District.",
    "All prior claims, debts and grudges are hereby null and void, effective the moment ink meets paper.",
    "Witnessed before a live studio audience."
];


function wrapText(g, text, maxWidth) {

    const lines = [];

    let line = "";

    for (const word of text.split(" ")) {

        const test = line ? `${line} ${word}` : word;

        if (g.measureText(test).width > maxWidth && line) {

            lines.push(line);
            line = word;

        } else {

            line = test;

        }

    }

    if (line)
        lines.push(line);

    return lines;

}


function drawParchment(W, H, { title, subtitle, clauses }) {

    const paper = document.createElement("canvas");

    paper.width = W;
    paper.height = H;

    const g = paper.getContext("2d");

    g.fillStyle = "#efe1bd";
    g.fillRect(0, 0, W, H);

    // Mottling
    for (let i = 0; i < 160; i++) {

        const x = random(0, W);
        const y = random(0, H);
        const r = random(10, 70);

        const blotch = g.createRadialGradient(x, y, 0, x, y, r);

        blotch.addColorStop(0, `rgba(150, 110, 50, ${random(0.03, 0.09).toFixed(3)})`);
        blotch.addColorStop(1, "rgba(150, 110, 50, 0)");

        g.fillStyle = blotch;
        g.fillRect(x - r, y - r, r * 2, r * 2);

    }

    // Darker, burnt-looking edges
    const edge = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.55);

    edge.addColorStop(0, "rgba(120, 80, 30, 0)");
    edge.addColorStop(1, "rgba(110, 70, 25, 0.5)");

    g.fillStyle = edge;
    g.fillRect(0, 0, W, H);

    g.strokeStyle = "#6b4a1f";
    g.lineWidth = 3;
    g.strokeRect(18, 18, W - 36, H - 36);
    g.lineWidth = 1;
    g.strokeRect(26, 26, W - 52, H - 52);

    g.fillStyle = "#3a2410";
    g.textAlign = "center";
    g.textBaseline = "alphabetic";

    g.font = `bold ${Math.round(W * 0.075)}px "Modesto Condensed", Georgia, serif`;
    g.fillText(title, W / 2, H * 0.12);

    if (subtitle) {

        g.font = `italic ${Math.round(W * 0.038)}px Georgia, serif`;
        g.fillText(subtitle, W / 2, H * 0.17);

    }

    g.textAlign = "left";
    g.fillStyle = "#4a3318";
    g.font = `${Math.round(W * 0.03)}px Georgia, serif`;

    const lineHeight = W * 0.045;

    let y = H * 0.25;

    for (const clause of clauses) {

        for (const line of wrapText(g, clause, W - 110)) {

            g.fillText(line, 55, y);
            y += lineHeight;

        }

        y += lineHeight * 0.6;

    }

    // Signature line
    g.strokeStyle = "#3a2410";
    g.lineWidth = 1.5;

    g.beginPath();
    g.moveTo(W * 0.42, H * 0.85);
    g.lineTo(W * 0.9, H * 0.85);
    g.stroke();

    g.font = `${Math.round(W * 0.028)}px Georgia, serif`;
    g.fillText("Signature", W * 0.42, H * 0.885);

    g.font = `bold ${Math.round(W * 0.05)}px Georgia, serif`;
    g.fillText("X", W * 0.38, H * 0.845);

    // Wax seal
    const sx = W * 0.2;
    const sy = H * 0.84;
    const sr = W * 0.075;

    const wax = g.createRadialGradient(sx - sr * 0.3, sy - sr * 0.3, 0, sx, sy, sr);

    wax.addColorStop(0, "#d0343a");
    wax.addColorStop(1, "#6e0c12");

    g.fillStyle = wax;
    g.beginPath();
    g.arc(sx, sy, sr, 0, Math.PI * 2);
    g.fill();

    g.strokeStyle = "rgba(255, 200, 200, 0.4)";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(sx, sy, sr * 0.68, 0, Math.PI * 2);
    g.stroke();

    return paper;

}


function smoothNoise(width, height, cell) {

    const gw = Math.ceil(width / cell) + 2;
    const gh = Math.ceil(height / cell) + 2;

    const grid = Float32Array.from({ length: gw * gh }, Math.random);

    return (x, y) => {

        const fx = x / cell;
        const fy = y / cell;

        const ix = fx | 0;
        const iy = fy | 0;

        let tx = fx - ix;
        let ty = fy - iy;

        tx = tx * tx * (3 - 2 * tx);
        ty = ty * ty * (3 - 2 * ty);

        const a = grid[iy * gw + ix];
        const b = grid[iy * gw + ix + 1];
        const c = grid[(iy + 1) * gw + ix];
        const d = grid[(iy + 1) * gw + ix + 1];

        return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;

    };

}


registerStageFx("contract", {

    layer: "front",

    durations: {
        start: 900,
        sign: options => options.signDuration ?? 2200,
        burn: options => options.burnDuration ?? 4000
    },

    start(ctx, {
        title = "DEED OF OWNERSHIP",
        subtitle = "The Industrial District",
        clauses = DEFAULT_CLAUSES,
        signer = "Warren",
        width = 520,
        signDuration = 2200,
        burnDuration = 4000,
        signSound = null,
        burnSound = null,
        volume = 0.8
    } = {}) {

        const W = Math.round(Math.min(width, window.innerWidth * 0.8, window.innerHeight * 0.7));
        const H = Math.round(W * 1.3);

        const canvas = el("canvas", "cfx-contract", ctx.el);

        canvas.width = W;
        canvas.height = H;
        canvas.style.width = `${W}px`;
        canvas.style.height = `${H}px`;

        const g = canvas.getContext("2d", { willReadFrequently: true });

        const paper = drawParchment(W, H, { title, subtitle, clauses });


        // Signature on its own layer so it can be revealed left to right

        const signature = document.createElement("canvas");

        signature.width = W;
        signature.height = H;

        const sg = signature.getContext("2d");

        sg.font = `italic ${Math.round(W * 0.09)}px "Brush Script MT", "Segoe Script", "Lucida Handwriting", cursive`;
        sg.fillStyle = "#1b2a6b";
        sg.textBaseline = "alphabetic";

        const sigX = W * 0.45;
        const sigBase = H * 0.84;
        const sigWidth = Math.min(sg.measureText(signer).width + 10, W * 0.47);

        sg.fillText(signer, sigX, sigBase, W * 0.47);

        const sigTop = sigBase - W * 0.11;
        const sigHeight = W * 0.16;

        let inked = 0;

        const compose = (pen = false) => {

            g.clearRect(0, 0, W, H);
            g.drawImage(paper, 0, 0);

            const revealed = sigWidth * inked;

            if (revealed > 0)
                g.drawImage(signature, sigX, sigTop, revealed, sigHeight, sigX, sigTop, revealed, sigHeight);

            if (pen) {

                // A quill riding the end of the ink
                const nibX = sigX + revealed;
                const nibY = sigBase - W * 0.03 + Math.sin(inked * 40) * W * 0.02;

                g.strokeStyle = "#2b1a0a";
                g.lineWidth = 5;
                g.lineCap = "round";

                g.beginPath();
                g.moveTo(nibX, nibY);
                g.lineTo(nibX + W * 0.12, nibY - W * 0.2);
                g.stroke();

                g.fillStyle = "rgba(240, 240, 240, 0.9)";

                g.beginPath();
                g.ellipse(nibX + W * 0.14, nibY - W * 0.25, W * 0.03, W * 0.09, 0.55, 0, Math.PI * 2);
                g.fill();

            }

        };

        compose();

        animate(canvas, [
            { transform: "translateY(80vh) rotate(-8deg)" },
            { transform: "translateY(0) rotate(-2deg)" }
        ], { duration: 800, easing: "cubic-bezier(.2,.9,.3,1.1)" });


        const methods = {

            sign() {

                playLocalSound(signSound, volume);

                const started = performance.now();

                ctx.loop(now => {

                    inked = clamp((now - started) / signDuration);

                    compose(inked < 1);

                    return inked < 1;

                });

            },

            burn() {

                compose();

                playLocalSound(burnSound, volume);

                const base = g.getImageData(0, 0, W, H);
                const out = g.createImageData(W, H);

                const src = base.data;
                const dst = out.data;

                // Burns from the bottom-left corner, with ragged noise along the edge
                const coarse = smoothNoise(W, H, 60);
                const fine = smoothNoise(W, H, 14);

                const diagonal = Math.hypot(W, H);

                const field = new Float32Array(W * H);

                for (let y = 0; y < H; y++) {

                    for (let x = 0; x < W; x++) {

                        const distance = Math.hypot(x, H - y) / diagonal;

                        field[y * W + x] = distance * 0.55 + coarse(x, y) * 0.3 + fine(x, y) * 0.15;

                    }

                }

                canvas.classList.add("cfx-burning");

                const started = performance.now();

                ctx.loop(now => {

                    const p = clamp((now - started) / burnDuration);

                    const front = p * 1.08 - 0.03;

                    for (let i = 0, k = 0; i < field.length; i++, k += 4) {

                        const e = field[i] - front;

                        if (e < 0) {

                            dst[k + 3] = 0;

                        } else if (e < 0.012) {

                            // Glowing edge
                            dst[k] = 255;
                            dst[k + 1] = 110 + ((e / 0.012) * 120) | 0;
                            dst[k + 2] = 30;
                            dst[k + 3] = 255;

                        } else if (e < 0.05) {

                            // Charred band fading back to paper
                            const s = (e - 0.012) / 0.038;

                            dst[k] = src[k] * s + 28 * (1 - s);
                            dst[k + 1] = src[k + 1] * s + 16 * (1 - s);
                            dst[k + 2] = src[k + 2] * s + 8 * (1 - s);
                            dst[k + 3] = src[k + 3];

                        } else {

                            dst[k] = src[k];
                            dst[k + 1] = src[k + 1];
                            dst[k + 2] = src[k + 2];
                            dst[k + 3] = src[k + 3];

                        }

                    }

                    g.putImageData(out, 0, 0);

                    if (p < 1)
                        spawnEmbers(ctx, canvas, field, front, W, H);

                    if (p >= 1) {

                        canvas.remove();
                        return false;

                    }

                });

            }

        };

        return methods;

    }

});


function spawnEmbers(ctx, canvas, field, front, W, H) {

    const rect = canvas.getBoundingClientRect();

    for (let n = 0; n < 2; n++) {

        // Look for a spot near the burning edge
        let found = -1;

        for (let tries = 0; tries < 40; tries++) {

            const i = (Math.random() * field.length) | 0;

            if (Math.abs(field[i] - front) < 0.015) {

                found = i;
                break;

            }

        }

        if (found < 0)
            return;

        const x = rect.left + (found % W) / W * rect.width;
        const y = rect.top + ((found / W) | 0) / H * rect.height;

        const ember = el("span", "cfx-ember", ctx.el);

        ember.style.left = `${x}px`;
        ember.style.top = `${y}px`;

        ember.animate([
            { translate: "0 0", opacity: 1, scale: "1" },
            { translate: `${random(-40, 40)}px ${-random(80, 220)}px`, opacity: 0, scale: "0.3" }
        ], { duration: random(900, 1800), easing: "ease-out" })
            .finished.then(() => ember.remove(), () => ember.remove());

    }

}
