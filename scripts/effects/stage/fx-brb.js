// "We'll Be Right Back!" on the show stage. Options: see BRB_DEFAULTS in ../brb.js.
//
//   const brb = Cutscene.stage.fx("brb", { sound, topJaw, bottomJaw, beAt, rightAt, backAt, chompAt });
//   await brb.finished;
//   await brb.call("out");

import { registerStageFx } from "./core.js";
import { playBrb, brbLength } from "../brb.js";


registerStageFx("brb", {

    layer: "front",

    durations: {
        start: options => brbLength(options),
        out: (options, duration = 600) => duration
    },

    start(ctx, options = {}) {

        const brb = playBrb(ctx.el, options);

        ctx.onDispose(() => brb.dispose());

        return {
            out: (duration = 600) => brb.out(duration)
        };

    }

});
