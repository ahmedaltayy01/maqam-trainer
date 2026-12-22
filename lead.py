# Puts two quiet seconds in front of a test voice, because the page listens to the room first.
import wave, numpy as np
def lead(path):
    w = wave.open(path); p = w.getparams(); d = np.frombuffer(w.readframes(p.nframes), '<i2'); w.close()
    q = np.random.default_rng(1).integers(-2, 3, int(2.2 * p.framerate)).astype('<i2')
    w = wave.open(path, 'wb'); w.setparams(p); w.writeframes(np.concatenate([q, d]).tobytes()); w.close()
