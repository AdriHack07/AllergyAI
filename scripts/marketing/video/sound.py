"""Voice, timing and sound for one video.

    python3 sound.py <script.json> <voice.onnx> <out dir>

Reads each sentence with Piper (runs offline, no account), then writes timeline.json
(when every sentence is spoken) and audio.wav (voice, a soft tune, taps). The tune is
computed here, so there is no music licence to clear.
"""
import json
import sys
from pathlib import Path

import numpy as np
from piper_tts import PiperVoice, SynthesisConfig

RATE = 44100
LEAD, GAP, TAIL = 0.3, 0.2, 0.35
END_HOLD = 1.6
rng = np.random.default_rng(7)


# Words the voice stresses wrongly, as phonemes. Without this it says "Allergie-ta-GE-buch".
SAY = {"Allergietagebuch": "[[ˌalɜɡˈiːtˌɑːɡəbuːx]]"}


def speak(voice, text, speed):
    for word, phonemes in SAY.items():
        text = text.replace(word, phonemes)
    config = SynthesisConfig(length_scale=1 / speed)
    chunks = list(voice.synthesize(text, config))
    audio = np.concatenate([c.audio_float_array for c in chunks])
    loud = np.flatnonzero(np.abs(audio) > 0.004)
    audio = audio[max(0, loud[0] - 1300) : loud[-1] + 1500]
    length = int(len(audio) * RATE / chunks[0].sample_rate)
    return np.interp(np.linspace(0, len(audio) - 1, length), np.arange(len(audio)), audio)


def add(track, sound, at, gain=1.0):
    start = int(at * RATE)
    end = min(len(track), start + len(sound))
    if end > start:
        track[start:end] += sound[: end - start] * gain


def note(freq, seconds=0.9):
    """A soft wooden pluck."""
    t = np.arange(int(seconds * RATE)) / RATE
    tone = np.sin(2 * np.pi * freq * t) * np.exp(-t * 6)
    tone += 0.35 * np.sin(2 * np.pi * freq * 4 * t) * np.exp(-t * 22)
    return tone * np.minimum(1, t * 400)


def tap():
    t = np.arange(int(0.12 * RATE)) / RATE
    return np.sin(2 * np.pi * (900 - 2600 * t) * t) * np.exp(-t * 45)


def whoosh():
    n = int(0.4 * RATE)
    noise = np.convolve(rng.standard_normal(n), np.ones(24) / 24, "same")
    return noise * np.sin(np.linspace(0, np.pi, n)) ** 2


def tune(seconds):
    beat = 60 / 104
    track = np.zeros(int((seconds + 1) * RATE))
    chords = [(262, 330, 392), (220, 262, 330), (175, 262, 349), (196, 294, 392)]
    pattern = [0, 2, 1, 2, 0, 1, 2, 1]
    for step in range(int(seconds / (beat / 2)) + 1):
        chord = chords[(step // 8) % 4]
        at = step * beat / 2
        add(track, note(chord[pattern[step % 8]] * 2), at, 0.5 if step % 2 else 0.8)
        if step % 4 == 0:
            add(track, note(chord[0] / 2, 1.2), at, 0.9)
    return track


def main(script_path, voice_path, out):
    script = json.loads(Path(script_path).read_text("utf8"))
    voice = PiperVoice.load(voice_path)
    time, spoken, marks, scenes = 0.0, [], [], []
    for index, scene in enumerate(script["scenes"]):
        start, lines = time, []
        if index:
            # Over before the first word: noise on top of it swallows consonants.
            marks.append((whoosh(), start - 0.18, 0.3))
        time += LEAD
        for i, line in enumerate(scene["say"]):
            audio = speak(voice, line.get("voice", line["text"].replace("*", "")), 1.0)
            length = len(audio) / RATE
            lines.append({"text": line["text"], "at": time, "end": time + length})
            spoken.append((audio / np.abs(audio).max(), time))
            time += length + GAP
        taps = [l["at"] + 0.35 for l in lines[: scene.get("taps", 0)]]
        marks += [(tap(), at, 0.3) for at in taps]
        time += TAIL - GAP + (END_HOLD if scene["type"] == "end" else 0)
        scenes.append({**scene, "start": start, "end": time, "say": lines, "taps": taps})

    size = int(time * RATE)
    speech, effects = np.zeros(size), np.zeros(size)
    for audio, at in spoken:
        add(speech, audio, at, 0.8)
    for audio, at, gain in marks:
        add(effects, audio, max(0, at), gain)
    # The tune gets out of the way while someone speaks.
    active = (np.abs(speech) > 0.02).astype(float)
    window = int(0.35 * RATE)
    ramp = np.cumsum(np.insert(active, 0, 0))
    busy = np.zeros(size)
    busy[: size - window] = (ramp[window : size] - ramp[: size - window]) / window
    music = tune(time)[:size] * (0.13 - 0.1 * np.clip(busy * 6, 0, 1))
    fade = np.minimum(1, (size - np.arange(size)) / (1.2 * RATE))
    mix = speech + (effects * 0.6 + music) * fade
    mix = np.tanh(mix * 1.1)

    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    import wave

    with wave.open(str(out / "audio.wav"), "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes((mix * 32000).astype("<i2").tobytes())
    (out / "timeline.json").write_text(
        json.dumps({"seconds": time, "scenes": scenes}, ensure_ascii=False), "utf8"
    )
    print(f"{time:.1f} s, {len(spoken)} sentences")


if __name__ == "__main__":
    main(*sys.argv[1:4])
