import { useCallback, useEffect, useRef, useState } from "react";
import { usePlayerStore } from "@/features/player/store/playerStore";
import { useLyricsStore } from "@/features/lyrics/store/lyricsStore";
export function useLyricsClip() {
  const [recording, setRecording] = useState(false),
    [error, setError] = useState("");
  const stopRef = useRef<((save?: boolean) => void) | null>(null);
  const trackId = usePlayerStore((s) => s.currentTrack?.id);
  useEffect(() => {
    stopRef.current?.();
  }, [trackId]);
  useEffect(() => () => stopRef.current?.(false), []);
  const toggle = useCallback(async () => {
    if (stopRef.current) {
      stopRef.current();
      return;
    }
    setError("");
    try {
      const audio = document.querySelector<HTMLAudioElement>("#feel-audio") as
        (HTMLAudioElement & { captureStream?: () => MediaStream }) | null;
      if (!audio?.captureStream || audio.paused)
        throw Error("Play the song before recording a clip.");
      const source = audio.captureStream();
      if (!source.getAudioTracks().length)
        throw Error("This playback source cannot be recorded.");
      const canvas = document.createElement("canvas");
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext("2d")!;
      const track = usePlayerStore.getState().currentTrack;
      let artwork: ImageBitmap | null = null;
      if (track?.coverUrl)
        try {
          const response = await fetch(track.coverUrl, {
            signal: AbortSignal.timeout(5000),
          });
          if (response.ok)
            artwork = await createImageBitmap(await response.blob());
        } catch {}
      const video = canvas.captureStream(30);
      const stream = new MediaStream([
        ...video.getVideoTracks(),
        ...source.getAudioTracks(),
      ]);
      const mime = [
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm",
      ].find((t) => MediaRecorder.isTypeSupported(t));
      if (!mime) throw Error("Clip recording is not available on this device.");
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      const chunks: Blob[] = [];
      let raf = 0,
        save = true,
        timer: ReturnType<typeof setTimeout>;
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onstop = () => {
        cancelAnimationFrame(raf);
        clearTimeout(timer);
        artwork?.close();
        stream.getTracks().forEach((t) => t.stop());
        stopRef.current = null;
        setRecording(false);
        if (save && chunks.length) {
          const url = URL.createObjectURL(new Blob(chunks, { type: mime }));
          const a = document.createElement("a");
          a.href = url;
          a.download =
            (track?.title || "Feel clip")
              .replace(/[<>:"/\\|?*]/g, "")
              .slice(0, 100) + ".webm";
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 10000);
        }
      };
      stopRef.current = (keep = true) => {
        save = keep;
        if (recorder.state !== "inactive") recorder.stop();
      };
      const paint = () => {
        ctx.fillStyle = "#111114";
        ctx.fillRect(0, 0, 1280, 720);
        if (artwork) {
          ctx.save();
          ctx.globalAlpha = 0.35;
          ctx.filter = "blur(70px)";
          ctx.drawImage(artwork, -100, -100, 1480, 920);
          ctx.restore();
          ctx.drawImage(artwork, 64, 80, 330, 330);
        }
        ctx.fillStyle = "white";
        ctx.font = "600 30px sans-serif";
        ctx.fillText((track?.title || "").slice(0, 48), 64, 485);
        ctx.fillStyle = "#bbb";
        ctx.font = "22px sans-serif";
        ctx.fillText((track?.artists || "").slice(0, 65), 64, 530);
        const lyrics = useLyricsStore.getState();
        const line = [...lyrics.syncedLines]
          .reverse()
          .find((l) => l.timeMs <= audio.currentTime * 1000);
        ctx.fillStyle = "white";
        ctx.font = "600 34px sans-serif";
        const words = (line?.text || "").split(" ");
        let row = "",
          y = 270;
        for (const word of words) {
          if (ctx.measureText(row + word).width > 700) {
            ctx.fillText(row, 450, y);
            row = "";
            y += 52;
          }
          row += word + " ";
        }
        ctx.fillText(row, 450, y);
        ctx.fillStyle = "#ffffff35";
        ctx.fillRect(64, 630, 1152, 4);
        ctx.fillStyle = "white";
        ctx.fillRect(
          64,
          630,
          1152 * (audio.currentTime / (audio.duration || 1)),
          4,
        );
        raf = requestAnimationFrame(paint);
      };
      paint();
      recorder.start();
      setRecording(true);
      timer = setTimeout(() => stopRef.current?.(), 30000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not record this clip.");
      setRecording(false);
    }
  }, []);
  return { recording, error, toggle };
}
