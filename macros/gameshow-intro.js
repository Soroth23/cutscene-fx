// =====================================================================
//  GAMESHOW INTRO
//  Paste into a Script macro and run it as the GM, on the scene where
//  the six player tokens are.
//
//  Advancing: click anywhere on the screen, or press → / Space / Enter /
//  PageDown (a presentation clicker works too). The first press while a
//  line is still appearing shows the rest of it; the next moves on.
// =====================================================================


// ---------- Fill these in ----------

// Leave any of these as "" to skip that sound.
const SOUNDS = {
    snap: "worlds/dandd-code-testing/assets/lights-sound-effect.mp3",            // lights snapping off at the very start
    introMusic: "worlds/dandd-code-testing/assets/Number%20Go%20Up%20Intro.mp3",      // the 1:10 opening theme
    segmentMusic: "worlds/dandd-code-testing/assets/Number%20Go%20Up%20Theme.mp3",    // plays under all six contestants and the outro
    titleSting: "worlds/dandd-code-testing/assets/lineupDing.mp3",      // when the gold title slams in

    paperHit: "worlds/dandd-code-testing/assets/slap.mp3",        // Warren: paper ball bonks
    penScratch: "worlds/dandd-code-testing/assets/pen-scratch.mp3",      // Warren: contract being signed
    fireWhoosh: "worlds/dandd-code-testing/assets/fire-whoosh.mp3",      // Warren: contract going up in flames

    pour: "worlds/dandd-code-testing/assets/bobPour.mp3",            // Bob: glugging / pouring
    water: "worlds/dandd-code-testing/assets/waterPour.mp3",           // Pioccle: rushing water
    runeHum: "worlds/dandd-code-testing/assets/magicRune.mp3",         // Pioccle: when the madness kicks in

    cardFlip: "worlds/dandd-code-testing/assets/card-flip.mp3",        // Gambit: card drawn from the deck
    cardPlace: "worlds/dandd-code-testing/assets/card-swap.mp3",       // Gambit: each level of the house of cards
    bottleCrash: "worlds/dandd-code-testing/assets/bottle-breaking-sound-effect.mp3",     // Gambit: bottle hits the house

    static: "worlds/dandd-code-testing/assets/static.mp3",          // R.G.B.: looping TV static (gets louder as it creeps in)

    slash: "worlds/dandd-code-testing/assets/Slash.mp3",           // Gregory: opening slash
    sting: "worlds/dandd-code-testing/assets/scary-sting.mp3",           // Gregory: "Murderous Intent!"
    bonk: "worlds/dandd-code-testing/assets/bonk.mp3",            // Gregory: the ball landing on him
    boing: "worlds/dandd-code-testing/assets/boing.mp3",           // Gregory: the ball bouncing away

    lineupDing: "worlds/dandd-code-testing/assets/lineupDing.mp3"       // outro: each contestant popping into the lineup
};

const MUSIC_VOLUME = 0.6;

// Token names (or ids) as they are on this scene
const TOKENS = {
    bob: "Bob",
    warren: "Warren",
    pioccle: "Pioccle",
    gambit: "Gambit",
    rgb: "R.G.B.",
    gregory: "Gregory"
};

// Where the contestant sits: % down the screen (50 = dead centre) and height in px
// (null = automatic, about 38% of the screen height). Every effect around the token follows it.
const TOKEN_Y = 50;
const TOKEN_SIZE = null;

// Optional: an image for Bob's wallpaper ("" uses the built-in drab stripes)
const BOB_WALLPAPER = "";

// The big opening map everyone ends up on: its name, or its UUID ("Scene.xxxx")
const FINAL_SCENE = "Scene.UMsbdCA8C50tnpzY";

const SHOW_TITLE = "Make That Number Go UP!";
const SHOW_SUBTITLE = "Act 1";              // e.g. "Season One"

// Credits roll during the intro music, then the title lands at TITLE_AT
const CREDITS = [
    { role: "Starring", name: "Gregory Greyfur, Bob, Warren F. Stanton, Pioccle, Gambit, R.G.B" },
    { role: "Hosted by", name: "Frank the Fox" },
    { role: "Produced by", name: "Bob and Friends" },
    { role: "Special thanks", name: "Cyris <3" },
    { role: "Live from", name: "The Void" }
];

const INTRO_LENGTH = 70000;     // 1:10 of opening music, in ms
const TITLE_AT = 52000;         // when the title appears; line it up with a big beat in the music

// Outro: the rules, one entry per caption (strings or arrays of styled parts)
const RULES = [
    "You all will have to make your way through this sleepless city and deal with its wacky and zany characters in order to win over enough souls to escape!",
    "For any of my beautiful bouncing contestants, you must complete your own personal task before the void will set you free.",
    "Once you have won over 80% of the population of my city and completed your tasks, you will at long last be granted passage to the Ancient Temple you seek!",
    "But not before you face one, final challenge..."
];

