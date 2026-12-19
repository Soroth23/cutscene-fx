// "We'll Be Right Back!": BE slides in from the left, RIGHT from the right,
// BACK rushes up from far away, then two jaws slam shut on the words.
//
// Shared by the stage fx "brb" (macros) and the pause screen. Local only:
// whoever calls playBrb draws it on their own screen.
//
// Every *At time is in ms from the moment the voice clip starts playing,
// so the words land on the syllables. chompAt is when the jaws meet.

import { el, animate, random, createMedia } from "./stage/core.js";


export const BRB_DEFAULTS = {

    sound: "",              // the voice clip
    volume: 0.8,
    chompSound: "",         // optional extra sound when the jaws meet

    topJaw: "",
    bottomJaw: "",

    words: ["Be", "Right", "Back!"],

    beAt: 900,
    rightAt: 1200,
    backAt: 1500,
    chompAt: 2100,

    jawTravel: 350,         // ms the jaws take to slam in from off screen
    chomps: 1,              // more than 1: they open and bite again
    chompGap: 380,          // ms between bites

    size: 1,                // scales the words and the jaws together
    jawWidth: 1.2,          // jaw width as a share of the words' width (1 = exactly as wide as BE RIGHT BACK!)
    bite: 0.08,             // how far past the centre line each jaw closes, as a share of its own height
    color: null,            // word colour (CSS); null keeps the gold

    instant: false          // skip the voice and snap straight into the final pose
};


// How long it runs, from the voice starting to the last bite settling
export function brbLength(options = {}) {

    const o = { ...BRB_DEFAULTS, ...options };

    if (o.instant)
        return o.jawTravel + 400;

    return o.chompAt + Math.max(0, o.chomps - 1) * (o.chompGap + REBOUND) + 400;

}


// ms a bite's rebound takes before the jaws can open again
const REBOUND = 220;


const wait = ms => new Promise(resolve => setTimeout(resolve, ms));


// Resolves once the clip is playing, or after a short timeout so a slow or
// broken file never holds the visuals back.
function startVoice(src, volume, onSound) {

    if (!src)
        return Promise.resolve();

    const playing = Promise.resolve()
        .then(() => foundry.audio.AudioHelper.play({ src, volume, autoplay: true, loop: false }, false))
        .then(sound => onSound(sound))
        .catch(error => console.warn("cutscene-fx | brb sound failed", src, error));

    return Promise.race([playing, wait(1500)]);

}


