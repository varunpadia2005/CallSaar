"""Generate a timed local transcript without sending media to a network service."""
import sys, json
from pathlib import Path
import av
import numpy as np
from faster_whisper import WhisperModel

def chunks(filename):
    # Bound decoded memory even for multi-hour recordings.
    formats = {"webm":"matroska","wav":"wav","mp3":"mp3","aac":"aac","ogg":"ogg",
               "opus":"ogg","flac":"flac","mp4":"mov","m4a":"mov"}
    frames=[]
    resample=av.AudioResampler(format="fltp",layout="mono",rate=16000)
    limit=300*16000
    remaining=limit
    with open(filename,"rb") as source, av.open(source,format=formats[Path(filename).suffix[1:]],options={"protocol_whitelist":"file"}) as media:
        from itertools import chain
        for frame in chain(media.decode(audio=0), [None]):
            for chunk in resample.resample(frame):
                data=chunk.to_ndarray().reshape(-1)
                while data.size:
                    frames.append(data[:remaining])
                    data=data[remaining:]
                    remaining-=frames[-1].size
                    if remaining==0:
                        yield np.concatenate(frames)
                        frames=[]
                        remaining=limit
    if frames:
        yield np.concatenate(frames)

def main():
    mode=sys.argv[2] if len(sys.argv)>2 else "auto"
    language={"hi":"hi","en":"en","hinglish":"en"}.get(mode)
    prompt="Hello, kaise ho? Let's discuss the details of our call. Haan, theek hai, main aapko bata deta hoon." if mode=="hinglish" else None
    offset=0
    model=None
    result=[]
    for audio in chunks(sys.argv[1]):
        if len(audio)>=4000 and np.max(np.abs(audio))>=0.003:
            if model is None:
                model=WhisperModel(str(Path(__file__).resolve().parents[1]/".models"/"base"),
                                   device="cpu",compute_type="int8",cpu_threads=4,local_files_only=True)
            segments,_=model.transcribe(audio,language=language,initial_prompt=prompt,
                                       beam_size=3,condition_on_previous_text=False,
                                       vad_filter=True,vad_parameters={"min_silence_duration_ms":500})
            result.extend({"start":round(offset+seg.start,2),"text":seg.text.strip()}
                          for seg in segments if seg.text.strip())
        offset+=len(audio)/16000
    print(json.dumps(result,ensure_ascii=False))

if __name__=="__main__":
    main()
