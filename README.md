# Maqam trainer: project brief

Personal web app that trains the voice and coaches Quranic maqamat by ear. Built scrum style, one small sprint at a time.

## Rules
- Teach by ear, then go over the learner's voice. No note names or notation on screen, ever. Heights in data.js are for the code only.
- One correction at a time, given after the attempt. Cues during an attempt are on screen only.
- Tajweed always governs melody. Stop if it hurts; GP if hoarse for more than three weeks.
- No dashes in on screen text. Blue is the sound to copy, orange is the learner. Page design: claude.ai canvas "Maqam trainer app design" (maqam research is in its project/data/maqamat.json).
- Quran text is set in Scheherazade New. Do not use Noto Naskh Arabic: Safari's engine merges its dots into the vowel marks.
- Main reciter: Yasser al-Dossari. Audio is played from the site that publishes it and never goes in this repository; only measurements do.

## Files
detector.js pitch detector, room gate and the follower that keeps the line from jumping. coach.js compares the shape of an attempt with the model. data.js step lessons. fatiha.js measurements of the reciter. app.js page.
Tests: node test.js, node hold_test.js, then audit_e2e.py, which goes through every lesson and button in Chrome's and Safari's engines with a real voice (CLIPS and RECITER point to local files that are never stored here; ONLY=c, s or d picks one setup; SLOW=6 imitates a slow phone). Run the audit before every release. build.py makes one file for trying offline.

## How judging works
Movement is what counts: each move between held levels must go the right way and be about 0.6 to 1.6 times the size. Any starting height and any pace are fine. In recitation only moves of 150 or more can fail an attempt. The finished line is drawn on the model's clock, green where the movement was right.
The microphone is recorded without a break by an audio worklet and read every sixtieth of a second. Never read it on screen redraws: that loses pieces of the voice on a slow phone.
The follower was checked against Praat on 118 amateur recordings (MTG-QBH, CC BY 4.0): 94% of moments right, 0.6% wrong octave.

When releasing, raise ?v= in index.html and build.py and the Version line on the start page.

## Sprints
1. DONE: detector, home, listen and copy, coach, replay, hidden line, saved tries. Hijaz only.
2. DONE: al-Fatiha ayat 2 to 7 with al-Dossari's Hijaz (fatiha.js holds measurements, the page plays the audio from yaldosry.com). Any starting height is accepted. Limits adapt to the learner after six tries. iPhone fixes.
3. DONE: full audit. Continuous listening, judging by movement, new follower.
4. NEXT: ear training (same or different, up or down, find home, is this Hijaz) and a short daily plan.
5. al-Fatiha murattal with madd timing. everyayah.com folder Yasser_Ad-Dussary_128kbps allows apps to analyse its audio; its al-Fatiha measures as Bayati, so use it for the Bayati sprint too. Then Kurd (yaldosry.com 801), then the rest.

## To tune on a real voice
coach.js: RANGE 90, SHAKE 16, and the 0.6 to 1.6 in judge().
