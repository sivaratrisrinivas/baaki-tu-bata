import fs from "node:fs";
import path from "node:path";

const API_KEY = process.env.SARVAM_API_KEY;
if (!API_KEY) {
  console.error("Missing SARVAM_API_KEY");
  process.exit(1);
}

const ROOT = "/workspace/baaki-tu-bata";

async function sarvamTranslate(text) {
  // Split by paragraph so each chunk is well under 1000 chars for mayura:v1
  const paragraphs = text.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
  const out = [];
  for (const para of paragraphs) {
    // Further split if > 900 chars
    const chunks = [];
    if (para.length <= 900) {
      chunks.push(para);
    } else {
      const sents = para.match(/[^.!?]+[.!?]+\s*/g) || [para];
      let cur = "";
      for (const s of sents) {
        if ((cur + s).length > 850 && cur) {
          chunks.push(cur.trim());
          cur = s;
        } else {
          cur += s;
        }
      }
      if (cur.trim()) chunks.push(cur.trim());
    }
    const translatedChunks = [];
    for (const chunk of chunks) {
      const res = await fetch("https://api.sarvam.ai/translate", {
        method: "POST",
        headers: {
          "api-subscription-key": API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          input: chunk,
          source_language_code: "en-IN",
          target_language_code: "te-IN",
          model: "mayura:v1",
          mode: "modern-colloquial",
        }),
      });
      const body = await res.text();
      if (!res.ok) {
        throw new Error("Translate HTTP " + res.status + ": " + body.slice(0, 300));
      }
      const data = JSON.parse(body);
      translatedChunks.push((data.translated_text || "").trim());
    }
    out.push(translatedChunks.join(" "));
  }
  return out.join("\n\n");
}

async function sarvamTts(text, languageCode, model, speaker, pace = 1.02) {
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: {
      "api-subscription-key": API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text,
      language_code: languageCode,
      model,
      speaker,
      pace,
      output_audio_codec: "mp3",
    }),
  });
  const body = await res.text();
  if (!res.ok) {
    throw new Error("TTS HTTP " + res.status + ": " + body.slice(0, 300));
  }
  const data = JSON.parse(body);
  const b64 = data.audios?.[0];
  if (!b64) throw new Error("Empty TTS audio");
  return Buffer.from(b64, "base64");
}

