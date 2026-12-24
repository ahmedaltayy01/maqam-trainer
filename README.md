# Maqam trainer: project brief

Personal web app that trains the voice and coaches Quranic maqamat by ear. Built scrum style, one small sprint at a time.

## Rules
- Teach by ear, then go over the learner's voice. No note names or notation on screen, ever. Heights in data.js are for the code only.
- One correction at a time, given after the attempt. Cues during an attempt are on screen only.
- Tajweed always governs melody. Stop if it hurts; GP if hoarse for more than three weeks.
- No dashes in on screen text. Blue is the sound to copy, orange is the learner. Page design: claude.ai canvas "Maqam trainer app design" (maqam research is in its project/data/maqamat.json).
- Quran text is set in Scheherazade New. Do not use Noto Naskh Arabic: Safari's engine merges its dots into the vowel marks.
- Only real reciters are heard, never a made up voice. Main reciter: Yasser al-Dossari. Audio is played from the site that publishes it and never goes in this repository; only measurements do.
- It is Quran: play whole phrases from pause to pause, never a piece of a word. Files on mazameer.com open with about five seconds of spoken announcement, so nothing may start before 5.3 seconds there.

## Files
detector.js pitch detector, room gate and the follower that keeps the line from jumping. coach.js compares the shape of an attempt with the model. player.js plays a stretch of a recitation. ear.js and ear_data.js ear training. data.js voice exercises. plan.js and today.js the daily plan. fatiha.js al-Fatiha. app.js microphone, voice pages and navigation. tools/ how the data files were made, with tools/sources.json listing every labelled recitation that was measured (it expects working copies in /tmp/src).
Tests: node test.js, node hold_test.js, node plan_test.js, then audit_e2e.py, which goes through every lesson and button in Chrome's and Safari's engines with a real voice (CLIPS and MAP point to local files that are never stored here; ONLY=c, s or d picks one setup; SLOW=6 imitates a slow phone). Run the audit before every release. build.py makes one file for trying offline.

## How judging works
Movement is what counts: each move between held levels must go the right way and be about 0.6 to 1.6 times the size. Any starting height and any pace are fine. In recitation only moves of 150 or more can fail an attempt. The finished line is drawn on the model's clock, green where the movement was right.
The microphone is recorded without a break by an audio worklet and read every sixtieth of a second. Never read it on screen redraws: that loses pieces of the voice on a slow phone.
The follower was checked against Praat on 118 amateur recordings (MTG-QBH, CC BY 4.0): 94% of moments right, 0.6% wrong octave.

## Ear training
Recitations come from mazameer.com and qoranway.com, which sort them by maqam, and from yaldosry.com. Each excerpt was kept only if its held heights fit the label better than the other seven maqamat, and every file was opened in Chrome's and Safari's engines. The step above home sits near 90 in the Kurd clips and near 145 in the Bayati clips, as it should.
Which maqam starts with Hijaz and Ajam; the next one joins after 8 right out of 10, in the order set by ORDER in ear.js. Keep reciters mixed across answers, or the learner recognises the man and not the melody.
player.js: never pause and restart a recording in one go and never wait for play() to answer; Safari can hang for half a minute.
Leaving the voice pages switches the microphone off. untap() must take the old recorder off first, or two recorders write to one tape.

When releasing, raise ?v= in index.html and build.py and the Version line on the start page.

## Sprints
1. DONE: detector, home, listen and copy, coach, replay, hidden line, saved tries. Hijaz only.
2. DONE: al-Fatiha ayat 2 to 7 with al-Dossari's Hijaz (fatiha.js holds measurements, the page plays the audio from yaldosry.com). Any starting height is accepted. Limits adapt to the learner after six tries. iPhone fixes.
3. DONE: full audit. Continuous listening, judging by movement, new follower.
4. DONE: ear training on real recitation (higher or lower, home or hanging, meet the maqamat, which maqam). The voice exercises now copy real reciters too, and the made up guide voice is gone.
5. DONE: Today, a daily plan of five short parts (plan.js chooses and counts, today.js shows it), a week summary, and Kurd for the voice with al-Dossari. A whole shape that is right now passes even if one move is a little small or large.
6. NEXT: keeping progress safe and moving it between phone and PC (it is stored in one browser only), then Bayati for the voice.
7. al-Fatiha murattal with madd timing. everyayah.com folder Yasser_Ad-Dussary_128kbps allows apps to analyse its audio; its al-Fatiha measures as Bayati. Then the other maqamat, al-A'la, the short surahs and the branches.

## The daily plan
Ear, warm up, one maqam exercise, one piece of al-Fatiha, ear. An exercise counts as learned when two of its last three tries had the right movement; the next one in PATH (plan.js) then takes its place, and when all are learned the one left alone longest comes back. To add a maqam: exercises in data.js with its own mode, its name in MAQAMS and its lanes in app.js, its ids at the end of PATH.
On phones Listen and Your turn float at the bottom; reveal() in app.js moves the page so that the line and the advice are never behind them.

## To tune on a real voice
coach.js: RANGE 90, SHAKE 16 (24 where the melody moves), and the 0.6 to 1.6 in judge().
