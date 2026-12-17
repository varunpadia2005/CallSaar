"""Manual WASAPI recorder for Windows desktop calls. No capture before consent."""
import os
import json
import time
import wave
from desktop_sync import DATA, FOLDER, destination, link
from datetime import datetime
from threading import Lock
import tkinter as tk
from tkinter import ttk, messagebox
import numpy as np
import pyaudiowpatch as pa

RATE = 16000



class Mixer:
    def __init__(self, target):
        self.lock = Lock()
        self.wav = wave.open(str(target), "wb")
        self.wav.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        self.data = np.zeros(0, dtype=np.float32)
        self.cursor = 0
        self.ends = [0, 0]
        self.peaks = [0., 0.]
        self.start = time.monotonic()

    def feed(self, i, samples, rate):
        # Account for gaps when Windows suspends loopback during silence.
        now = round((time.monotonic() - self.start) * RATE)
        n = round(len(samples) * RATE / rate)
        if not n:
            return
        mono = np.interp(np.arange(n)*rate/RATE, np.arange(len(samples)), samples)
        with self.lock:
            start = self.ends[i]
            if abs(start + n - now) > RATE // 8:
                start = max(start, now-n)
            start = max(start, self.cursor)
            self.ends[i] = start+n
            off = start-self.cursor
            if off+n > len(self.data):
                self.data = np.pad(self.data, (0, off+n-len(self.data)+RATE//4))
            self.data[off:off+n] += mono
            self.peaks[i] = max(self.peaks[i], float(np.max(np.abs(mono))))

    def flush(self, final=False):
        with self.lock:
            end = round((time.monotonic()-self.start)*RATE)
            end = max(end,*self.ends) if final else end-RATE//2
            n = max(0,end-self.cursor)
            if n:
                frame = np.pad(self.data[:n], (0,max(0,n-len(self.data))))
                self.wav.writeframes((np.clip(frame,-1,1)*32767).astype("<i2").tobytes())
                self.data = self.data[n:]
                self.cursor += n
            if final:
                self.wav.close()
            peaks,self.peaks = self.peaks,[0.,0.]
            return peaks


def main():
    root = tk.Tk()
    root.title("CallSaar · Windows audio")
    root.minsize(480, 490)
    root.configure(bg="#f8faf7")
    root.attributes("-topmost",True)
    def label(text, size=10, color="#153638"):
        w=tk.Label(root,text=text,bg="#f8faf7",fg=color,font=("Segoe UI",size),wraplength=443)
        w.pack(pady=4)
        return w
    title=label("CallSaar · Ready to record",16)
    label("Choose the output WhatsApp uses. All audio on that device and your microphone will be saved locally.")
    audio=pa.PyAudio()
    info=audio.get_host_api_info_by_type(pa.paWASAPI)
    outputs=list(audio.get_loopback_device_info_generator())
    mics=[d for d in audio.get_device_info_generator() if d["hostApi"]==info["index"] and d["maxInputChannels"] and not d["isLoopbackDevice"]]
    try:
        default=audio.get_default_wasapi_loopback()["index"]
    except Exception:
        default=-1
    menus=[]
    meters=[]
    labels=[]
    for name,devices,index in [("Windows audio",outputs,default),("Microphone",mics,info["defaultInputDevice"])]:
        labels.append(label(name))
        menu=ttk.Combobox(root,width=58,state="readonly",values=[d["name"] for d in devices])
        menu.pack()
        if devices:
            menu.current(next((i for i,d in enumerate(devices) if d["index"]==index),0))
        menus.append(menu)
        bar=ttk.Progressbar(root,length=420,maximum=100)
        bar.pack(pady=5)
        meters.append(bar)
    streams=[]
    mix=None
    path=None
    account=None
    heartbeat=None
    def report(seconds=None, peaks=None):
        nonlocal heartbeat
        target_file = DATA / ("windows-"+account[0]+".json") if account else None
        try:
            if heartbeat and heartbeat != target_file:
                heartbeat.unlink(missing_ok=True)
            heartbeat = target_file
            if heartbeat:
                temp = heartbeat.with_suffix(f".{os.getpid()}.tmp")
                temp.write_text(json.dumps(dict(seconds=seconds, peaks=peaks)))
                os.replace(temp, heartbeat)
        except OSError:
            pass  # A missing browser meter must never interrupt capture.

    def update_account():
        nonlocal account
        if mix is None:
            account=destination()
            report()
            target.config(text=("Library · @"+account[1]) if account else "Local only · Sign in or choose Windows linking in Account")
        root.after(2500,update_account)

    def stop(publish=True):
        nonlocal mix
        for stream in streams:
            stream.close()
        streams.clear()
        if mix:
            mix.flush(True)
            mix=None
            report()
            title.config(text="Saved on this computer",fg="#007f73")
            status.config(text=str(path))
            if account and publish:
                try:
                    link(path,account[0])
                    title.config(text="Saved to @"+account[1])
                    status.config(text="Transcribing locally. Check your CallSaar library.")
                except Exception:
                    title.config(text="Saved locally · Could not link")
                    status.config(text=str(path))
        for menu in menus:
            menu.config(state="readonly")
        button.config(text="Everyone agrees · Record",bg="#007f73")
    def toggle():
        nonlocal mix,path,account
        if mix:
            stop()
            return
        if any(m.current()<0 for m in menus):
            messagebox.showerror("CallSaar","Choose an output and microphone first.")
            return
        latest=destination()
        if account != latest:
            account=latest
            target.config(text="Library · @"+account[1] if account else "Local only")
            status.config(text="Your signed-in account changed. Check the destination and press Record again.")
            return
        if not account and not messagebox.askyesno("Local recording only",
                "No single account is linked. Record to this computer without a library link?"):
            return
        FOLDER.mkdir(parents=True,exist_ok=True)
        path=FOLDER/(datetime.now().strftime("CallSaar-%Y%m%d-%H%M%S-%f")+".wav")
        try:
            mix=Mixer(path)
            for i,devices in enumerate([outputs,mics]):
                device=devices[menus[i].current()]
                channels=int(device["maxInputChannels"])
                rate=int(device["defaultSampleRate"])
                def read(data,frames,timing,flags,i=i,ch=channels,hz=rate):
                    samples=np.frombuffer(data,dtype=np.float32).reshape(-1,ch).mean(axis=1)
                    mix.feed(i,samples,hz)
                    return None,pa.paContinue
                streams.append(audio.open(format=pa.paFloat32,channels=channels,rate=rate,input=True,input_device_index=device["index"],frames_per_buffer=rate//20,stream_callback=read))
                menus[i].config(state="disabled")
            button.config(text="Stop and save",bg="#bc2840")
            status.config(text="Check both meters while people speak.")
        except Exception as exc:
            stop(publish=False)
            title.config(text="Recording could not start")
            status.config(text=str(exc))
    def tick():
        if mix:
            seconds=int(time.monotonic()-mix.start)
            title.config(text=f"● Recording   {seconds//60:02d}:{seconds%60:02d}",fg="#bc2840")
            try:
                peaks=mix.flush()
                report(seconds, peaks)
                for i,peak in enumerate(peaks):
                    meters[i]["value"]=min(100,150*np.sqrt(peak))
                    labels[i].config(text=["Windows audio","Microphone"][i]+(" · Signal" if peak>.002 else " · Quiet"))
                if any(not s.is_active() for s in streams):
                    stop()
                    title.config(text="Device disconnected · Stopped")
            except Exception as exc:
                stop()
                status.config(text=str(exc))
        root.after(180,tick)
    target=label("",10,"#007f73")
    update_account()
    button=tk.Button(root,text="Everyone agrees · Record",command=toggle,font=("Segoe UI",12,"bold"),bg="#007f73",fg="white",width=35,pady=6)
    button.pack(pady=6)
    status=label("Stop and save links the WAV to the account shown above.",9)
    ttk.Button(root,text="Open recordings folder",command=lambda: (FOLDER.mkdir(parents=True,exist_ok=True),os.startfile(FOLDER))).pack()
    def close():
        nonlocal account
        stop()
        account=None
        report()
        audio.terminate()
        root.destroy()
    root.protocol("WM_DELETE_WINDOW",close)
    tick()
    root.mainloop()

if __name__=="__main__":
    main()