// 6 scenes adapted from Samuel Butler's public-domain Odyssey (Gutenberg #1727),
// Roman names replaced with Greek names (Odysseus, Zeus, Athena), 250-330 words each.
const partsEn = [
  {
    number: 1,
    reader: "A",
    sourceBook: "Book 9",
    title: "The Cyclops's Cave",
    en: [
      "We sailed on till we reached the land of the Cyclopes and entered a great cave filled with sheep and cheeses. When the giant Cyclops returned, he drove his flocks inside and rolled a huge boulder against the doorway. Not twenty-two four-wheeled wagons could have shifted that stone. We were trapped.",
      "He asked who we were, and without mercy he seized two of my men and devoured them for his supper. All night we lay in terror, knowing that if we slew him while he slept we could never move the boulder from the cave's mouth.",
      "The next evening I offered him bowls of our dark, sweet wine until it went to his head. He asked my name and promised a gift in return. I answered as smoothly as I could: \"My name is Nobody; this is what my father and mother and my friends have always called me.\" The cruel giant laughed and swore he would eat Nobody last, then fell sprawling into a heavy drunken sleep.",
      "My men and I heated the sharpened stake of green olive wood we had hidden in the embers and drove it into his single eye. He roared so loudly that the neighboring Cyclopes ran to the cave mouth and shouted to ask who was hurting him. He cried back, \"Nobody is hurting me!\" Thinking he was simply sick, they turned around and left him alone.",
      "At dawn the blind Cyclops rolled away the stone to let his flocks out to pasture, feeling the backs of the sheep as they passed. I had lashed my men beneath the bellies of the thick-fleeced rams, and I clung under the largest ram myself. So we slipped past his hands, ran to our ship, and pushed out to sea."
    ].join("\n\n"),
    beats: [
      {
        id: "p1_trapped",
        claim: "The Cyclops traps Odysseus and his crew inside his cave with a giant boulder and eats some of the men.",
        nudge: "What did the Cyclops do once they were inside the cave?",
        proofLineEn: "When the giant Cyclops returned, he drove his flocks inside and rolled a huge boulder against the doorway. Without mercy he seized two of my men and devoured them for his supper.",
      },
      {
        id: "p1_nobody",
        claim: "Odysseus tricks the Cyclops by saying his name is Nobody.",
        nudge: "What name did Odysseus give the Cyclops when he offered him wine?",
        proofLineEn: "My name is Nobody; this is what my father and mother and my friends have always called me.",
        film: "In the film, the Nobody trick is left out.",
        filmConfirmed: false,
      },
      {
        id: "p1_blind",
        claim: "They blind the sleeping Cyclops in his one eye with a heated olive-wood stake.",
        nudge: "How did they stop the giant once he fell asleep?",
        proofLineEn: "My men and I heated the sharpened stake of green olive wood we had hidden in the embers and drove it into his single eye.",
      },
      {
        id: "p1_no_help",
        claim: "The Cyclops shouts that Nobody is hurting him, so the other Cyclopes think nothing is wrong and leave.",
        nudge: "Why didn't the other giants come to help him when he screamed?",
        proofLineEn: "He cried back, Nobody is hurting me! Thinking he was simply sick, they turned around and left him alone.",
      },
      {
        id: "p1_sheep",
        claim: "They escape past the blind Cyclops by hiding underneath his sheep.",
        nudge: "How did they get past the giant at the doorway in the morning?",
        proofLineEn: "I had lashed my men beneath the bellies of the thick-fleeced rams, and I clung under the largest ram myself.",
      },
    ],
    cast: ["Cyclops"],
    unrevealed: [
      "Circe warns Odysseus about the Sirens and Scylla",
      "Odysseus returns home disguised as a beggar",
      "Argos the dog recognizes Odysseus and dies",
      "Odysseus strings the bow and kills the suitors",
      "Penelope tests Odysseus with the olive-tree bed",
      "Odysseus stays king at the end",
    ],
  },
  {
    number: 2,
    reader: "B",
    sourceBook: "Book 12",
    title: "The Sirens and Scylla",
    en: [
      "Before we sailed from her island, Circe took me aside and warned me of the dangers ahead. First we would pass the Sirens, whose sweet song enchants every sailor who hears it so that he never sees his home again. \"Stop your men's ears with wax so none of them can hear,\" she said. \"If you wish to listen yourself, have them bind you upright to the mast, and if you beg to be set free, they must tie you even tighter.\"",
      "Next, she warned of the narrow strait where the six-headed monster Scylla waits in a high cliff cave. No ship passes her unharmed; she snatches one sailor for each of her six heads. Better to lose six men, Circe said, than lose the whole ship to the whirlpool on the other side.",
      "I shared the warning of the Sirens with my crew, kneaded a great cake of beeswax in the sun, and pressed it firmly into every sailor's ears. Then they bound me hand and foot to the mast and rowed hard.",
      "As we glided past the meadow, the Sirens sang to me by name, promising to tell all that happens on the wide earth. My heart longed to listen; I frowned and nodded to my crew to untie me, begging with every glance. True to their orders, two men sprang up, looped fresh ropes around me, and tied me tighter until the song faded behind us.",
      "Minutes later we entered the narrow strait. While every eye watched the churning whirlpool on our left, Scylla struck from the rock above and snatched six of my best men straight from the deck. They called out my name as she lifted them away, the most pitiful sight I ever saw in all my wanderings."
    ].join("\n\n"),
    beats: [
      {
        id: "p2_circe",
        claim: "Circe warns Odysseus about the Sirens and the dangers ahead before they sail.",
        nudge: "Who warned Odysseus about what was waiting on the sea?",
        proofLineEn: "Before we sailed from her island, Circe took me aside and warned me of the dangers ahead.",
      },
      {
        id: "p2_wax",
        claim: "The crew plug their ears with wax so they cannot hear the Sirens' song.",
        nudge: "How did the sailors keep themselves from hearing the Sirens?",
        proofLineEn: "I kneaded a great cake of beeswax in the sun, and pressed it firmly into every sailor's ears.",
      },
      {
        id: "p2_mast",
        claim: "Odysseus has the crew tie him to the mast so he can hear the Sirens without steering toward them.",
        nudge: "Where was Odysseus while the ship sailed past the Sirens?",
        proofLineEn: "Then they bound me hand and foot to the mast and rowed hard.",
      },
      {
        id: "p2_tighter",
        claim: "Odysseus begs his crew to untie him, and they follow orders and tie him even tighter.",
        nudge: "What did the crew do when Odysseus begged to be let loose?",
        proofLineEn: "True to their orders, two men sprang up, looped fresh ropes around me, and tied me tighter until the song faded behind us.",
      },
      {
        id: "p2_scylla",
        claim: "The monster Scylla strikes from the cliff and snatches six of his men.",
        nudge: "What happened right after they cleared the Sirens and entered the narrow strait?",
        proofLineEn: "Scylla struck from the rock above and snatched six of my best men straight from the deck.",
      },
    ],
    cast: ["Cyclops", "Circe"],
    unrevealed: [
      "Odysseus returns home disguised as a beggar",
      "Argos the dog recognizes Odysseus and dies",
      "Odysseus strings the bow and kills the suitors",
      "Penelope tests Odysseus with the olive-tree bed",
      "Odysseus stays king at the end",
    ],
  },
  {
    number: 3,
    reader: "A",
    sourceBook: "Books 13 & 17",
    title: "The Beggar and the Dog",
    en: [
      "At last, after twenty years away, Odysseus reached the shores of Ithaca. Athena met him on the beach and warned him not to walk straight into his own palace. For years, a crowd of greedy suitors had moved into his house, feasting on his cattle, drinking his wine, and pressuring his wife Penelope to marry one of them.",
      "To keep him safe while he sized up his enemies, Athena touched Odysseus with her wand. In an instant his skin wrinkled, his hair thinned, and his fine cloak turned into filthy, smoke-stained rags. No one in Ithaca would guess that this stooped old beggar was their missing king.",
      "Guided by his loyal swineherd Eumaeus, Odysseus walked down the dusty road to his own gates. Music and loud laughter drifted from the hall where the suitors were already dining as if they owned the place.",
      "Outside the courtyard, lying neglected on a heap of refuse, was an old hound named Argos. Odysseus himself had raised him as a pup before sailing for Troy, and in his youth no deer or hare could outrun him. Now, with his master gone for twenty years, nobody bothered to care for him.",
      "As Odysseus drew near, Argos knew him at once through the disguise. Too weak to rise and come closer, the old dog dropped his ears and wagged his tail. Odysseus turned his face aside and quietly wiped away a tear so Eumaeus would not see, asking gently whose hound lay there. As soon as Odysseus stepped through the doorway of his house, having seen his master one last time after twenty years, Argos closed his eyes and died."
    ].join("\n\n"),
    beats: [
      {
        id: "p3_home",
        claim: "Odysseus finally reaches his home island of Ithaca after twenty years.",
        nudge: "Where did Odysseus finally arrive at the start of this part?",
        proofLineEn: "At last, after twenty years away, Odysseus reached the shores of Ithaca.",
      },
      {
        id: "p3_beggar",
        claim: "Athena disguises Odysseus as an old beggar in rags so nobody recognizes him.",
        nudge: "Why didn't anyone in Ithaca recognize Odysseus when he walked up to his gates?",
        proofLineEn: "No one in Ithaca would guess that this stooped old beggar was their missing king.",
      },
      {
        id: "p3_suitors",
        claim: "Greedy suitors have taken over his house, eating his food and pressuring Penelope to marry.",
        nudge: "Who had taken over his palace while he was gone?",
        proofLineEn: "For years, a crowd of greedy suitors had moved into his house, feasting on his cattle, drinking his wine, and pressuring his wife Penelope to marry one of them.",
      },
      {
        id: "p3_argos_knows",
        claim: "His old dog Argos recognizes Odysseus through the disguise and wags his tail.",
        nudge: "Who was the one creature outside the gate that knew him right away?",
        proofLineEn: "As Odysseus drew near, Argos knew him at once through the disguise. Too weak to rise and come closer, the old dog dropped his ears and wagged his tail.",
      },
      {
        id: "p3_argos_dies",
        claim: "Right after seeing Odysseus one last time, Argos dies.",
        nudge: "What happened to Argos once Odysseus walked inside?",
        proofLineEn: "As soon as Odysseus stepped through the doorway of his house, having seen his master one last time after twenty years, Argos closed his eyes and died.",
      },
    ],
    cast: ["Cyclops", "Circe", "Argos"],
    unrevealed: [
      "Odysseus strings the bow and kills the suitors",
      "Penelope tests Odysseus with the olive-tree bed",
      "Odysseus stays king at the end",
    ],
  },
  {
    number: 4,
    reader: "B",
    sourceBook: "Books 21 & 22",
    title: "The Bow and the Axes",
    en: [
      "Penelope stepped into the hall carrying Odysseus's great hunting bow and a quiver of arrows. Facing the noisy suitors, she made her promise: \"Whoever can string this bow easily and send an arrow cleanly through all twelve iron axes lined up in a row, him will I marry and follow out of this house.\"",
      "One by one the suitors stepped forward. They warmed the bow by the fire and rubbed it with tallow to make it bend, straining with all their strength, yet not a single man could draw the string onto the notch. Humiliated, their leaders argued over putting the contest off until the next day.",
      "From his stool by the door, the old beggar spoke up and asked for a turn, just to see if any strength was left in his arms. The suitors laughed and tried to stop him, afraid of the shame if a ragged stranger succeeded where they had failed. Penelope and Telemachus insisted he be handed the bow.",
      "Odysseus turned the great bow in his hands, checking it from end to end like a musician tuning a lyre. Without a flicker of effort he strung it, plucked the string so it sang like a swallow, set an arrow on the wood, and sent it whistling straight through all twelve axe heads without missing a single one.",
      "Then Odysseus threw off his rags and sprang onto the broad threshold with his quiver at his feet. \"This contest is over,\" he called out. \"Now I aim at another mark.\" With Telemachus and two loyal servants barring the doors, Odysseus turned the bow on the suitors and wiped them all out, clearing his house at last."
    ].join("\n\n"),
    beats: [
      {
        id: "p4_promise",
        claim: "Penelope promises to marry whoever can string Odysseus's bow and shoot an arrow through twelve axes.",
        nudge: "What contest did Penelope set up for the suitors?",
        proofLineEn: "Whoever can string this bow easily and send an arrow cleanly through all twelve iron axes lined up in a row, him will I marry and follow out of this house.",
      },
      {
        id: "p4_fail",
        claim: "Every one of the suitors tries and fails to string the bow.",
        nudge: "How did the suitors do when they tried to bend the bow?",
        proofLineEn: "They warmed the bow by the fire and rubbed it with tallow to make it bend, straining with all their strength, yet not a single man could draw the string onto the notch.",
      },
      {
        id: "p4_beggar_turn",
        claim: "The disguised beggar asks for a turn with the bow even though the suitors mock him.",
        nudge: "Who asked to try the bow after all the suitors failed?",
        proofLineEn: "From his stool by the door, the old beggar spoke up and asked for a turn, just to see if any strength was left in his arms.",
      },
      {
        id: "p4_shot",
        claim: "Odysseus strings the bow effortlessly and shoots the arrow straight through all twelve axes.",
        nudge: "What happened once the bow was placed in his hands?",
        proofLineEn: "Without a flicker of effort he strung it, set an arrow on the wood, and sent it whistling straight through all twelve axe heads without missing a single one.",
      },
      {
        id: "p4_suitors_cleared",
        claim: "Odysseus throws off his disguise and kills the suitors, clearing his house.",
        nudge: "What did Odysseus do right after making the shot?",
        proofLineEn: "Odysseus turned the bow on the suitors and wiped them all out, clearing his house at last.",
      },
    ],
    cast: ["Cyclops", "Circe", "Argos", "Penelope"],
    unrevealed: [
      "Penelope tests Odysseus with the olive-tree bed",
      "Odysseus stays king at the end",
    ],
  },
  {
    number: 5,
    reader: "A",
    sourceBook: "Book 23",
    title: "The Secret of the Bed",
    en: [
      "When the hall was quiet, the old nurse ran upstairs to tell Penelope that Odysseus was home. Even after seeing him washed and dressed like a king, Penelope sat across the firelight in silence. Twenty years of heartbreak had taught her to guard against tricks and impostors, and she was not sure it was truly him.",
      "\"If it is really Odysseus,\" she told her son Telemachus, \"we have secret signs between us that nobody else in the world knows.\" Turning calmly to her servant, she gave an order to test him: \"Go, bring out the sturdy bedstead that he made himself, and lay fleeces and blankets on it outside the bedroom door.\"",
      "At those words, Odysseus flared up in anger. \"Woman, you have spoken a word that cuts me to the heart!\" he cried. \"Who has moved my bed? No living mortal could shift it easily unless a god stepped in, for there is a great secret in the way I built it.\"",
      "\"A thick, living olive tree grew inside our courtyard,\" he said. \"I built our bedroom walls right around that tree, roofed it over, trimmed the trunk smooth, and carved our bed directly out of its living root so it stayed anchored to the earth. Only you, I, and one maid ever knew that. Tell me—has someone cut down the olive tree at its roots?\"",
      "Hearing the secret nobody else could know, Penelope's knees gave way. She ran across the room weeping, threw her arms around his neck, and begged him not to be angry that she had tested him. At last, she believed it was truly Odysseus."
    ].join("\n\n"),
    beats: [
      {
        id: "p5_unsure",
        claim: "Penelope is still unsure whether this man is really Odysseus after twenty years.",
        nudge: "Did Penelope trust right away that it was really him?",
        proofLineEn: "Twenty years of heartbreak had taught her to guard against tricks and impostors, and she was not sure it was truly him.",
      },
      {
        id: "p5_move_bed",
        claim: "To test him, Penelope orders a servant to move his bed outside the bedroom.",
        nudge: "What order did Penelope give to test him?",
        proofLineEn: "Go, bring out the sturdy bedstead that he made himself, and lay fleeces and blankets on it outside the bedroom door.",
      },
      {
        id: "p5_angry",
        claim: "Odysseus gets angry because the bed cannot be moved.",
        nudge: "How did Odysseus react when she told the servant to move the bed?",
        proofLineEn: "At those words, Odysseus flared up in anger. Who has moved my bed? No living mortal could shift it easily.",
      },
      {
        id: "p5_olive_tree",
        claim: "Odysseus reveals he built the bed around a living olive tree rooted in the ground.",
        nudge: "Why was it impossible to move the bed?",
        proofLineEn: "I built our bedroom walls right around that tree, trimmed the trunk smooth, and carved our bed directly out of its living root so it stayed anchored to the earth.",
        film: "In the film, the olive-tree bed test is replaced by a pin he carried to war.",
        filmConfirmed: false,
      },
      {
        id: "p5_believes",
        claim: "Because only they knew that secret, Penelope breaks down weeping and believes it is really him.",
        nudge: "What did Penelope do once he explained the tree?",
        proofLineEn: "Hearing the secret nobody else could know, Penelope ran across the room weeping, threw her arms around his neck, and at last believed it was truly Odysseus.",
      },
    ],
    cast: ["Cyclops", "Circe", "Argos", "Penelope"],
    unrevealed: [
      "Odysseus stays king at the end",
      "The gods stop the fight and make peace in Ithaca",
    ],
  },
  {
    number: 6,
    reader: "B",
    sourceBook: "Book 24",
    title: "The Covenant of Peace",
    en: [
      "The next morning, Odysseus walked out to the quiet country farm to find his aging father, Laertes. The old man was tending his orchard alone in patched clothes, worn down with grief. Odysseus showed him the old hunting scar on his leg and named the very fruit trees Laertes had gifted him as a boy. Overcome with joy, father and son threw their arms around each other and sat down to eat together.",
      "Meanwhile, word of the suitors' deaths raced through Ithaca. Their grieving families gathered in the assembly, furious and demanding revenge. Led by Eupeithes, father of the boldest suitor, an armed crowd marched out toward the farm to strike back.",
      "Odysseus, Telemachus, and old Laertes put on their armor and stepped out to meet them. A fierce fight broke out in front of the orchard, and blood would have spilled across the whole island.",
      "Up on Olympus, Athena asked Zeus whether Ithaca should be torn apart by endless war or healed in peace. Zeus answered plainly: \"Now that Odysseus is revenged, let them swear to a solemn covenant, in virtue of which he shall continue to rule, while we cause the others to forgive and forget the massacre of their sons and brothers. Let them then all become friends as heretofore, and let peace and plenty reign.\"",
      "Athena swooped down from the sky and cried out in a voice that stopped both sides cold. The angry families dropped their weapons in awe, and Zeus sent a warning thunderbolt to hold Odysseus back. Under Athena's watch, both sides swore the solemn peace, and Odysseus stayed home on Ithaca as king."
    ].join("\n\n"),
    beats: [
      {
        id: "p6_father",
        claim: "Odysseus reunites with his aging father Laertes at his country farm.",
        nudge: "Who did Odysseus go to see out at the farm the next morning?",
        proofLineEn: "The next morning, Odysseus walked out to the quiet country farm to find his aging father, Laertes. Overcome with joy, father and son threw their arms around each other.",
      },
      {
        id: "p6_revenge",
        claim: "The suitors' grieving families gather in anger and march out seeking revenge.",
        nudge: "How did the families of the suitors react when they heard what happened?",
        proofLineEn: "Their grieving families gathered in the assembly, furious and demanding revenge, and an armed crowd marched out toward the farm to strike back.",
      },
      {
        id: "p6_fight",
        claim: "Odysseus, Telemachus, and Laertes arm themselves and a fight begins.",
        nudge: "What happened when the armed crowd reached the farm?",
        proofLineEn: "Odysseus, Telemachus, and old Laertes put on their armor and stepped out to meet them. A fierce fight broke out in front of the orchard.",
      },
      {
        id: "p6_gods_peace",
        claim: "Zeus and Athena step in, stop the fighting, and make both sides swear peace.",
        nudge: "How did the fighting end?",
        proofLineEn: "Athena swooped down from the sky and cried out in a voice that stopped both sides cold. Under Athena's watch, both sides swore the solemn peace.",
      },
      {
        id: "p6_stays_king",
        claim: "Odysseus stays on Ithaca and continues to rule as king.",
        nudge: "What happens to Odysseus and the throne at the very end?",
        proofLineEn: "Now that Odysseus is revenged, let them swear to a solemn covenant, in virtue of which he shall continue to rule.",
        film: "In the film, Odysseus gives the throne to Telemachus and leaves Ithaca with Penelope.",
        filmConfirmed: false,
      },
    ],
    cast: ["Cyclops", "Circe", "Argos", "Penelope"],
    unrevealed: [],
  },
];

