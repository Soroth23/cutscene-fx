// Show stage: a full-screen layer that hides the map. It holds a backdrop,
// a token in the middle, gameshow captions, music, and named effects (fx).
//
// Runs on every client. Nothing is written to the database.
// Whoever runs the macro is the only one whose clicks/keys advance captions.

import { getSocket } from "../../socket.js";


// Bottom to top. "cover" sits outside the shaker so screen shakes never show it moving.
const LAYERS = ["bg", "back", "token", "front", "text", "over"];

const ADVANCE_KEYS = ["ArrowRight", "PageDown", "Enter", " "];

const fxTypes = new Map();

let stage = null;

// Module level so music can outlive the stage (close({ keepMusic: true }))
let currentMusic = null;


/*  Helpers shared by the fx files  */

export const random = (min, max) => min + Math.random() * (max - min);

export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));


export function el(tag, className, parent) {

    const element = document.createElement(tag);

    if (className)
        element.className = className;

    parent?.appendChild(element);

    return element;

}


export function animate(element, keyframes, options = {}) {

    return element.animate(keyframes, { fill: "forwards", ...options });

}


export function isVideo(src) {

    return /\.(webm|mp4|ogv|m4v)$/i.test(src ?? "");

}


export function createMedia(src, className) {

    const media = el(isVideo(src) ? "video" : "img", className);

    if (media.tagName === "VIDEO") {

        media.autoplay = true;
        media.loop = true;
        media.muted = true;
        media.playsInline = true;

    }

    media.src = src;

    return media;

}


export function cssUrl(src) {

    return `url(${JSON.stringify(src)})`;

}


export function playLocalSound(src, volume = 0.8) {

    if (!src)
        return;

    // Local only: every client already runs this
    foundry.audio.AudioHelper.play({ src, volume, autoplay: true, loop: false }, false);

}


// A looping sound whose volume can change while it plays. Returns null without a src.

export function loopSound(src, volume = 0.5, context = null) {

    if (!src)
        return null;

    const sound = game.audio.create({
        src,
        context: context ?? game.audio.environment,
        singleton: false
    });

    const handle = {

        sound,

        stopped: false,

        setVolume(value) {

            if (sound.playing)
                sound.volume = value;

        },

        stop(fade = 300) {

            handle.stopped = true;

            if (sound.playing)
                sound.stop({ fade });

        }

    };

    sound.load()
        .then(() => {

            if (!handle.stopped)
                sound.play({ loop: true, volume });

        })
        .catch(error => console.warn("cutscene-fx | sound failed to load", src, error));

    return handle;

}


/*  Effect registry  */

// definition: { layer, durations: { start, method: ms | (options, ...args) => ms }, start(ctx, options) }
// start returns an object of methods that Cutscene.stage handles can call.

export function registerStageFx(name, definition) {

    fxTypes.set(name, definition);

}


export function stageFxDuration(name, method, options = {}, args = []) {

    const value = fxTypes.get(name)?.durations?.[method];

    return typeof value === "function" ? value(options, ...args) : (value ?? 0);

}


/*  Stage element  */

function ensureStage() {

    if (stage)
        return stage;

    const root = el("div", "cfx-stage");

    const shaker = el("div", "cfx-stage-shaker", root);

    const layers = {};

    for (const name of LAYERS)
        layers[name] = el("div", `cfx-stage-layer cfx-stage-${name}`, shaker);

    const cover = el("div", "cfx-stage-cover", root);

    document.body.appendChild(root);

    const st = {
        root, shaker, layers, cover,
        fx: new Map(),
        token: null,
        caption: null,
        advance: null,
        advanceResolve: null,
        closing: false,
        onKey: null
    };

    st.onKey = event => {

        if (!st.advance || !ADVANCE_KEYS.includes(event.key))
            return;

        const target = event.target;

        if (target?.closest?.("input, textarea, select, [contenteditable]"))
            return;

        // Capture phase on window, so Foundry's own keybinds (Space pauses) never see it
        event.preventDefault();
        event.stopPropagation();

        if (!event.repeat)
            st.advance();

    };

    window.addEventListener("keydown", st.onKey, true);

    root.addEventListener("click", () => st.advance?.());

    stage = st;

    return st;

}


