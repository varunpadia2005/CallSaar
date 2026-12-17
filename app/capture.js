export async function capture(session, onEnd, streamId, desktop=false) {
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
  // Keep the recording controls visible after Chrome closes its picker.
  let controller;
  if (!streamId && window.CaptureController?.prototype.setFocusBehavior) {
    controller = new CaptureController();
    controller.setFocusBehavior("no-focus-change");
  }
  const tab = watch(
    streamId
      ? await navigator.mediaDevices.getUserMedia({
          audio: {
            mandatory: {
              chromeMediaSource: "tab",
              chromeMediaSourceId: streamId,
            },
          },
          video: false,
        })
      : await navigator.mediaDevices.getDisplayMedia({
          video: desktop?{displaySurface:"monitor"}:true,
          audio: true,
          controller,
          preferCurrentTab: false,
          selfBrowserSurface: "exclude",
          systemAudio: desktop?"include":"exclude",
          windowAudio: desktop?"system":"exclude",
        }),
  );
  const surface = tab.getVideoTracks()[0]?.getSettings().displaySurface;
  if (desktop && surface==="browser")throw Error("For WhatsApp Desktop, select Entire Screen and enable Share system audio.");
  if (!desktop && surface && surface !== "browser")
    throw Error("Select a browser tab instead of a window or screen.");
  if (!tab.getAudioTracks().length)
    throw Error(
      desktop?"No Windows audio detected. Choose Entire Screen and enable Share system audio.":"No tab audio detected. Enable “Share tab audio” in the picker.",
    );
  session.desktop=desktop;
  session.tabLabel = desktop?"Windows audio + microphone":streamId
    ? "Meeting tab + microphone"
    : "Chrome tab + microphone";
  session.waitForMic?.();
  // Chrome redirects captured tab sound away from the speakers.
  if (streamId) {
    ctx.createMediaStreamSource(tab).connect(ctx.destination);
    await ctx.resume();
  }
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
  session.inputs = [mic, tab].map((s) => s.getAudioTracks()[0]);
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
        Math.sqrt(
          8 * Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) / data.length),
        ),
      );
    };
  });
  session.start = (done, failed, checkpoint) => {
    const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find(
      (t) => MediaRecorder.isTypeSupported(t),
    );
    const recorder = new MediaRecorder(mix.stream, {
      mimeType,
      audioBitsPerSecond: 64000,
    });
    const chunks = [];
    let bytes = 0;
    let snapshot = false;
    let lastChunk = performance.now();
    session.stats = () => ({
      bytes,
      state: recorder.state,
      stalled: ctx.state !== "running" || performance.now() - lastChunk > 4500,
    });
    let started = performance.now(),
      elapsed = 0;
    session.elapsed = () =>
      elapsed +
      (recorder.state === "recording" ? performance.now() - started : 0);
    const mp4 = recorder.mimeType.includes("mp4");
    const name =
      "CallSaar-" +
      new Date().toISOString().slice(0, 19).replaceAll(":", "-") +
      (mp4 ? ".m4a" : ".webm");
    const makeFile = () =>
      new File(chunks, name, { type: mp4 ? "audio/mp4" : "audio/webm" });
    recorder.ondataavailable = (e) => {
      if (e.data.size) {
        lastChunk = performance.now();
        chunks.push(e.data);
        bytes += e.data.size;
      }
      if (snapshot && !session.closed) {
        snapshot = false;
        checkpoint(bytes ? makeFile() : null);
      }
    };
    session.pause = () => {
      if (recorder.state !== "recording") return;
      elapsed = session.elapsed();
      recorder.pause();
    };
    recorder.onpause = () => {
      if (recorder.state !== "paused") return;
      snapshot = true;
      recorder.requestData();
    };
    session.resume = () => {
      if (recorder.state !== "paused") return;
      lastChunk = started = performance.now();
      recorder.resume();
    };
    recorder.onerror = () => {
      session.broken = true;
    };
    recorder.onstop = () => {
      if (session.closed) return;
      session.close();
      if (!bytes) return failed();
      done(makeFile(), session.broken);
    };
    session.stop = () => {
      if (recorder.state !== "inactive") recorder.stop();
    };
    recorder.start(1000);
  };
}