// Verify word counts
for (const p of partsEn) {
  const wc = p.en.split(/\s+/).filter(Boolean).length;
  console.log("Part", p.number, "(" + p.title + ") word count:", wc);
}

// Translate Parts 2, 4, 6 and their proof lines into Telugu
console.log("Translating Parts 2, 4, 6 into Telugu via Sarvam /translate...");
const finalParts = [];
for (const p of partsEn) {
  const needsTe = p.reader === "B";
  const textTe = needsTe ? await sarvamTranslate(p.en) : undefined;
  const beats = [];
  for (const b of p.beats) {
    const proofTe = needsTe ? await sarvamTranslate(b.proofLineEn) : undefined;
    beats.push({
      id: b.id,
      claim: b.claim,
      nudge: b.nudge,
      proofLine: needsTe ? { en: b.proofLineEn, te: proofTe } : { en: b.proofLineEn },
      ...(b.film ? { film: b.film } : {}),
      filmConfirmed: Boolean(b.filmConfirmed),
    });
  }
  finalParts.push({
    number: p.number,
    reader: p.reader,
    sourceBook: p.sourceBook,
    title: p.title,
    text: needsTe ? { en: p.en, te: textTe } : { en: p.en },
    beats,
    cast: p.cast,
    unrevealed: p.unrevealed,
  });
}

