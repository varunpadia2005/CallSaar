export async function capture(session, onEnd) {
  const ctx = new AudioContext();
  const streams = [];
  session.close = () => {
    session.closed = true;
    streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    ctx.close().catch(() => {});
  };
  function watch(stream) {
    if (session.closed) {
      stream.getTracks().forEach((t) => t.stop());
      throw Error("Sharing ended.");
    }
    streams.push(stream);
    stream.getTracks().forEach(
      (t) =>
        (t.onended = () => {
          if (!session.closed) onEnd();
        }),
    );
    return stream;
  }
  const tab = watch(
    await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: true,
      preferCurrentTab: false,
      selfBrowserSurface: "exclude",
      systemAudio: "exclude",
    }),
  );
  const surface = tab.getVideoTracks()[0].getSettings().displaySurface;
  if (surface && surface !== "browser")
    throw Error("Select a browser tab instead of a window or screen.");
  if (!tab.getAudioTracks().length)
    throw Error(
      "No tab audio detected. Enable “Share tab audio” in the picker.",
    );
  const mic = watch(
    await navigator.mediaDevices
      .getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      })
      .catch(() => {
        throw Error(
          "Microphone unavailable. Allow mic access and share again.",
        );
      }),
  );
  await ctx.resume();
  const mix = ctx.createMediaStreamDestination();
  streams.push(mix.stream);
  session.meters = [mic, tab].map((s) => {
    const src = ctx.createMediaStreamSource(s);
    const meter = ctx.createAnalyser();
    meter.fftSize = 1024;
    src.connect(meter);
    src.connect(mix);
    const data = new Float32Array(meter.fftSize);
    return () => {
      meter.getFloatTimeDomainData(data);
      return Math.min(
        1,
        4 * Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) / data.length),
      );
    };
  });
  session.start = (done, failed) => {
    const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find(
      (t) => MediaRecorder.isTypeSupported(t),
    );
    const recorder = new MediaRecorder(mix.stream, {
      mimeType,
      audioBitsPerSecond: 64000,
    });
    const chunks = [];
    let bytes = 0;
    recorder.ondataavailable = (e) => {
      if (!e.data.size) return;
      chunks.push(e.data);
      bytes += e.data.size;
      if (bytes >= 13.8 * 1024 * 1024) session.stop();
    };
    recorder.onerror = () => {
      session.broken = true;
    };
    recorder.onstop = () => {
      if (session.closed) return;
      session.close();
      if (!bytes) return failed();
      const mp4 = recorder.mimeType.includes("mp4");
      done(
        new File(chunks, mp4 ? "CallSaar.m4a" : "CallSaar.webm", {
          type: mp4 ? "audio/mp4" : "audio/webm",
        }),
        session.broken,
      );
    };
    session.stop = () => {
      if (recorder.state === "recording") recorder.stop();
    };
    recorder.start(1000);
  };
}
