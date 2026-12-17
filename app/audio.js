export const limit = 14 * 1024 * 1024;
export function audioType(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  const types = new Map(
    Object.entries({
      mp3: "mpeg",
      wav: "wav",
      webm: "webm",
      m4a: "mp4",
      mp4: "mp4",
      ogg: "ogg",
      opus: "ogg",
      aac: "aac",
      flac: "flac",
    }),
  );
  const type = types.get(ext);
  return type &&
    (!file.type ||
      file.type.startsWith("audio/") ||
      file.type === "video/webm" ||
      file.type === "application/ogg")
    ? "audio/" + type
    : null;
}
export const sample = {
  headline: "Mumbai launch confirmed for Friday",
  summary: [
    "The Mumbai launch is set for Friday at 3 PM.",
    "The budget is ₹50,000.",
    "The venue and catering are booked.",
  ],
  actionItems: [
    { task: "Send invitations", owner: "Priya", dueDate: "Today" },
    { task: "Share the final guest list", owner: "Rohit", dueDate: "Thursday" },
  ],
};