const odysseyJson = {
  id: "the-odyssey",
  title: "The Odyssey",
  author: "Homer (adapted from Samuel Butler's public-domain translation)",
  totalParts: 6,
  parts: finalParts,
};

fs.mkdirSync(path.join(ROOT, "data"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "data", "odyssey.json"), JSON.stringify(odysseyJson, null, 2));
console.log("Wrote data/odyssey.json");

// 8 Odyssey dharna lines (2 per character: Cyclops, Circe, Argos, Penelope)
// Casual Telugu+English for Srinivas's half (te-IN), English for Friend's half (en-IN)
const dharnaLines = {
  language: "en-IN / te-IN",
  dialect: "Casual Telugu-English for Srinivas's parts; crisp English for Friend's parts",
  fallbackFill: { name: "Srinivas", part: "4", friend: "your friend" },
  placards: [
    "WE WANT PART {part}",
    "20 YEARS WAS ENOUGH",
    "{friend} IS STILL WAITING",
    "JUST READ 2 PAGES",
  ],
  lines: [
    {
      id: "cyclops-1",
      stage: 3,
      speaker: "Cyclops",
      minPart: 2,
      languageCode: "en-IN",
      model: "bulbul:v3",
      speakerVoice: "varun",
      text: "Hey {name}, I have no eyes left and even I want to know what happens in Part {part}. {friend} is waiting—open the book!",
    },
    {
      id: "cyclops-2",
      stage: 3,
      speaker: "Cyclops",
      minPart: 2,
      languageCode: "te-IN",
      model: "bulbul:v3",
      speakerVoice: "varun",
      text: "అరేయ్ {name}, నా ఒక్క కన్ను పోయినా నేను ఇంకా wait చేస్తున్నా! {friend} ని ఇలా వదిలేసి Part {part} చదవకుండా ఎక్కడికి పోయావు?",
    },
    {
      id: "circe-1",
      stage: 2,
      speaker: "Circe",
      minPart: 3,
      languageCode: "en-IN",
      model: "bulbul:v4-flash",
      speakerVoice: "kavitha_te_conversation",
      text: "Listen {name}, I warned Odysseus about the Sirens in five minutes, and you need two days to read Part {part}? Don't make me turn your phone into a pig.",
    },
    {
      id: "circe-2",
      stage: 2,
      speaker: "Circe",
      minPart: 3,
      languageCode: "te-IN",
      model: "bulbul:v4-flash",
      speakerVoice: "kavitha_te_conversation",
      text: "{name}, Sirens కంటే dangerous నీ phone notifications ఏమో! {friend} అక్కడ wait చేస్తున్నారు, ముందు Part {part} open చేయి.",
    },
    {
      id: "argos-1",
      stage: 1,
      speaker: "Argos",
      minPart: 4,
      languageCode: "te-IN",
      model: "bulbul:v4-flash",
      speakerVoice: "tarun_te_narration",
      text: "{name}, నేను ఇరవై ఏళ్ళు wait చేశాను. నువ్వు రెండు రోజుల్లో ఒక్క Part {part} కూడా చదవలేకపోయావా? {friend} అక్కడ చూస్తున్నారు!",
    },
    {
      id: "argos-2",
      stage: 1,
      speaker: "Argos",
      minPart: 4,
      languageCode: "en-IN",
      model: "bulbul:v4-flash",
      speakerVoice: "tarun_te_narration",
      text: "Hey {name}, I waited twenty years outside the gate without complaining once. You can spare three minutes for Part {part} before {friend} gives up on you.",
    },
    {
      id: "penelope-1",
      stage: 2,
      speaker: "Penelope",
      minPart: 5,
      languageCode: "en-IN",
      model: "bulbul:v4-flash",
      speakerVoice: "kavitha_te_conversation",
      text: "{name}, I waited twenty years for my husband. I will not wait twenty years for your Part {part}. {friend} is still sitting here.",
    },
    {
      id: "penelope-2",
      stage: 1,
      speaker: "Penelope",
      minPart: 5,
      languageCode: "te-IN",
      model: "bulbul:v4-flash",
      speakerVoice: "kavitha_te_conversation",
      text: "{name}, నేను రోజు రాత్రి loom విప్పుతూ ఇరవై ఏళ్ళు ఎదురుచూశాను. నువ్వు Part {part} చదవడానికి ఇంకా ఎన్ని రోజులు తీసుకుంటావు?",
    },
  ],
};

