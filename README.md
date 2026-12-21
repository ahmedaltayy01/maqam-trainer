# Maqam trainer: project brief

Personal web app that trains the voice and coaches Quranic maqamat by ear. Built scrum style, one small sprint at a time.

## Rules
- Teach by ear, then go over the learner's voice. No note names or notation on screen, ever. Heights in data.js are for the code only.
- One correction at a time, given after the attempt. Cues during an attempt are on screen only.
- Tajweed always governs melody. Stop if it hurts; GP if hoarse for more than three weeks.
- No dashes in on screen text. Blue is the sound to copy, orange is the learner. Page design: claude.ai canvas "Maqam trainer app design" (maqam research is in its project/data/maqamat.json).
- Main reciter: Yasser al-Dossari. Clips load from the learner's own device and never go in this repository.

## Files
detector.js pitch and voice detector. coach.js scoring and advice. data.js lessons. app.js page. test.js and hold_test.js run with node. e2e.py full browser test (python3 e2e.py URL). build.py makes one file for testing offline.

## Sprints
1. DONE: detector, home, listen and copy, coach, replay, hidden line, saved tries. Hijaz only.
2. NEXT: put online, test on phone, tune limits on a real voice, then al-Dossari's Hijaz clip of al-Fatiha as the thing to copy.
3. Ear training, daily plan. 4. al-Fatiha murattal with madd timing. Then Kurd, then the rest.

## To tune on a real voice
coach.js: TOLERANCE 40, SHAKE_LIMIT 19, tone limits 0.97 and 0.92, volume 4. These are starting guesses.