function shakeStage(st, intensity = 15, duration = 400) {

    const frames = [];

    const count = Math.max(2, Math.round(duration / 40));

    for (let i = 0; i < count; i++) {

        const falloff = 1 - i / count;

        frames.push({
            transform: `translate(${random(-1, 1) * intensity * falloff}px, ${random(-1, 1) * intensity * falloff}px)`
        });

    }

    frames.push({ transform: "translate(0, 0)" });

    st.shaker.animate(frames, { duration });

}


function teardown(st) {

    if (stage === st)
        stage = null;

    for (const id of [...st.fx.keys()])
        stopFxIn(st, id, 0);

    window.removeEventListener("keydown", st.onKey, true);

    clearCaptionTimers(st.caption);

    st.advanceResolve?.();

    st.root.remove();

}


/*  Advancing (runs on the macro runner's client)  */

export function waitForAdvance(lineId = null) {

    const st = ensureStage();

    // Only one wait at a time; an older one is let go
    st.advanceResolve?.();

    return new Promise(resolve => {

        const done = () => {

            if (st.advanceResolve !== done)
                return;

            st.advance = null;
            st.advanceResolve = null;

            resolve();

        };

        st.advanceResolve = done;

        st.advance = () => {

            // First press while a line is still appearing just shows the rest of it
            if (lineId && st.caption?.lineId === lineId && st.caption.revealing) {

                getSocket().executeForEveryone("stage", "finishText", { lineId });

                return;

            }

            done();

        };

    });

}


export function cancelAdvance() {

    stage?.advanceResolve?.();

}


/*  Captions  */

const LETTER_STYLES = new Set(["shake", "bleed", "rainbow", "squiggle", "menace", "glitch"]);

const BLOCK_STYLES = new Set(["shake", "bleed", "rainbow"]);


function normalizePart(part) {

    return typeof part === "string" ? { text: part } : (part ?? {});

}


// Works out when each word or letter appears. Shared with the API so it can
// tell how long a line takes to show without building it.

export function planCaption(parts = [], speed = 90) {

    if (!Array.isArray(parts))
        parts = [parts];

    const plan = [];

    let time = 0;

    const starts = [];

    for (const [index, raw] of parts.map(normalizePart).entries()) {

        time += raw.pause ?? 0;

        // When this part begins to appear (used for cues)
        starts[index] = time;

        if (!raw.text)
            continue;

        const style = raw.style ?? "plain";

        const letters = LETTER_STYLES.has(style);

        const words = [];

        for (const chunk of raw.text.split(/(\s+)/)) {

            if (!chunk)
                continue;

            if (/^\s+$/.test(chunk)) {

                words.push({ space: chunk });
                continue;

            }

            if (letters) {

                const chars = Array.from(chunk).map(char => {

                    const at = time;

                    time += speed * 0.4;

                    return { char, at };

                });

                time += speed * 0.3;

                words.push({ chars });

            } else {

                words.push({ word: chunk, at: time });

                time += speed;

            }

        }

        plan.push({
            part: raw,
            style,
            letters,
            block: raw.block ?? BLOCK_STYLES.has(style),
            words
        });

    }

    return { plan, starts, total: time };

}