fs.writeFileSync(path.join(ROOT, "data", "dharna-lines.json"), JSON.stringify(dharnaLines, null, 2));
console.log("Wrote data/dharna-lines.json");

// Generate saved Bulbul audio for all 8 dharna lines
const dharnaAudioDir = path.join(ROOT, "public", "audio", "dharna");
fs.mkdirSync(dharnaAudioDir, { recursive: true });
for (const line of dharnaLines.lines) {
  const filled = line.text
    .replaceAll("{name}", "friend")
    .replaceAll("{part}", String(line.minPart))
    .replaceAll("{friend}", "your friend");
  try {
    const buf = await sarvamTts(filled, line.languageCode, line.model, line.speakerVoice, 1.02);
    const outPath = path.join(dharnaAudioDir, line.id + ".mp3");
    fs.writeFileSync(outPath, buf);
    console.log("Generated dharna audio:", line.id, buf.length, "bytes");
  } catch (err) {
    console.error("Failed dharna audio for", line.id, err.message);
    // Fallback to bulbul:v3 shubh/neha/varun if v4-flash speaker rejects en-IN
    const fallbackSpeaker = line.speaker === "Cyclops" ? "varun" : (line.speaker === "Circe" || line.speaker === "Penelope") ? "neha" : "shubh";
    const buf = await sarvamTts(filled, line.languageCode, "bulbul:v3", fallbackSpeaker, 1.02);
    const outPath = path.join(dharnaAudioDir, line.id + ".mp3");
    fs.writeFileSync(outPath, buf);
    console.log("Generated dharna audio (v3 fallback):", line.id, buf.length, "bytes");
  }
}

