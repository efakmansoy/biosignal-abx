import subprocess, glob, os

WEBM = glob.glob(r"C:\Users\efakmansoy\AppData\Local\Temp\opencode\vidrec2\*.webm")[0]
D = r"C:\Users\efakmansoy\AppData\Local\Temp\opencode\vidshots"
READY = 3.02  # video zamanında "hazır" anı (mark offsetinden)

# (başlangıç_rel, bitiş_rel) — bekleme ortalarından kesmeler (yavaş imleç farkını dengeler)
KEEP = [
    (0.00, 2.60), (3.41, 5.60), (7.04, 13.84), (14.84, 18.61),
    (18.61, 20.78), (20.78, 29.50), (31.27, 37.50), (39.00, 41.00),
    (43.50, 49.00), (54.50, 61.00), (62.21, 67.50), (72.00, 74.80),
    (77.60, 78.60), (79.87, 81.10),
]
kept_dur = sum(b - a for a, b in KEEP)
print("kept app dur:", round(kept_dur, 2))

trim_parts = []
for i, (a, b) in enumerate(KEEP):
    trim_parts.append(f"[0:v]trim=start={READY+a:.2f}:end={READY+b:.2f},setpts=PTS-STARTPTS[v{i}]")
concat_in = "".join(f"[v{i}]" for i in range(len(KEEP)))
fc = ";".join(trim_parts) + f";{concat_in}concat=n={len(KEEP)}:v=1:a=0,fps=30,scale=1920:1080,format=yuv420p[vout]"
appclip = os.path.join(D, "appclip2.mp4")
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", WEBM, "-filter_complex", fc,
                "-map", "[vout]", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-r", "30", appclip], check=True)
print("appclip done")

# --- final: slaytlar + uygulama, aralarda 0.6sn fade ---
DISPLAY = [
    ("slide_title.png", 8.32), ("slide_problem.png", 16.78), ("slide_systems.png", 9.45),
    ("slide_blind.png", 9.45), ("APP", 56.10), ("slide_method.png", 7.60), ("slide_closing.png", 9.80),
]
TRANS = 0.6
raw = []
for i, (name, d) in enumerate(DISPLAY):
    raw.append(d + (TRANS if i < len(DISPLAY) - 1 else 0.0))
offsets = []
cur = raw[0]
for i in range(1, len(raw)):
    offsets.append(cur - TRANS)
    cur = offsets[-1] + raw[i]
total = cur
print("final total:", round(total, 2), "offsets:", [round(o, 2) for o in offsets])

inputs = []
for name, d in DISPLAY:
    if name == "APP":
        inputs += ["-i", appclip]
    else:
        inputs += ["-loop", "1", "-framerate", "30", "-i", os.path.join(D, name)]
fc_parts = []
for i, (name, d) in enumerate(DISPLAY):
    if name == "APP":
        fc_parts.append(f"[{i}:v]tpad=stop_mode=clone:stop_duration=4,trim=duration={raw[i]:.2f},setpts=PTS-STARTPTS,settb=AVTB[v{i}]")
    else:
        fc_parts.append(f"[{i}:v]trim=duration={raw[i]:.2f},setpts=PTS-STARTPTS,settb=AVTB[v{i}]")
chain = "[v0]"
for i in range(1, len(DISPLAY)):
    out = f"v{i}x" if i < len(DISPLAY) - 1 else "vfinal"
    fc_parts.append(f"{chain}[v{i}]xfade=transition=fade:duration={TRANS}:offset={offsets[i-1]:.2f}[{out}]")
    chain = f"[{out}]"
fc_parts.append(f"{chain}fade=t=in:st=0:d=0.5,fade=t=out:st={total-0.6:.2f}:d=0.6[vfinal2]")
final = os.path.join(D, "final-v8.mp4")
subprocess.run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(fc_parts),
                "-map", "[vfinal2]", "-c:v", "libx264", "-preset", "medium", "-crf", "19",
                "-pix_fmt", "yuv420p", "-r", "30", "-movflags", "+faststart", final], check=True)
print("written", final)
