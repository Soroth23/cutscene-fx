// Custom pause screens: swap Foundry's "Game Paused" icon for an animation.
//
//   Cutscene.pause.set("brb", { sound, topJaw, bottomJaw, beAt, ..., dim: 0.5 });
//   Cutscene.pause.clear();                      // back to Foundry's icon
//   Cutscene.pause.register("mine", (parent, options) => ({ out(ms) {}, dispose() {} }));
//
// The choice is kept in a hidden world setting (nothing shows in Module Settings).
// Foundry sends a changed world setting to every client, and keeps it across
// reloads, so no socket is needed. Each client draws the screen when its game pauses.

import { playBrb } from "./effects/brb.js";

const MODULE = "cutscene-fx";

const KEY = "pauseScreen";

const BODY_CLASS = "cfx-pause-custom";

// name -> (parent, options) => { out(duration), dispose() }
const screens = new Map([
    ["brb", playBrb]
]);

let current = null;


const config = () => game.settings.get(MODULE, KEY);


// Call in the init hook
export function registerPauseSetting() {

    game.settings.register(MODULE, KEY, {
        scope: "world",
        config: false,
        type: Object,
        default: null,
        onChange: () => refresh()
    });

}


function show({ instant = false } = {}) {

    hide(0);

    const { name, options = {} } = config() ?? {};

    const play = screens.get(name);

    if (!play)
        return;

    const { dim = 0.5, ...rest } = options;

    const wrap = document.createElement("div");

    wrap.className = "cfx-pause-screen";

    wrap.style.setProperty("--pause-dim", dim);

    // Sit where Foundry's own pause icon sits, so windows stay on top of it
    const icon = document.getElementById("pause");

    if (icon?.parentElement) {

        icon.after(wrap);

        const z = getComputedStyle(icon).zIndex;

        if (z && z !== "auto")
            wrap.style.zIndex = z;

    } else {

        document.body.appendChild(wrap);

    }

    wrap.animate([{ opacity: 0 }, { opacity: 1 }], { duration: instant ? 0 : 300, fill: "forwards" });

    current = { wrap, screen: play(wrap, { ...rest, instant }) };

}


function hide(duration = 500) {

    const old = current;

    if (!old)
        return;

    current = null;

    const done = () => {

        old.screen?.dispose?.();
        old.wrap.remove();

    };

    if (duration <= 0)
        return done();

    old.screen?.out?.(duration);

    old.wrap.animate([{ opacity: 1 }, { opacity: 0 }], { duration, delay: duration * 0.4, fill: "forwards" })
        .finished.then(done, done);

}


function refresh() {

    const on = screens.has(config()?.name);

    document.body.classList.toggle(BODY_CLASS, on);

    // Quietly show the final pose: someone setting it, or a world loading paused, shouldn't play the clip at everyone
    if (on && game.paused)
        show({ instant: true });
    else
        hide(0);

}


// Call in the ready hook, after registerAPI
export function registerPauseScreen() {

    Cutscene.pause = {

        async set(name, options = {}) {

            if (!game.user.isGM)
                return ui.notifications.warn("Only the GM can change the pause screen.");

            if (!screens.has(name))
                return ui.notifications.error(`No pause screen called '${name}'.`);

            await game.settings.set(MODULE, KEY, { name, options });

        },

        async clear() {

            if (game.user.isGM)
                await game.settings.set(MODULE, KEY, null);

        },

        // Add your own: play(parent, options) draws into parent and returns { out(duration), dispose() }.
        // options.instant is true when it should skip straight to its final pose, silently.
        // Register it on every client (a module or world script), not from a one-off macro.
        register(name, play) {

            screens.set(name, play);

        }

    };

    Hooks.on("pauseGame", paused => {

        if (!screens.has(config()?.name))
            return;

        if (paused)
            show();
        else
            hide();

    });

    refresh();

}