function buildCaption(parts, speed) {

    const { plan, total } = planCaption(parts, speed);

    const content = el("div", "cfx-caption-text");

    const units = [];

    let letterIndex = 0;

    let previousInline = false;

    for (const { part, style, letters, block, words } of plan) {

        // Inline parts are joined with a space, block parts sit on their own line
        if (!block && previousInline)
            content.appendChild(document.createTextNode(" "));

        previousInline = !block;

        const span = el(block ? "div" : "span", `cfx-t cfx-t-${style}`, content);

        if (part.color)
            span.style.color = part.color;

        if (part.size)
            span.style.fontSize = part.size;

        for (const entry of words) {

            if (entry.space) {

                span.appendChild(document.createTextNode(entry.space));
                continue;

            }

            const word = el("span", "cfx-w", span);

            if (!letters) {

                word.textContent = entry.word;

                word.classList.add("cfx-u");

                units.push({ element: word, at: entry.at });

                continue;

            }

            word.classList.add("cfx-lw");

            for (const { char, at } of entry.chars) {

                const letter = el("span", "cfx-l cfx-u", word);

                letter.textContent = char;

                letter.style.setProperty("--i", letterIndex++);
                letter.style.setProperty("--a", random(-1, 1).toFixed(2));
                letter.style.setProperty("--b", random(-1, 1).toFixed(2));

                if (style === "bleed" && Math.random() < 0.5) {

                    const drip = el("span", "cfx-drip", letter);

                    drip.style.setProperty("--x", `${random(15, 70)}%`);
                    drip.style.setProperty("--w", `${random(0.06, 0.13).toFixed(2)}em`);
                    drip.style.setProperty("--len", `${random(0.3, 1.4).toFixed(2)}em`);
                    drip.style.setProperty("--dur", `${random(1.5, 4).toFixed(2)}s`);
                    drip.style.setProperty("--delay", `${Math.round(at + random(200, 1600))}ms`);

                }

                units.push({ element: letter, at });

            }

        }

    }

    return { content, units, total };

}


function clearCaptionTimers(caption) {

    if (!caption)
        return;

    caption.timers.forEach(clearTimeout);

    caption.timers = [];

}


function removeCaption(st, fade = 250) {

    const caption = st.caption;

    if (!caption)
        return;

    st.caption = null;

    clearCaptionTimers(caption);

    if (fade <= 0) {

        caption.box.remove();
        return;

    }

    animate(caption.box, [{ opacity: 1 }, { opacity: 0 }], { duration: fade })
        .finished.then(() => caption.box.remove(), () => caption.box.remove());

}


/*  Token  */

const ENTER_DURATIONS = { none: 0, fade: 600, pop: 650, drop: 900, zoom: 800, cardFlip: 2000 };

export function tokenEnterDuration(enter) {

    return ENTER_DURATIONS[enter] ?? 0;

}


const TOKEN_ANIMS = {

    jolt: {
        frames: [
            { transform: "none" },
            { transform: "translate(-4%, 1%) rotate(-5deg)" },
            { transform: "none" }
        ],
        duration: 280
    },

    hop: {
        frames: [
            { transform: "none", easing: "ease-out" },
            { transform: "translateY(-14%)", easing: "ease-in" },
            { transform: "none" }
        ],
        duration: 500
    },

    wobble: {
        frames: [
            { transform: "rotate(0)" },
            { transform: "rotate(-8deg)" },
            { transform: "rotate(7deg)" },
            { transform: "rotate(-5deg)" },
            { transform: "rotate(3deg)" },
            { transform: "rotate(0)" }
        ],
        duration: 1000
    },

    spin: {
        frames: [{ transform: "rotate(0)" }, { transform: "rotate(360deg)" }],
        duration: 800,
        easing: "ease-in-out"
    },

    shake: {
        frames: () => {
            const frames = [];
            for (let i = 0; i < 12; i++)
                frames.push({ transform: `translate(${random(-3, 3)}%, ${random(-2, 2)}%)` });
            frames.push({ transform: "none" });
            return frames;
        },
        duration: 500
    },

    out: {
        frames: [
            { opacity: 1, transform: "scale(1)" },
            { opacity: 0, transform: "scale(0.7)" }
        ],
        duration: 600,
        easing: "ease-in",
        fill: "forwards",
        composite: "replace"
    }

};

export const TOKEN_ANIM_DURATIONS = Object.fromEntries(
    Object.entries(TOKEN_ANIMS).map(([name, anim]) => [name, anim.duration])
);


function cardCorner(card, corner, size) {

    const element = el("div", `cfx-card-corner cfx-${corner}`);

    const suit = card.suit ?? "♠";

    if (suit === "♥" || suit === "♦")
        element.classList.add("cfx-red");

    element.style.fontSize = `${Math.round(size * 0.085)}px`;

    element.innerHTML = "<div></div><div></div>";

    element.children[0].textContent = card.rank ?? "A";
    element.children[1].textContent = suit;

    return element;

}


