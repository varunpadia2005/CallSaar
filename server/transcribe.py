"""Generate a brief local transcript without sending media to a network service."""
import sys
from pathlib import Path
import av
import numpy as np
from faster_whisper import WhisperModel

def excerpt(filename):
    # Decode only the beginning, even for multi-hour recordings.
    formats = {"webm":"matroska","wav":"wav","mp3":"mp3","aac":"aac","ogg":"ogg",
               "opus":"ogg","flac":"flac","mp4":"mov","m4a":"mov"}
    frames=[]
    resample=av.AudioResampler(format="fltp",layout="mono",rate=16000)
    remaining=30*16000
    with open(filename,"rb") as source, av.open(source,format=formats[Path(filename).suffix[1:]],options={"protocol_whitelist":"file"}) as media:
        for frame in media.decode(audio=0):
            for chunk in resample.resample(frame):
                frames.append(chunk.to_ndarray().reshape(-1)[:remaining])
                remaining-=frames[-1].size
                if remaining==0:
                    return np.concatenate(frames)
    return np.concatenate(frames) if frames else np.empty(0,dtype=np.float32)

def main():
    audio=excerpt(sys.argv[1])
    if len(audio)<4000 or np.max(np.abs(audio))<0.003:
        return
    model=WhisperModel(str(Path(__file__).resolve().parents[1]/".models"/"base"),
                       device="cpu",compute_type="int8",cpu_threads=4,local_files_only=True)
    segments,_=model.transcribe(audio,beam_size=3,condition_on_previous_text=False,
                                vad_filter=True,vad_parameters={"min_silence_duration_ms":500})
    text=" ".join(segment.text.strip() for segment in segments).strip()
    print(text[:650])

if __name__=="__main__":
    main()
