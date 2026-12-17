"""Verify the Windows mixer with deterministic signals and no hardware access."""
import tempfile
import wave
from pathlib import Path
from unittest.mock import patch
import numpy as np
from windows_recorder import Mixer, RATE

with tempfile.TemporaryDirectory() as tmp, patch("windows_recorder.time.monotonic") as clock:
    target = Path(tmp)/"test.wav"
    clock.return_value=0
    mixer=Mixer(target)
    for j in range(40):
        clock.return_value=(j+1)/20
        for source,hz,tone in [(0,48000,440),(1,44100,880)]:
            if source==0 and j<20:
                continue
            values=np.sin(2*np.pi*tone*np.arange(hz//20)/hz)*0.2
            mixer.feed(source,values,hz)
        mixer.flush()
    mixer.flush(True)
    with wave.open(str(target)) as wav:
        assert wav.getframerate()==RATE and wav.getnframes()==2*RATE
        x=np.frombuffer(wav.readframes(2*RATE),dtype="<i2")/32768
        first,second=[abs(np.fft.rfft(t))/RATE for t in np.split(x,2)]
        assert first[440]<0.001 and first[880]>0.08
        assert min(second[440],second[880])>0.08
print("Windows mixer passed with different sample rates and initial output silence.")