const SEND_OFF = "Paradisus";


// ---------- The show ----------

const S = Cutscene.stage;

if (!game.user.isGM)
    return ui.notifications.warn("Run the gameshow as the GM.");

const contestants = Object.values(TOKENS).map(ref => S.tokenInfo(ref)).filter(Boolean);

if (contestants.length !== Object.keys(TOKENS).length)
    return ui.notifications.error("Some contestant tokens weren't found on this scene - check TOKENS.");

// The scene changer looks scenes up by name, so turn a UUID into the scene's name
const finalScene = FINAL_SCENE.startsWith("Scene.")
    ? game.scenes.get(FINAL_SCENE.slice(6))?.name
    : game.scenes.getName(FINAL_SCENE)?.name;

if (FINAL_SCENE && !finalScene)
    return ui.notifications.error(`Final scene '${FINAL_SCENE}' wasn't found - check FINAL_SCENE.`);

S.preload({
    images: [BOB_WALLPAPER, ...contestants.map(c => c.image)],
    sounds: Object.values(SOUNDS)
});


// Puts a contestant on stage at the shared position and size
const showToken = (token, options = {}) => S.token({ token, y: TOKEN_Y, size: TOKEN_SIZE, ...options });

// Fade to black, clear the stage, set up the next segment, fade back in
async function nextSegment(setup) {

    await S.cover({ duration: 700 });
    await S.reset();
    await setup?.();
    await S.uncover({ duration: 700 });

}


// ===== Cold open =====

await S.open({ sound: SOUNDS.snap });

await S.wait(1500);

const introStart = Date.now();
const atIntro = ms => S.wait(ms - (Date.now() - introStart));

S.music({ src: SOUNDS.introMusic, volume: MUSIC_VOLUME });

S.fx("spotlights");
S.fx("credits", { entries: CREDITS, duration: TITLE_AT - 3000 });

await atIntro(TITLE_AT);

const title = S.fx("title", { text: SHOW_TITLE, subtitle: SHOW_SUBTITLE, sound: SOUNDS.titleSting });

await atIntro(INTRO_LENGTH);

// Hold on the title until you're ready to start the contestants
await S.waitForAdvance();

await title.call("out");

S.music({ src: SOUNDS.segmentMusic, volume: MUSIC_VOLUME, loop: true, fadeIn: 1500 });


// ===== Bob =====

await nextSegment(() => {
    S.fx("wallpaper", { image: BOB_WALLPAPER || null });
});

await showToken(TOKENS.bob, { enter: "drop" });

await S.say("Our first contestant is the One, the Only, Bob!");

await S.say([
    "He may be as plain as Jane but his heart is in the right place",
    { text: "Or at least it used to be...", style: "small", pause: 900 }
]);

await S.say("But worry not folks because we are gonna help him find it!");

await S.say("Bob needs to go around the set and gather all his beloved friends in order to have those fans cheering him on!");

await S.say(["Oh you've got to admire that", { text: "rehab bravery!", style: "emph" }]);

S.clearText();

// Beer floods the screen
await S.fx("liquidFill", {
    color: "#e8a317",
    deep: "#7a3d05",
    foam: "#fff5dc",
    pour: true,
    waves: 1,
    duration: 6500,
    sound: SOUNDS.pour
}).finished;

await S.wait(800);


// ===== Warren =====

let paperBalls = null;

await nextSegment(() => {
    S.fx("darkWoods");
    S.fx("static", { from: 0.12, to: 0.12, duration: 0 });
});

await showToken(TOKENS.warren, { enter: "fade" });

await S.say([
    "Contestant number two should be ready to-",
    { text: "Collect My Pages!", style: "shake", pause: 450 }
], {
    cues: {
        1: () => {
            paperBalls = S.fx("paperBalls", { pages: 8, rate: 420, hitSound: SOUNDS.paperHit });
        }
    }
});

await S.say("But these are no poorly written suicide notes dear watchers - no, these are the missing deeds needed to reclaim the Industrial District.");

paperBalls?.call("pause");

await S.say("When they have all been gathered, Warren can finally reclaim what is rightfully his!");

S.clearText();

const contract = S.fx("contract", {
    title: "DEED OF OWNERSHIP",
    subtitle: "The Industrial District",
    signer: "Warren",
    signSound: SOUNDS.penScratch,
    burnSound: SOUNDS.fireWhoosh
});

await contract.finished;
await contract.call("sign");
await S.wait(700);
await contract.call("burn");
await S.wait(600);


// ===== Pioccle =====

let runes = null;

await nextSegment(() => {
    S.fx("hypnoSpiral", { y: TOKEN_Y });
});

await showToken(TOKENS.pioccle, { enter: "zoom" });

