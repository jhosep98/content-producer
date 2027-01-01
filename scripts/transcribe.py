import argparse
import json
import resource
import time
import wave

import numpy as np
from faster_whisper import WhisperModel


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("audio")
    parser.add_argument("model")
    parser.add_argument("language")
    args = parser.parse_args()

    started = time.monotonic()
    with wave.open(args.audio, "rb") as source:
        if (source.getnchannels(), source.getsampwidth(), source.getframerate()) != (1, 2, 16000):
            raise ValueError("Se requiere WAV PCM mono de 16 bits a 16 kHz")
        audio = np.frombuffer(source.readframes(source.getnframes()), dtype="<i2").astype(
            np.float32
        )
        audio /= 32768.0
    model = WhisperModel(
        args.model,
        device="cpu",
        compute_type="int8",
        cpu_threads=4,
        local_files_only=True,
    )
    segments, info = model.transcribe(
        audio,
        language=args.language,
        beam_size=5,
        word_timestamps=False,
    )
    transcript = []
    for segment in segments:
        text = segment.text.strip()
        start = round(segment.start * 1000)
        if transcript:
            start = max(start, transcript[-1]["endMs"])
        end = round(segment.end * 1000)
        if text and start < end:
            transcript.append({"startMs": start, "endMs": end, "text": text})
    print(
        json.dumps(
            {
                "version": 1,
                "language": info.language,
                "engine": "faster-whisper",
                "model": args.model,
                "elapsedMs": round((time.monotonic() - started) * 1000),
                "peakMemoryKiB": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
                "segments": transcript,
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