export function playBrb(parent, options = {}) {

    const o = { ...BRB_DEFAULTS, ...options };

    const timers = new Set();

    let alive = true;

    let voice = null;

    const later = (ms, fn) => {

        const timer = setTimeout(() => {

            timers.delete(timer);

            if (alive)
                fn();

        }, Math.max(0, ms));

        timers.add(timer);

    };


    /*  Build  */

    const root = el("div", "cfx-brb", parent);

    root.style.setProperty("--brb-size", o.size);
    root.style.setProperty("--brb-jaw-width", `${o.jawWidth * 100}%`);
    root.style.setProperty("--brb-bite", `${o.bite * 100}%`);

    if (o.color)
        root.style.setProperty("--brb-color", o.color);

    // The mouth shrink-wraps the words, so the jaws are sized and placed against them
    const mouth = el("div", "cfx-brb-mouth", root);

    const row = el("div", "cfx-brb-words", mouth);

    const [be, right, back] = o.words.map(text => {

        const word = el("span", "cfx-brb-word", row);

        word.textContent = text;

        return word;

    });

    const makeJaw = (src, side) => {

        if (!src)
            return null;

        const jaw = createMedia(src, `cfx-brb-jaw cfx-brb-jaw-${side}`);

        mouth.appendChild(jaw);

        return jaw;

    };

    // Jaws sit above the words so the teeth overlap them
    const top = makeJaw(o.topJaw, "top");
    const bottom = makeJaw(o.bottomJaw, "bottom");


    /*  Moves  */

    const slideIn = (word, from) => {

        if (!word)
            return;

        animate(word, [
            { opacity: 1, transform: `translateX(${from * 100}vw)` },
            { opacity: 1, transform: `translateX(${from * -8}%)`, offset: 0.75 },
            { opacity: 1, transform: "translateX(0)" }
        ], { duration: 420, easing: "cubic-bezier(.2,.8,.3,1)" });

    };

    const rushIn = word => {

        if (!word)
            return;

        animate(word, [
            { opacity: 0, transform: "scale(0.03)", filter: "blur(6px)" },
            { opacity: 1, transform: "scale(1.3)", filter: "blur(0px)", offset: 0.7 },
            { opacity: 1, transform: "scale(1)", filter: "blur(0px)" }
        ], { duration: 420, easing: "cubic-bezier(.6,0,.8,.6)" });

        later(300, () => shake(8, 220));

    };

    const jawsIn = travel => {

        for (const [jaw, dir] of [[top, -1], [bottom, 1]]) {

            if (!jaw)
                continue;

            animate(jaw, [
                { opacity: 1, transform: `translateY(${dir * 110}vh)` },
                { opacity: 1, transform: "translateY(0)" }
            ], { duration: travel, easing: "cubic-bezier(.55,0,1,.45)" });

        }

    };

    // The jaws meet: rebound, squash the words, shake
    const impact = () => {

        for (const [jaw, dir] of [[top, -1], [bottom, 1]]) {

            jaw?.animate([
                { transform: "translateY(0)" },
                { transform: `translateY(${dir * 6}%)` },
                { transform: "translateY(0)" }
            ], { duration: REBOUND, easing: "ease-out" });

        }

        animate(row, [
            { scale: "1.12 0.62", offset: 0.3 },
            { scale: "1 0.85" }
        ], { duration: 320, easing: "ease-out" });

        shake(18, 380);

        if (o.chompSound && !o.instant)
            foundry.audio.AudioHelper.play({ src: o.chompSound, volume: o.volume, autoplay: true, loop: false }, false);

    };

    // Opens a little and bites again
    const rebite = () => {

        for (const [jaw, dir] of [[top, -1], [bottom, 1]]) {

            jaw?.animate([
                { transform: "translateY(0)", easing: "ease-out" },
                { transform: `translateY(${dir * 30}%)`, offset: 0.55, easing: "cubic-bezier(.55,0,1,.45)" },
                { transform: "translateY(0)" }
            ], { duration: o.chompGap });

        }

        later(o.chompGap, impact);

    };

    const shake = (intensity, duration) => {

        const frames = [];

        const count = Math.max(2, Math.round(duration / 40));

        for (let i = 0; i < count; i++) {

            const falloff = 1 - i / count;

            frames.push({ translate: `${random(-1, 1) * intensity * falloff}px ${random(-1, 1) * intensity * falloff}px` });

        }

        frames.push({ translate: "0 0" });

        root.animate(frames, { duration });

    };


    /*  Timeline  */

    const run = () => {

        if (!alive)
            return;

        const travel = o.instant ? Math.min(o.jawTravel, 250) : o.jawTravel;

        const t = o.instant
            ? { be: 0, right: 0, back: 0, chomp: travel }
            : { be: o.beAt, right: o.rightAt, back: o.backAt, chomp: o.chompAt };

        later(t.be, () => slideIn(be, -1));
        later(t.right, () => slideIn(right, 1));
        later(t.back, () => rushIn(back));

        later(t.chomp - travel, () => jawsIn(travel));
        later(t.chomp, impact);

        if (!o.instant) {

            // Let each bite's rebound play out before the next one opens
            for (let i = 1; i < o.chomps; i++)
                later(t.chomp + i * REBOUND + (i - 1) * o.chompGap, rebite);

        }

    };

    if (o.instant)
        run();
    else
        startVoice(o.sound, o.volume, sound => {

            if (alive)
                voice = sound;
            else
                sound?.stop?.();

        }).then(run);


    return {

        // Jaws pull back off screen, the words blow away
        out(duration = 600) {

            for (const [jaw, dir] of [[top, -1], [bottom, 1]])
                jaw && animate(jaw, [{ transform: `translateY(${dir * 110}vh)` }], { duration, easing: "ease-in" });

            animate(row, [{ opacity: 0, scale: "1.3 1.3" }], { duration, easing: "ease-in" });

            if (voice?.playing)
                voice.stop({ fade: duration });

        },

        dispose() {

            if (!alive)
                return;

            alive = false;

            timers.forEach(clearTimeout);

            if (voice?.playing)
                voice.stop();

            root.remove();

        }

    };

}
