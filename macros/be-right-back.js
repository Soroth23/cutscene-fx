// =====================================================================
//  WE'LL BE RIGHT BACK!
//  Paste into a Script macro and run it as the GM.
//
//  Plays the chomp, holds until you click / press → / Space / Enter,
//  then (with SET_AS_PAUSE) makes it the pause screen for everyone.
//  It stays the pause screen across reloads until you run:
//      Cutscene.pause.clear();
// =====================================================================


// ---------- Fill these in ----------

const BRB = {
    sound: "worlds/dandd-code-testing/assets/be-right-back.mp3",       // the voice clip
    topJaw: "worlds/dandd-code-testing/assets/upper-jaw.gif",
    bottomJaw: "worlds/dandd-code-testing/assets/lower-jaw.png",
    volume: 0.8,

    // ms from the start of the clip: line these up with the words
    beAt: 900,
    rightAt: 1200,
    backAt: 1500,
    chompAt: 2100,                      // when the jaws meet

    chomps: 1,                          // more than 1 and they bite again
    bite: 0.08,                         // raise if the teeth don't meet, lower if they overlap too much
    jawWidth: 1.2,                      // jaw width compared to the words (1 = exactly as wide as BE RIGHT BACK!)
    size: 1,                            // scales the words, and the jaws with them
    chompSound: ""                      // optional extra crunch when the jaws meet
};

// What's behind it in the cutscene: a CSS background, or null for plain black
const BACKGROUND = "radial-gradient(ellipse at 50% 50%, #3a1670 0%, #160830 60%, #06020f 100%)";

// Also make this the pause screen (with the map darkened behind it by PAUSE_DIM)
const SET_AS_PAUSE = true;
const PAUSE_DIM = 0.5;

// Pause the game once the cutscene closes
const PAUSE_AFTER = false;


// ---------- The bit ----------

const S = Cutscene.stage;

if (!game.user.isGM)
    return ui.notifications.warn("Run this as the GM.");

S.preload({ images: [BRB.topJaw, BRB.bottomJaw], sounds: [BRB.sound, BRB.chompSound] });

await S.open({ fadeIn: 400 });

if (BACKGROUND)
    await S.background({ css: BACKGROUND });

S.fx("spotlights", { opacity: 0.2 });

const brb = S.fx("brb", BRB);

await brb.finished;

await S.waitForAdvance();

await brb.call("out");

await S.close({ duration: 800 });

if (SET_AS_PAUSE)
    await Cutscene.pause.set("brb", { ...BRB, dim: PAUSE_DIM });

if (PAUSE_AFTER && !game.paused)
    game.togglePause(true, { broadcast: true });
