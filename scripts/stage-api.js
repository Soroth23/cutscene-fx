// Cutscene.stage: drive the show stage from a macro.
//
//   const S = Cutscene.stage;
//   await S.open({ sound: "snap.ogg" });
//   await S.token({ token: "Bob" });
//   await S.say(["Hello", { text: "folks!", style: "shake" }]);   // waits for you to click / press →
//   const fill = S.fx("liquidFill", { color: "#e0a21a" });
//   await fill.finished;
//   await S.close();
//
// Everything is broadcast to all clients. Only the client running the macro
// can advance captions (click the screen, or →, PageDown, Enter, Space).

import { getSocket } from "./socket.js";
import { resolveTokens } from "./effects/tokens.js";
import {
    waitForAdvance,
    cancelAdvance,
    planCaption,
    stageFxDuration,
    tokenEnterDuration,
    TOKEN_ANIM_DURATIONS
} from "./effects/stage/index.js";

const wait = ms => new Promise(resolve => setTimeout(resolve, Math.max(0, ms)));

// Set by Cutscene.stage.abort(). A running show macro hits this on its next
// call and stops, instead of popping the stage back up.
let aborted = false;

const send = (command, payload = {}) => {

    if (aborted)
        throw new Error("cutscene-fx | the show was stopped");

    return getSocket().executeForEveryone("stage", command, payload);

};


export function registerStageAPI() {

    const S = {};

    globalThis.Cutscene.stage = S;

    S.wait = wait;


    // Emergency stop: closes the stage for everyone, stops the music, and makes
    // the macro that's running the show stop at its next step.
    // Put `Cutscene.stage.abort()` in a hotbar macro; the number keys still work over the stage.
    S.abort = async () => {

        await send("close", { duration: 300 });

        aborted = true;

        cancelAdvance();

    };


    // Black out the screen (instantly unless fadeIn is given), optionally with a sound
    S.open = async (options = {}) => {

        aborted = false;

        await send("open", options);

        await wait(options.fadeIn ?? 0);

    };

    // Fade the whole stage away, revealing the map. Stops the music unless keepMusic.
    S.close = async (options = {}) => {

        await send("close", options);

        await wait(options.duration ?? 1500);

    };

    // Clear every fx, the token, caption and backdrop. Do it under S.cover().
    S.reset = () => send("reset");

    // { color } | { css } | { image } | a CSS background string
    S.background = async (options = {}) => {

        if (typeof options === "string")
            options = { css: options };

        await send("background", options);

        await wait(options.duration ?? 0);

    };


    /*  Token  */

    // Image and name for a token on the current scene (by name or id)
    S.tokenInfo = ref => {

        const placeable = resolveTokens([ref])[0];

        if (!placeable) {

            ui.notifications.warn(`Token '${ref}' not found on this scene.`);

            return null;

        }

        return { image: placeable.document.texture.src, name: placeable.document.name };

    };

    // token: name or id on the current scene (or pass image + name yourself)
    // frame: "none" | "circle" | "card"     card: { rank: "K", suit: "♦" }
    // enter: "pop" | "drop" | "fade" | "zoom" | "cardFlip" | "none"
    // Other options: size (px), y (% from top, default 50 = dead centre), showName
    S.token = async ({ token = null, image = null, name = null, ...options } = {}) => {

        const info = token && !image ? S.tokenInfo(token) : null;

        const src = image ?? info?.image;

        if (!src)
            return;

        await send("token", { ...options, image: src, name: name ?? info?.name ?? "" });

        await wait(tokenEnterDuration(options.enter ?? "pop"));

    };

    // "jolt" | "hop" | "wobble" | "spin" | "shake" | "out"
    S.tokenAnim = async name => {

        await send("tokenAnim", { name });

        await wait(TOKEN_ANIM_DURATIONS[name] ?? 0);

    };


    /*  Captions  */

    // parts: a string, or an array of strings and { text, style, pause, size, color, block }
    // styles: plain, small, big, emph, menace, shake, bleed, rainbow, squiggle, glitch
    // options: position ("bottom" | "center" | "top"), speed (ms per word), box (false = no panel),
    //          auto (ms after it finishes appearing to move on by itself),
    //          cues ({ partIndex: fn } runs fn as that part starts to appear)
    S.say = async (parts, { auto = null, cues = {}, ...options } = {}) => {

        if (!Array.isArray(parts))
            parts = [parts];

        const lineId = foundry.utils.randomID();

        const { starts, total } = planCaption(parts, options.speed ?? 90);

        await send("text", { ...options, parts, lineId });

        for (const [index, fn] of Object.entries(cues)) {

            setTimeout(() => {

                try {
                    fn();
                } catch (error) {
                    console.error("cutscene-fx | caption cue failed", error);
                }

            }, starts[index] ?? 0);

        }

        const advanced = waitForAdvance(lineId);

        if (auto === null) {

            await advanced;
            return;

        }

        await Promise.race([advanced, wait(total + auto)]);

        cancelAdvance();

    };

    // Wait for a click / key without showing a line
    S.waitForAdvance = () => waitForAdvance(null);

    S.clearText = (options = {}) => send("clearText", options);


    /*  Covering between segments  */

    S.cover = async ({ color = "#000", duration = 600 } = {}) => {

        await send("cover", { color, duration });

        await wait(duration);

    };

    S.uncover = async ({ duration = 600 } = {}) => {

        await send("uncover", { duration });

        await wait(duration);

    };

    S.shake = (intensity = 15, duration = 400) => send("shake", { intensity, duration });


    /*  Sound  */

    S.sound = (src, volume = 0.8) => src ? send("sound", { src, volume }) : Promise.resolve();

    // { src, volume, loop, fadeIn, crossfade }. Plays on Foundry's music channel.
    S.music = (options = {}) => options.src ? send("music", options) : Promise.resolve();

    S.stopMusic = ({ fade = 1500 } = {}) => send("stopMusic", { fade });

    // Not guarded by abort, so a show macro can preload before it opens the stage
    S.preload = ({ images = [], sounds = [] } = {}) => getSocket().executeForEveryone("stage", "preload", {
        images: images.filter(Boolean),
        sounds: sounds.filter(Boolean)
    });


    /*  Effects  */

    // Starts a named fx and returns a handle right away:
    //   await handle.finished            waits out the fx's own intro / fill / ramp
    //   await handle.call("method", ...) runs one of its methods and waits for it
    //   await handle.stop({ fade })
    S.fx = (name, options = {}) => {

        const id = options.id ?? foundry.utils.randomID();

        const sent = send("fx", { id, name, options });

        return {

            id,

            name,

            finished: sent.then(() => wait(stageFxDuration(name, "start", options))),

            async call(method, ...args) {

                await sent;

                await send("fxCall", { id, method, args });

                await wait(stageFxDuration(name, method, options, args));

            },

            async stop({ fade = 0 } = {}) {

                await sent;

                await send("fxStop", { id, fade });

                await wait(fade);

            }

        };

    };

}