function removeToken(st) {

    if (!st.token)
        return;

    st.token.wrap.remove();
    st.token.extras.forEach(extra => extra.remove());

    st.token = null;

}


function playCardFlip(st, y) {

    const { motion, card, size } = st.token;

    const cardW = size * 0.72;

    const deck = el("div", "cfx-deck", st.layers.token);

    deck.style.width = `${cardW * 0.4}px`;
    deck.style.height = `${size * 0.4}px`;

    for (let i = 0; i < 6; i++) {

        const back = el("div", "cfx-deck-card cfx-card-pattern", deck);

        back.style.translate = `${i * -1.5}px ${i * -2}px`;

    }

    st.token.extras.push(deck);

    // How far the deck's centre is below the token's centre
    const deckCentre = window.innerHeight * 0.97 - size * 0.2;
    const dy = deckCentre - window.innerHeight * y / 100;

    animate(deck, [{ translate: "-50% 160%" }, { translate: "-50% 0" }], { duration: 350, easing: "ease-out" });

    animate(motion, [
        { transform: `translate(0, ${dy + size}px) scale(0.4)` },
        { transform: `translate(0, ${dy}px) scale(0.4)`, offset: 0.27, easing: "ease-out" },
        { transform: `translate(0, ${dy - size * 0.35}px) scale(0.45) rotate(-8deg)`, offset: 0.54, easing: "ease-in-out" },
        { transform: "translate(0, 0) scale(1) rotate(0deg)" }
    ], { duration: 1300 });

    card.style.transform = "rotateY(180deg)";

    animate(card, [
        { transform: "rotateY(180deg) scale(1)" },
        { transform: "rotateY(90deg) scale(1.08)" },
        { transform: "rotateY(0deg) scale(1)" }
    ], { duration: 600, delay: 1300, easing: "ease-in-out", fill: "both" });

    animate(deck, [{ translate: "-50% 0" }, { translate: "-50% 160%" }], { duration: 400, delay: 1500, easing: "ease-in", fill: "both" })
        .finished.then(() => deck.remove(), () => {});

}


function playEnter(st, enter, y) {

    const { motion, plate, card } = st.token;

    if (enter === "cardFlip" && !card)
        enter = "pop";

    switch (enter) {

        case "fade":
            animate(motion, [{ opacity: 0 }, { opacity: 1 }], { duration: 600 });
            break;

        case "pop":
            animate(motion, [
                { transform: "scale(0)", opacity: 0 },
                { transform: "scale(1.12)", opacity: 1, offset: 0.7 },
                { transform: "scale(1)", opacity: 1 }
            ], { duration: 650, easing: "ease-out" });
            break;

        case "drop":
            animate(motion, [
                { transform: "translateY(-110vh)", easing: "ease-in" },
                { transform: "translateY(0)", offset: 0.6, easing: "ease-out" },
                { transform: "translateY(-8%)", offset: 0.8, easing: "ease-in" },
                { transform: "translateY(0)" }
            ], { duration: 900 });
            break;

        case "zoom":
            animate(motion, [
                { transform: "scale(4)", opacity: 0, filter: "blur(10px)" },
                { transform: "scale(1)", opacity: 1, filter: "blur(0)" }
            ], { duration: 800, easing: "cubic-bezier(.2,.8,.3,1)" });
            break;

        case "cardFlip":
            playCardFlip(st, y);
            break;

    }

    if (plate) {

        animate(plate, [
            { opacity: 0, translate: "-50% 14px" },
            { opacity: 1, translate: "-50% 0" }
        ], { duration: 500, delay: Math.max(0, tokenEnterDuration(enter) - 150), easing: "ease-out", fill: "both" });

    }

}


/*  Fx  */

