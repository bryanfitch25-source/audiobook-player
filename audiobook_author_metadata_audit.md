# Audiobook Author Metadata Audit

Generated 2026-08-24. Scanned `D:\Audiobooks` — 202 top-level book folders, ~4,100 audio files (3,079 mp3 / 977 m4b / 38 m4a).

## Structure

Nearly every folder follows the same pattern: **one folder = one book = a single `.m4b` file** (usually named `book.m4b`). The one exception is `_incoming`, which contains 3,893 loose files (mp3 chapters) for *A Game of Thrones, Part 1 of 3* — that looks like a staging/import folder rather than a finished book and may be worth a separate look.

Tags were read via Windows Shell property inspection (Contributing Artists / Album Artist / Authors — these map to ID3 TPE1/TPE2 and MP4 ©ART/aART). No edits were made.

## Summary

- **45 books** have an author tag set correctly.
- **157 books** have **no author tag at all** (only a Title, or nothing). These are the ones showing "Unknown" author in your phone app.

## Books WITH author tags (no action needed)

Mostly the Brandon Sanderson Cosmere titles, the Witcher series (Sapkowski), a few Warhammer 40K Black Library titles, and a handful of King titles — 45 total, not reproduced here since they're fine.

## Books MISSING author tags — need your input

Grouped by apparent series/author so you can batch-assign. Folder name is the actual directory under `D:\Audiobooks`; Title is what's currently embedded in the file (often the only tag present).

### Stephen King — standalone novels & collections (~70 titles)
apt-pupil, a-winter-s-tale-the-breathing-method, bag-of-bones-read-by-stephen-king, black-house-with-peter-straub-read-by-frank-muller, blaze-read-by-ron-mclarty, carrie-read-by-sissy-spacek, cell-read-by-campbell-scott, christine-older-version, christine-read-by-holter-graham, cujo-older-version, cujo-read-by-lorna-raver, cycle-of-the-werewolf, danse-macabre-nonfiction-read-by-william-dufris, dead-in-the-water (?), desperation-read-by-stephen-king, dolores-claiborne-read-by-frances-sternhagen, dreamcatcher-read-by-jeffrey-demunn, duma-key-read-by-john-slattery, everything-s-eventual-14-short-stories, faithful-nonfiction-read-by-adam-grupper-and-ron-mclarty, fall-from-innocence-the-body, firestarter-older-version, firestarter-read-by-dennis-boutsikaris, from-a-buick-8-read-by-a-full-cast, gerald-s-game-read-by-lindsay-crouse, hearts-in-atlantis, hope-springs-eternal-rita-hayworth-and-shawshank-redemption, insomnia-read-by-eli-wallach, it-older-version, it-read-by-steven-weber, just-after-sunset-13-short-stories, lisey-s-story-read-by-mare-winningham, low-men-in-yellow-coats, misery-read-by-lindsay-crouse, needful-things-read-by-stephen-king, nightmares-dreamscapes-24-short-stories, night-shift-20-short-stories, on-writing-nonfiction-read-by-stephen-king, past-midnight-secret-window-secret-garden-read-by-james-wood, past-midnight-the-langoliers-read-by-willem-dafoe, past-midnight-the-library-policeman-read-by-ken-howard, past-midnight-the-sun-dog-read-by-tim-sample, pet-sematary, rage, red-black (?), rita-hayworth-and-the-shawshank-redemption, roadwork-older-version, roadwork-read-by-g-valmont-thomas, rose-madder-read-by-blair-brown, salem-s-lot-read-by-richard-nazarewich, salem-s-lot-read-by-ron-mclarty, skeleton-crew-22-short-stories, storm-of-the-century, summer-of-corruption-apt-pupil, the-body, the-breathing-method, the-colorado-kid-read-by-jeffrey-demunn, the-dark-half-older-version, the-dark-half-read-by-grover-gardner, the-eyes-of-the-dragon-old-crappy-version, the-eyes-of-the-dragon-read-by-bronson-pinchot, the-girl-who-loved-tom-gordon-read-by-anne-heche, the-green-mile-read-by-frank-muller, the-long-walk-older-version, the-long-walk-read-by-kirby-heybourne, the-regulators-read-by-frank-muller, the-running-man-older-version, the-running-man-read-by-kevin-kenerly, the-shining-read-by-campbell-scott, the-stand, the-stand-complete-and-uncut-edition-read-by-bruce-huntey, the-stand-complete-and-uncut-edition-read-by-garrick-hagon, the-talisman-with-peter-straub-read-by-frank-muller, the-tommyknockers-older-version, the-tommyknockers-read-by-edward-herrmann, thinner-read-by-joe-mantegna, under-the-dome-read-by-raul-esparza, ur-novella-read-by-holter-graham