// Copy trial demo clips and generate Part 6 proof clip (saved recording)
const trialDir = path.join(ROOT, "public", "audio", "trial");
fs.mkdirSync(trialDir, { recursive: true });
fs.copyFileSync("/workspace/bridge-srinivas/input-srinivas-te.mp3", path.join(trialDir, "part6-te.mp3"));
fs.copyFileSync("/workspace/bridge-srinivas-v4/out-B.wav", path.join(trialDir, "part6-en-cloned.wav"));

// Generate proof clip in cloned voice from ref-voice.wav so trial step 3 has real playable proof audio!
const part6ProofEn = finalParts[5].beats.find((b) => b.id === "p6_stays_king").proofLine.en;
const refWav = fs.readFileSync("/workspace/bridge-srinivas-v4/ref-voice.wav");
const form = new FormData();
form.append("ref_audio", new Blob([refWav], { type: "audio/wav" }), "ref.wav");
form.append("text", part6ProofEn);
form.append("language_code", "en-IN");
form.append("output_audio_codec", "wav");
form.append("speech_sample_rate", "24000");
const cloneRes = await fetch("https://api.sarvam.ai/voices/clone", {
  method: "POST",
  headers: { "api-subscription-key": API_KEY },
  body: form,
});
const cloneBody = await cloneRes.text();
if (!cloneRes.ok) throw new Error("Proof clone HTTP " + cloneRes.status + ": " + cloneBody.slice(0, 300));
const cloneJson = JSON.parse(cloneBody);
const proofBuf = Buffer.from(cloneJson.audio_b64 || cloneJson.audio, "base64");
fs.writeFileSync(path.join(trialDir, "part6-proof-en.wav"), proofBuf);
console.log("Generated trial proof clip:", proofBuf.length, "bytes");

