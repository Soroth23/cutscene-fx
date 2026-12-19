// Loads the stage and registers every stage fx. Add new fx files here.

import "./fx-show.js";
import "./fx-liquid.js";
import "./fx-static.js";
import "./fx-paper.js";
import "./fx-runes.js";
import "./fx-cards.js";
import "./fx-hits.js";
import "./fx-brb.js";

export {
    localStage,
    waitForAdvance,
    cancelAdvance,
    planCaption,
    registerStageFx,
    stageFxDuration,
    tokenEnterDuration,
    TOKEN_ANIM_DURATIONS
} from "./core.js";
