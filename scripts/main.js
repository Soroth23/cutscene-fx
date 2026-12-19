import { registerAPI } from "./api.js";
import { registerSocket } from "./socket.js";
import { registerPauseSetting, registerPauseScreen } from "./pause.js";

console.log("CUTSCENE FX LOADED");

Hooks.once("init", () => {

    registerPauseSetting();

});

Hooks.once("ready", () => {

    console.log("READY START");

    try {

        registerSocket();

        console.log("SOCKET OK");

        registerAPI();

        console.log("API OK");

        registerPauseScreen();

    }

    catch(error){

        console.error("CUTSCENE FX FAILED", error);

    }

});