function makeContext(st, container) {

    const timers = new Set();
    const frames = new Set();
    const cleanups = [];

    let alive = true;

    const ctx = {

        el: container,

        stage: st,

        get alive() {
            return alive;
        },

        token: () => st.token,

        // Where the token is on screen. Falls back to the middle of the screen.
        tokenRect() {

            const body = st.token?.body;

            if (body)
                return body.getBoundingClientRect();

            const size = Math.min(window.innerHeight * 0.4, 400);

            const left = window.innerWidth / 2 - size / 2;
            const top = window.innerHeight * 0.5 - size / 2;

            return { left, top, width: size, height: size, right: left + size, bottom: top + size };

        },

        later(ms, fn) {

            const timer = setTimeout(() => {

                timers.delete(timer);

                if (alive)
                    fn();

            }, ms);

            timers.add(timer);

        },

        // fn(now, dt) runs every frame until it returns false or the fx stops
        loop(fn) {

            let last = performance.now();

            const handle = { id: 0 };

            const step = now => {

                frames.delete(handle);

                if (!alive)
                    return;

                const dt = Math.min(64, now - last);

                last = now;

                if (fn(now, dt) === false)
                    return;

                handle.id = requestAnimationFrame(step);

                frames.add(handle);

            };

            handle.id = requestAnimationFrame(step);

            frames.add(handle);

        },

        // A full-screen canvas inside this fx. size() is in CSS pixels.
        canvas({ dprCap = 2, className = "cfx-fx-canvas" } = {}) {

            const canvas = el("canvas", className, container);

            const g = canvas.getContext("2d");

            let w = 0;
            let h = 0;

            const resize = () => {

                const dpr = Math.min(window.devicePixelRatio || 1, dprCap);

                w = window.innerWidth;
                h = window.innerHeight;

                canvas.width = Math.round(w * dpr);
                canvas.height = Math.round(h * dpr);

                g.setTransform(dpr, 0, 0, dpr, 0, 0);

            };

            resize();

            ctx.onResize(resize);

            return { canvas, g, size: () => ({ w, h }) };

        },

        onResize(fn) {

            window.addEventListener("resize", fn);

            cleanups.push(() => window.removeEventListener("resize", fn));

        },

        onDispose(fn) {

            cleanups.push(fn);

        },

        sound: playLocalSound,

        shake: (intensity, duration) => shakeStage(st, intensity, duration),

        flash(color = "#fff", duration = 450, peak = 1) {

            const flash = el("div", "cfx-fx-flash", st.layers.over);

            flash.style.background = color;

            flash.animate(
                [{ opacity: 0 }, { opacity: peak, offset: 0.15 }, { opacity: 0 }],
                { duration, easing: "ease-out" }
            ).finished.then(() => flash.remove(), () => flash.remove());

        },

        dispose() {

            if (!alive)
                return;

            alive = false;

            timers.forEach(clearTimeout);
            frames.forEach(handle => cancelAnimationFrame(handle.id));

            for (const fn of cleanups) {

                try {
                    fn();
                } catch (error) {
                    console.error("cutscene-fx | stage fx cleanup", error);
                }

            }

            container.remove();

        }

    };

    return ctx;

}


function stopFxIn(st, id, fade = 0) {

    const fx = st.fx.get(id);

    if (!fx)
        return;

    st.fx.delete(id);

    if (fade <= 0) {

        fx.ctx.dispose();
        return;

    }

    animate(fx.container, [{ opacity: 1 }, { opacity: 0 }], { duration: fade })
        .finished.then(() => fx.ctx.dispose(), () => fx.ctx.dispose());

}


/*  Music  */

function stopMusicNow(fade = 1500) {

    const sound = currentMusic;

    currentMusic = null;

    if (sound?.playing)
        sound.stop({ fade });

}


async function startMusic({ src, volume = 0.5, loop = false, fadeIn = 0, crossfade = 1500 }) {

    stopMusicNow(crossfade);

    if (!src)
        return;

    const sound = game.audio.create({ src, context: game.audio.music, singleton: false });

    currentMusic = sound;

    try {

        await sound.load();

    } catch (error) {

        console.warn("cutscene-fx | music failed to load", src, error);
        return;

    }

    // Something else started or stopped the music while this loaded
    if (currentMusic !== sound)
        return;

    sound.play({ volume, loop, fade: fadeIn });

}


/*  Commands  */