// Write scannable review-pack.md for Srinivas
const reviewLines = [
  "# Baaki Tu Bata v2 — Review Pack for Srinivas",
  "",
  "Nothing in this pack has been pushed or deployed live yet. Review and reply with any edits:",
  "",
  "---",
  "",
  "## 1. Film-vs-Book Flags (currently `filmConfirmed: false`)",
  "",
  "Only beats with `filmConfirmed: true` can show `[Name] was honest. The film changed it.` Confirm which of these 3 are true in the 2026 *Odyssey* film:",
  "",
  "1. **Part 6 (`p6_stays_king`):** Film has Odysseus give the throne to Telemachus and leave Ithaca with Penelope. (Book: stays king.)",
  "2. **Part 1 (`p1_nobody`):** Film leaves out the \"Nobody\" Cyclops trick.",
  "3. **Part 5 (`p5_olive_tree`):** Film replaces the olive-tree bed test with a pin he carried to war.",
  "",
  "---",
  "",
  "## 2. Telugu Translations (Parts 2, 4, 6 + Proof Lines)",
  "",
];

for (const p of finalParts.filter((x) => x.reader === "B")) {
  reviewLines.push(`### Part ${p.number}: ${p.title} (${p.sourceBook})`);
  reviewLines.push("");
  reviewLines.push(p.text.te);
  reviewLines.push("");
  reviewLines.push("**Proof lines:**");
  for (const b of p.beats) {
    reviewLines.push(`- **${b.id}:** ${b.proofLine.te}`);
  }
  reviewLines.push("");
}

reviewLines.push("---", "", "## 3. Eight Odyssey Dharna Lines (saved audio generated)", "");
for (const l of dharnaLines.lines) {
  reviewLines.push(`- **${l.id}** (${l.speaker}, Stage ${l.stage}, ${l.languageCode}): ${l.text}`);
}
reviewLines.push("");

fs.writeFileSync(path.join(ROOT, "docs", "review-pack.md"), reviewLines.join("\n"));
console.log("Wrote docs/review-pack.md");