### The Dark Tower series (Stephen King)
song-of-susannah-dt6-read-by-george-guidall, the-dark-tower-dt7-read-by-george-guidall, the-drawing-of-the-three-dt2-read-by-frank-muller, the-drawing-of-the-three-dt2-read-by-stephen-king, the-gunslinger-dt1-original-edition-read-by-frank-muller, the-gunslinger-dt1-read-by-stephen-king, the-gunslinger-dt1-revised-edition-read-by-george-guidall, the-waste-lands-dt3-read-by-frank-muller, the-waste-lands-dt3-read-by-stephen-king, wizard-and-glass-dt4-read-by-frank-muller, wolves-of-the-calla-dt5-read-by-george-guidall

### A Song of Ice and Fire (George R.R. Martin)
a-clash-of-kings, a-crown-of-swords *(likely mislabeled — this title is actually Wheel of Time, see below)*, a-dance-with-dragons, a-feast-for-crows, a-game-of-thrones, a-memory-of-light *(also actually Wheel of Time — folder naming looks off)*, a-storm-of-swords

### The Wheel of Time (Robert Jordan / Brandon Sanderson)
age-of-darkness (?), crossroads-of-twilight, knife-of-dreams, lord-of-chaos, new-spring, the-dragon-reborn, the-eye-of-the-world, the-fires-of-heaven, the-gathering-storm, the-great-hunt, the-path-of-daggers, the-shadow-rising, towers-of-midnight

*(Note: "a-crown-of-swords" and "a-memory-of-light" are actual Wheel of Time titles despite sitting alphabetically near the ASoIaF folders above — Wheel of Time has a book called "A Crown of Swords" (book 7) and "A Memory of Light" (book 14). Worth double-checking these aren't cross-contaminated with the wrong audio.)*

### Sword of Truth (Terry Goodkind)
sot-00-debt-of-bones, sot-1-wizard-s-first-rule, sot-2-stone-of-tears, sot-3-blood-of-the-fold, sot-4-temple-of-the-winds, sot-5-soul-of-the-fire, sot-6-faith-of-the-fallen, sot-7-the-pillars-of-creation, sot-8-naked-empire, sot-9-chainfire, sot-10-phantom, terry-goodkind-sot10-phantom *(duplicate of sot-10-phantom?)*, x6-faith-of-the-fallen *(duplicate of sot-6?)*, xsot11-confessor

### Warhammer 40K / Black Library (author varies by title)
butcher-s-nails, dark-king, deliverance-lost, eye-of-vengeance, false-gods-abridged, fireborn, galaxy-in-flames-abridged, heart-of-rage, helion-rain, horus-rising-abridged, know-no-fear, legion-of-one, malediction, prospero-burns, salvation-s-reach, the-lightning-tower, the-madness-within, the-outcast-dead, the-primarchs, the-throne-of-lies, thorn-and-talon

### Brandon Sanderson — GraphicAudio editions (tags dropped despite folder naming the author)
brandon-sanderson-edgedancer-the-stormlight-archive-2-5-ga *(has GraphicAudio as artist, not Sanderson — borderline, listed for awareness)*, brandon-sanderson-oathbringer-the-stormlight-archive-3-ga, brandon-sanderson-rhythm-of-war-the-stormlight-archive-4-ga, brandon-sanderson-the-way-of-kings-the-stormlight-archive-1-, brandon-sanderson-words-of-radiance-the-stormlight-archive-2, shadows-of-self-graphicaudio, the-alloy-of-law-graphicaudio, the-bands-of-mourning-graphicaudio, the-final-empire-graphicaudio, the-hero-of-ages-graphicaudio, the-lost-metal-graphicaudio, the-well-of-ascension-graphicaudio

### Unclear / need identification
- **_incoming** — actually has author tag (George R.R. Martin) but is a 3,893-file loose staging folder, not a normal book folder — flagging for your review separately, not a metadata gap.

---

**Total needing author assignment: 157 folders.** Once you've matched author + series position, I can write the tags (TPE1/TPE2 for mp3, ©ART/aART for m4b) in a batch pass — just say the word and give me the author mapping, or tell me to infer standard authors for well-known series (King, Jordan/Sanderson, Goodkind, Martin) and only ask you about the ambiguous Black Library / GraphicAudio ones.