const commands = {

    open({ fadeIn = 0, sound = null, volume = 0.8 } = {}) {

        const st = ensureStage();

        st.closing = false;

        st.root.getAnimations().forEach(animation => animation.cancel());

        if (fadeIn > 0)
            animate(st.root, [{ opacity: 0 }, { opacity: 1 }], { duration: fadeIn });

        playLocalSound(sound, volume);

    },


    close({ duration = 1500, keepMusic = false } = {}) {

        const st = stage;

        if (!st || st.closing)
            return;

        st.closing = true;

        if (!keepMusic)
            stopMusicNow(duration);

        st.advanceResolve?.();

        st.root.style.pointerEvents = "none";

        animate(st.root, [{ opacity: 1 }, { opacity: 0 }], { duration, easing: "ease-in-out" })
            .finished.then(() => teardown(st), () => teardown(st));

    },


    reset() {

        const st = stage;

        if (!st)
            return;

        for (const id of [...st.fx.keys()])
            stopFxIn(st, id, 0);

        removeToken(st);

        removeCaption(st, 0);

        st.layers.bg.replaceChildren();

        st.shaker.getAnimations().forEach(animation => animation.cancel());

    },


    background({ color = null, css = null, image = null, duration = 0 } = {}) {

        const st = ensureStage();

        const fill = el("div", "cfx-stage-bgfill");

        fill.style.background = css ?? color ?? "#000";

        if (image) {

            fill.style.backgroundImage = cssUrl(image);
            fill.style.backgroundSize = "cover";
            fill.style.backgroundPosition = "center";

        }

        const old = [...st.layers.bg.children];

        st.layers.bg.appendChild(fill);

        if (duration > 0) {

            animate(fill, [{ opacity: 0 }, { opacity: 1 }], { duration })
                .finished.then(() => old.forEach(element => element.remove()), () => {});

        } else {

            old.forEach(element => element.remove());

        }

    },


    token({ image, name = "", size = null, frame = "none", enter = "pop", showName = true, y = 50, card = {} } = {}) {

        const st = ensureStage();

        removeToken(st);

        if (!image)
            return;

        const px = size ?? Math.round(Math.min(window.innerHeight * 0.38, 420));

        const wrap = el("div", "cfx-stage-token", st.layers.token);

        wrap.style.top = `${y}%`;

        const motion = el("div", "cfx-stage-token-motion", wrap);

        el("div", "cfx-stage-token-glow", motion);

        const body = el("div", "cfx-stage-token-body", motion);

        let cardElement = null;

        if (frame === "card") {

            wrap.style.width = `${px * 0.72}px`;
            wrap.style.height = `${px}px`;

            cardElement = el("div", "cfx-card", body);

            const front = el("div", "cfx-card-face cfx-card-front", cardElement);

            front.append(
                cardCorner(card, "tl", px),
                createMedia(image, "cfx-card-art"),
                cardCorner(card, "br", px)
            );

            el("div", "cfx-card-face cfx-card-back cfx-card-pattern", cardElement);

        } else {

            wrap.style.width = `${px}px`;
            wrap.style.height = `${px}px`;

            body.appendChild(createMedia(image, `cfx-stage-token-media cfx-frame-${frame}`));

        }

        let plate = null;

        if (showName && name) {

            plate = el("div", "cfx-stage-nameplate", wrap);

            plate.textContent = name;

        }

        st.token = { wrap, motion, body, card: cardElement, plate, size: px, extras: [] };

        playEnter(st, enter, y);

    },


    tokenAnim({ name } = {}) {

        const motion = stage?.token?.motion;

        const anim = TOKEN_ANIMS[name];

        if (!motion || !anim)
            return;

        const frames = typeof anim.frames === "function" ? anim.frames() : anim.frames;

        motion.animate(frames, {
            duration: anim.duration,
            easing: anim.easing ?? "ease-in-out",
            fill: anim.fill ?? "none",
            // Adds on top of the entrance pose instead of snapping back from it
            composite: anim.composite ?? "add"
        });

    },


    text({ lineId, parts = [], position = "bottom", speed = 90, box = true, size = null } = {}) {

        const st = ensureStage();

        const old = st.caption;

        let boxElement = old?.box;

        clearCaptionTimers(old);

        if (!boxElement || old.position !== position) {

            removeCaption(st);

            boxElement = el("div", `cfx-stage-caption cfx-pos-${position}`, st.layers.text);

            animate(boxElement, [
                { opacity: 0, translate: "0 24px" },
                { opacity: 1, translate: "0 0" }
            ], { duration: 350, easing: "ease-out" });

        }

        boxElement.classList.toggle("cfx-nobox", !box);

        boxElement.style.fontSize = size ?? "";

        const { content, units, total } = buildCaption(parts, speed);

        boxElement.replaceChildren(content);

        const caption = { lineId, box: boxElement, position, units, timers: [], revealing: true };

        st.caption = caption;

        for (const unit of units)
            caption.timers.push(setTimeout(() => unit.element.classList.add("on"), unit.at));

        caption.timers.push(setTimeout(() => caption.revealing = false, total + 50));

    },


    finishText({ lineId } = {}) {

        const caption = stage?.caption;

        if (!caption || caption.lineId !== lineId)
            return;

        clearCaptionTimers(caption);

        caption.units.forEach(unit => unit.element.classList.add("on"));

        caption.revealing = false;

    },


    clearText({ fade = 250 } = {}) {

        if (stage)
            removeCaption(stage, fade);

    },


    cover({ color = "#000", duration = 600 } = {}) {

        const st = ensureStage();

        st.cover.style.background = color;

        st.cover.getAnimations().forEach(animation => animation.cancel());

        if (duration <= 0)
            st.cover.style.opacity = "1";
        else
            animate(st.cover, [{ opacity: getComputedStyle(st.cover).opacity }, { opacity: 1 }], { duration });

    },


    uncover({ duration = 600 } = {}) {

        const st = stage;

        if (!st)
            return;

        const from = getComputedStyle(st.cover).opacity;

        st.cover.getAnimations().forEach(animation => animation.cancel());

        st.cover.style.opacity = "0";

        if (duration > 0)
            animate(st.cover, [{ opacity: from }, { opacity: 0 }], { duration });

    },


    shake({ intensity = 15, duration = 400 } = {}) {

        if (stage)
            shakeStage(stage, intensity, duration);

    },


    fx({ id, name, options = {} } = {}) {

        const definition = fxTypes.get(name);

        if (!definition) {

            console.warn(`cutscene-fx | unknown stage fx '${name}'`);
            return;

        }

        const st = ensureStage();

        stopFxIn(st, id, 0);

        const container = el("div", `cfx-fx cfx-fx-${name}`, st.layers[definition.layer ?? "front"]);

        const ctx = makeContext(st, container);

        let methods = {};

        try {

            methods = definition.start(ctx, options) ?? {};

        } catch (error) {

            console.error(`cutscene-fx | stage fx '${name}' failed to start`, error);

        }

        st.fx.set(id, { name, ctx, methods, container });

    },


    fxCall({ id, method, args = [] } = {}) {

        const fn = stage?.fx.get(id)?.methods[method];

        if (typeof fn !== "function") {

            console.warn(`cutscene-fx | stage fx has no method '${method}'`);
            return;

        }

        try {
            fn(...args);
        } catch (error) {
            console.error(`cutscene-fx | stage fx method '${method}' failed`, error);
        }

    },


    fxStop({ id, fade = 0 } = {}) {

        if (stage)
            stopFxIn(stage, id, fade);

    },


    sound({ src, volume = 0.8 } = {}) {

        playLocalSound(src, volume);

    },


    music(options = {}) {

        startMusic(options);

    },


    stopMusic({ fade = 1500 } = {}) {

        stopMusicNow(fade);

    },


    preload({ images = [], sounds = [] } = {}) {

        for (const src of images) {

            if (isVideo(src))
                continue;

            const img = new Image();

            img.src = src;

        }

        for (const src of sounds)
            foundry.audio.AudioHelper.preloadSound?.(src)?.catch?.(() => {});

    }

};


export function localStage(command, payload = {}) {

    const fn = commands[command];

    if (!fn) {

        console.warn(`cutscene-fx | unknown stage command '${command}'`);
        return;

    }

    try {

        fn(payload);

    } catch (error) {

        console.error(`cutscene-fx | stage '${command}' failed`, error);

    }

}