runes = S.fx("runes");

await S.say("Speaking of rights!");

await S.say([
    "Get ready for Pioccle's",
    { text: "Runic Brainwashing Madness!", style: "rainbow", pause: 300 }
], {
    cues: {
        1: () => {
            runes.call("frenzy");
            S.sound(SOUNDS.runeHum);
        }
    }
});

await S.say("Oh no! It seems those ancient runes that were mysteriously placed all around the city ages ago have begun brainwashing people!");

await S.say("Hmm, although, maybe if correct, Pioccle could use this to his advantage?");

S.clearText();

// Water floods the screen
await S.fx("liquidFill", {
    color: "#2f9be8",
    deep: "#052a66",
    waves: 2.2,
    duration: 6000,
    sound: SOUNDS.water
}).finished;

await S.wait(800);


// ===== Gambit =====

let house = null;

await nextSegment(() => {
    S.background({ css: "radial-gradient(ellipse at 50% 50%, #237a42 0%, #0e3d20 55%, #04150b 100%)" });
    S.fx("spotlights", { count: 3, colors: ["#fff6c8", "#ffe08a", "#fff6c8"], opacity: 0.2 });
});

S.sound(SOUNDS.cardFlip);

await showToken(TOKENS.gambit, { frame: "card", enter: "cardFlip", card: { rank: "K", suit: "♦" } });

house = S.fx("houseOfCards", { levels: 5, sound: SOUNDS.cardPlace, crashSound: SOUNDS.bottleCrash });

house.call("grow");
await S.say("Life isn't always fair but you've got to play with the hand you're dealt.");

house.call("grow");
await S.say("And no one understands that better than our friend Gambit here.");

house.call("grow");
await S.say("His chain of Casinos once thrived proudly, but now the families controlling them have betrayed him and struck out to control the strip for themselves!");

await S.say({ text: "Wait, that sounds a little too familiar...", style: "small" });

house.call("grow");
await S.say("They've simply gone on strike for no coordinated reason whatsoever!");

house.call("grow");
await S.say(["Let's hope that Gambit can", { text: "Call", style: "emph" }, "their bluffs before his kingdom folds!"]);

S.clearText();

await house.call("collapse");

await S.wait(800);


// ===== R.G.B. =====

await nextSegment(() => {
    S.background({ color: "#0b0b0b" });
});

await showToken(TOKENS.rgb, { enter: "fade" });

const fuzz = S.fx("static", { from: 0, to: 0.55, duration: 9000, sound: SOUNDS.static, volume: 0.5 });

await S.say({ text: "Static...", style: "glitch" });

// It eats everything, then a hard cut
await fuzz.call("set", 1, 4000);
await S.wait(1200);
await S.cover({ duration: 0 });


// ===== Gregory =====

await S.reset();

S.background({ css: "radial-gradient(ellipse at 50% 50%, #3d0c0c 0%, #170404 60%, #050101 100%)" });

await showToken(TOKENS.gregory, { enter: "none" });

const slash = S.fx("slash", { reveal: true, sound: SOUNDS.slash });

await S.uncover({ duration: 0 });

await slash.finished;

await S.say("And last but not least, Oh captain my captain, your crew has run amok!");

await S.say([
    "Each gunning for this overblown popularity contest, it's up to you to...",
    { text: "What is it you need to do again?", style: "squiggle", pause: 600 }
]);

await S.say(["Oh yes, Capture or", { text: "Destroy!", style: "menace" }]);

await S.say("For those who don't know among my dear watchers, Captain Gregory Greyfur has a history of bringing...");

await S.say([
    { text: "Murderous Intent!", style: "bleed" },
    { text: "everywhere he goes.", pause: 900 }
], {
    cues: {
        0: () => {
            S.shake(24, 700);
            S.sound(SOUNDS.sting);
        }
    }
});

await S.say(["So will he beat the allegations, or shall he", { text: "Win", style: "emph" }, "this game and murder the competition?"]);

S.clearText();

await S.fx("squash", { sound: SOUNDS.bonk, bounceSound: SOUNDS.boing }).finished;

await S.wait(1500);


// ===== Outro =====

await nextSegment(() => {
    S.background({ css: "radial-gradient(ellipse at 50% 50%, #3a1670 0%, #160830 60%, #06020f 100%)" });
    S.fx("spotlights");
});

await S.fx("lineup", { contestants, sound: SOUNDS.lineupDing }).finished;

for (const rule of RULES)
    await S.say(rule);

await S.say(SEND_OFF);

S.clearText();

// To the opening map
await S.cover({ duration: 1200 });

S.stopMusic({ fade: 2500 });

if (finalScene)
    await Cutscene.scene.change({ sceneName: finalScene });

await S.wait(800);

await S.close({ duration: 2000 });
