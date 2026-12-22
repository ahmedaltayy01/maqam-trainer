# Maqam trainer: project brief

Personal web app that trains the voice and coaches Quranic maqamat by ear. Built scrum style, one small sprint at a time.

## Rules
- Teach by ear, then go over the learner's voice. No note names or notation on screen, ever. Heights in data.js are for the code only.
- One correction at a time, given after the attempt. Cues during an attempt are on screen only.
- Tajweed always governs melody. Stop if it hurts; GP if hoarse for more than three weeks.
- No dashes in on screen text. Blue is the sound to copy, orange is the learner. Page design: claude.ai canvas "Maqam trainer app design" (maqam research is in its project/data/maqamat.json).
- Main reciter: Yasser al-Dossari. Audio is played from the site that publishes it and never goes in this repository; only measurements do.

## Files
detector.js pitch and voice detector. coach.js scoring and advice. data.js lessons. app.js page. test.js and hold_test.js run with node. e2e.py, letters_e2e.py, fatiha_e2e.py (Chrome) and safari_e2e.py (WebKit, needs a local server on port 8123) test the page. real_e2e.py plays a real recitation with room noise through it (VOICE=path to a local file); always run it, because made up voices missed a serious fault. build.py makes one file for testing offline.

When releasing, raise ?v= in index.html and build.py and the Version line on the start page.

## Sprints
1. DONE: detector, home, listen and copy, coach, replay, hidden line, saved tries. Hijaz only.
2. DONE: al-Fatiha ayat 2 to 7 with al-Dossari's Hijaz (fatiha.js holds measurements, the page plays the audio from yaldosry.com). Any starting height is accepted. Limits adapt to the learner after six tries. iPhone fixes.
3. NEXT: ear training (same or different, up or down, find home, is this Hijaz) and a short daily plan.
4. al-Fatiha murattal with madd timing. everyayah.com folder Yasser_Ad-Dussary_128kbps allows apps to analyse its audio; its al-Fatiha measures as Bayati, so use it for the Bayati sprint too. Then Kurd (yaldosry.com 801), then the rest.

## To tune on a real voice
coach.js: TOLERANCE 40, SHAKE_LIMIT 19, tone limits 0.9 and 0.78 for aah, 0.77 and 0.6 for words (al-Dossari's held vowels in words measure 0.78 to 0.9), volume 4. These are starting guesses.
