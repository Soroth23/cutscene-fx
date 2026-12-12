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
    snap: "",            // lights snapping off at the very start
    introMusic: "",      // the 1:10 opening theme
    segmentMusic: "",    // plays under all six contestants and the outro
    titleSting: "",      // when the gold title slams in

    paperHit: "",        // Warren: paper ball bonks
    penScratch: "",      // Warren: contract being signed
    fireWhoosh: "",      // Warren: contract going up in flames

    pour: "",            // Bob: glugging / pouring
    water: "",           // Pioccle: rushing water
    runeHum: "",         // Pioccle: when the madness kicks in

    cardFlip: "",        // Gambit: card drawn from the deck
    cardPlace: "",       // Gambit: each level of the house of cards
    bottleCrash: "",     // Gambit: bottle hits the house

    static: "",          // R.G.B.: looping TV static (gets louder as it creeps in)

    slash: "",           // Gregory: opening slash
    sting: "",           // Gregory: "Murderous Intent!"
    bonk: "",            // Gregory: the ball landing on him
    boing: "",           // Gregory: the ball bouncing away

    lineupDing: ""       // outro: each contestant popping into the lineup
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

// Optional: an image for Bob's wallpaper ("" uses the built-in drab stripes)
const BOB_WALLPAPER = "";

// The big opening map everyone ends up on
const FINAL_SCENE = "";

const SHOW_TITLE = "YOUR SHOW TITLE";
const SHOW_SUBTITLE = "";              // e.g. "Season One"

// Credits roll during the intro music, then the title lands at TITLE_AT
const CREDITS = [
    { role: "Starring", name: "[Contestant names]" },
    { role: "Hosted by", name: "[Your host name]" },
    { role: "Produced by", name: "[Credit]" },
    { role: "Special thanks", name: "[Credit]" },
    { role: "Live from", name: "[Location]" }
];

const INTRO_LENGTH = 70000;     // 1:10 of opening music, in ms
const TITLE_AT = 52000;         // when the title appears; line it up with a big beat in the music

// Outro: the rules, one entry per caption (strings or arrays of styled parts)
const RULES = [
    "[Rule one goes here]",
    "[Rule two goes here]",
    "[Rule three goes here]"
];

const SEND_OFF = "[Where they're being sent - e.g. 'Contestants, report to the city!']";


// ---------- The show ----------

const S = Cutscene.stage;

if (!game.user.isGM)
    return ui.notifications.warn("Run the gameshow as the GM.");

const contestants = Object.values(TOKENS).map(ref => S.tokenInfo(ref)).filter(Boolean);

if (contestants.length !== Object.keys(TOKENS).length)
    return ui.notifications.error("Some contestant tokens weren't found on this scene - check TOKENS.");

S.preload({
    images: [BOB_WALLPAPER, ...contestants.map(c => c.image)],
    sounds: Object.values(SOUNDS)
});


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

await S.token({ token: TOKENS.bob, enter: "drop" });

await S.say("Our first contestant is the One, the Only, Bob!");

await S.say([
    "He may be as plain as Jane but his heart is in the right place",
    { text: "Or at least it used to be...", style: "small", pause: 900 }
]);

await S.say("But worry not folks because we are gonna help him find it!");

await S.say("Bob needs to go around the set and gather all his beloved friends in order to have those fans cheering him on!");

await S.say(["Oh you've got to admire that", { text: "re-hab bravery!", style: "emph" }]);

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

await S.token({ token: TOKENS.warren, enter: "fade" });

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
    S.fx("hypnoSpiral");
});

await S.token({ token: TOKENS.pioccle, enter: "zoom" });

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
    S.background({ css: "radial-gradient(ellipse at 50% 40%, #237a42 0%, #0e3d20 55%, #04150b 100%)" });
    S.fx("spotlights", { count: 3, colors: ["#fff6c8", "#ffe08a", "#fff6c8"], opacity: 0.2 });
});

S.sound(SOUNDS.cardFlip);

await S.token({ token: TOKENS.gambit, frame: "card", enter: "cardFlip", card: { rank: "K", suit: "♦" } });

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

await S.token({ token: TOKENS.rgb, enter: "fade" });

const fuzz = S.fx("static", { from: 0, to: 0.55, duration: 9000, sound: SOUNDS.static, volume: 0.5 });

await S.say({ text: "Static...", style: "glitch" });

// It eats everything, then a hard cut
await fuzz.call("set", 1, 4000);
await S.wait(1200);
await S.cover({ duration: 0 });


// ===== Gregory =====

await S.reset();

S.background({ css: "radial-gradient(ellipse at 50% 42%, #3d0c0c 0%, #170404 60%, #050101 100%)" });

await S.token({ token: TOKENS.gregory, enter: "none" });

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
    S.background({ css: "radial-gradient(ellipse at 50% 40%, #3a1670 0%, #160830 60%, #06020f 100%)" });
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

if (FINAL_SCENE)
    await Cutscene.scene.change({ sceneName: FINAL_SCENE });

await S.wait(800);

await S.close({ duration: 2000 });
