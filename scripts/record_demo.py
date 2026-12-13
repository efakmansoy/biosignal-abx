import time, os, glob, json
from playwright.sync_api import sync_playwright

OUT = r"C:\Users\efakmansoy\AppData\Local\Temp\opencode\vidrec2"
os.makedirs(OUT, exist_ok=True)
T0 = time.time()
marks = {}
def mark(name):
    marks[name] = round(time.time() - T0, 2)
    print(name, marks[name], flush=True)

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
URL = "http://127.0.0.1:4173/?lang=en&site=226371951&scenario=supply"

CURSOR_JS = """() => {
  const st = document.createElement('style');
  st.textContent = `*{cursor:none!important}
    @keyframes demoFade{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
    @keyframes demoFadeIn{from{opacity:0}to{opacity:1}}
    .modal-back{animation:demoFadeIn .35s ease-out}
    .modal{animation:demoFade .35s ease-out}
    .toast,.tour-card{animation:demoFade .3s ease-out}
    #demoCursor{position:fixed;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;border:4px solid #e53935;border-radius:50%;background:rgba(255,255,255,.35);box-shadow:0 0 0 3px rgba(255,255,255,.95),0 0 0 6px rgba(211,47,47,.35),0 4px 16px rgba(0,0,0,.4);z-index:99999;pointer-events:none;will-change:transform}
    #demoCursor::after{content:'';position:absolute;left:50%;top:50%;width:10px;height:10px;margin:-5px;background:#e53935;border:2px solid #fff;border-radius:50%;box-sizing:border-box}
    #demoCursor.clicked{animation:demoClick .55s ease-out}
    @keyframes demoClick{0%{box-shadow:0 0 0 3px rgba(255,255,255,.95),0 0 0 6px rgba(229,57,53,.55)}100%{box-shadow:0 0 0 3px rgba(255,255,255,.95),0 0 0 38px rgba(229,57,53,0)}}`;
  document.head.appendChild(st);
  const cur = document.createElement('div');
  cur.id = 'demoCursor';
  document.body.appendChild(cur);
  let tx = innerWidth/2, ty = innerHeight/2, x = tx, y = ty;
  addEventListener('mousemove', e => { tx = e.clientX; ty = e.clientY; });
  addEventListener('mousedown', () => { cur.classList.remove('clicked'); void cur.offsetWidth; cur.classList.add('clicked'); });
  (function loop(){
    x += (tx-x)*0.32; y += (ty-y)*0.32;
    cur.style.transform = `translate(${x}px,${y}px)`;
    requestAnimationFrame(loop);
  })();
}"""

def center(loc):
    b = loc.bounding_box()
    if not b: raise RuntimeError("no bbox for " + str(loc))
    return b["x"] + b["width"]/2, b["y"] + b["height"]/2

CUR = [960, 540]
def move_to(page, x, y, base_dur=1000):
    import math
    sx, sy = CUR
    dist = math.hypot(x - sx, y - sy)
    dur = max(650, min(1700, int(dist * 1.1)))
    steps = max(10, dur // 40)
    for i in range(1, steps + 1):
        page.mouse.move(sx + (x - sx) * i / steps, sy + (y - sy) * i / steps)
        page.wait_for_timeout(40)
    CUR[0], CUR[1] = x, y

def glide(page, loc, steps=22, hold=0.0):
    x, y = center(loc)
    move_to(page, x, y)
    if hold: page.wait_for_timeout(int(hold*1000))
    return x, y

def click_loc(page, loc, steps=22):
    x, y = glide(page, loc, steps=steps)
    page.mouse.click(x, y)
    return x, y

def scroll_smooth(page, selector):
    page.evaluate("""(sel) => {
      const el = document.querySelector(sel);
      if (el) el.scrollIntoView({behavior:'smooth', block:'center'});
    }""", selector)
    page.wait_for_timeout(950)

def drag_slider(page, loc, target_frac):
    b = loc.bounding_box()
    y = b["y"] + b["height"]/2
    move_to(page, b["x"] + b["width"]*0.5, y)
    page.mouse.down()
    move_to(page, b["x"] + b["width"]*target_frac, y)
    page.mouse.up()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, headless=True,
        args=["--hide-scrollbars", "--force-device-scale-factor=1"])
    ctx = browser.new_context(viewport={"width": 1920, "height": 1080},
        record_video_dir=OUT, record_video_size={"width": 1920, "height": 1080})
    page = ctx.new_page()
    page.goto(URL)
    page.evaluate(CURSOR_JS)
    try:
        page.wait_for_selector("text=real (Open-Meteo)", timeout=9000)
    except Exception:
        print("rain settle timeout", flush=True)
    page.wait_for_timeout(1600)
    page.mouse.move(960, 540, steps=5)
    mark("ready_main")

    # giriş: grafik üzerinde dur (tooltip), sonra İzmir pinine tıkla
    chart = page.locator(".chart").first
    cx, cy = center(chart)
    move_to(page, cx - 150, cy - 20)
    page.wait_for_timeout(2400)
    mark("intro_hover_end")
    click_loc(page, page.locator('.leaflet-marker-icon[title*="Çiğli"]').first, steps=26)
    page.wait_for_timeout(2400)
    mark("izmir_end")

    # kör noktalar
    click_loc(page, page.locator("button", has_text="Blind spots").first, steps=24)
    page.wait_for_timeout(1300)
    click_loc(page, page.locator('.leaflet-marker-icon[title="cso"]').first, steps=26)
    page.wait_for_timeout(4600)
    mark("seg3_end")

    # popup'ı kapat (haritaya tıkla), Ankara'ya dön
    click_loc(page, page.locator(".map-panel").first, steps=18)
    page.wait_for_timeout(700)
    click_loc(page, page.locator('.leaflet-marker-icon[title*="Tatlar"]').first, steps=26)
    page.wait_for_timeout(1200)
    mark("back_ankara")

    # gecikme kutuları (yumuşak kaydırma) + kanıt popup
    scroll_smooth(page, ".lag-grid")
    page.wait_for_timeout(1200)
    mark("lagview_end")
    click_loc(page, page.locator("button", has_text="Alignment proof").first, steps=20)
    page.wait_for_timeout(9500)
    mark("seg4_end")
    click_loc(page, page.locator(".modal-top button", has_text="Close").first, steps=20)
    page.wait_for_timeout(700)

    # zaman kaydırıcısı: sürükle, oynat, bugüne dön; senaryolar
    scroll_smooth(page, ".scrub-panel")
    page.wait_for_timeout(600)
    drag_slider(page, page.locator(".scrub-input"), (60-29)/60)
    page.wait_for_timeout(900)
    click_loc(page, page.locator("button", has_text="Play the days").first, steps=20)
    page.wait_for_timeout(2600)
    click_loc(page, page.locator("button", has_text="Pause").first, steps=16)
    click_loc(page, page.locator("button", has_text="Back to today").first, steps=16)
    page.wait_for_timeout(900)
    scroll_smooth(page, ".scenario-bar")
    click_loc(page, page.locator(".scenario-bar .seg", has_text="Sudden spike").first, steps=20)
    page.wait_for_timeout(1100)
    click_loc(page, page.locator(".scenario-bar .seg", has_text="Raining").first, steps=16)
    page.wait_for_timeout(1100)
    mark("seg5_end")

    # grip sezonu: önce Intake rising (ribbon'da Diyarbakır çipi görünür), sonra çip + Flu
    scroll_smooth(page, ".scenario-bar")
    click_loc(page, page.locator(".scenario-bar .seg", has_text="Intake rising").first, steps=18)
    page.wait_for_timeout(900)
    try:
        click_loc(page, page.locator(".kpi-chip", has_text="Diyarbakır").first, steps=24)
        print("ribbon chip ok", flush=True)
    except Exception as e:
        print("chip fallback:", page.evaluate("""() => {
          const el = [...document.querySelectorAll('.leaflet-marker-icon')].find(e => (e.title||'').includes('Diyarbakır'));
          if (el) { el.click(); return 'marker clicked'; } return 'NF';
        }"""), flush=True)
    page.wait_for_timeout(1100)
    click_loc(page, page.locator(".scenario-bar .seg", has_text="Flu season").first, steps=18)
    page.wait_for_timeout(700)
    scroll_smooth(page, ".scrub-panel")
    drag_slider(page, page.locator(".scrub-input"), (76-29)/60)
    page.wait_for_timeout(1100)
    mark("flu_end")

    # serbest mod (Diyarbakır bugün, supply)
    click_loc(page, page.locator("button", has_text="Back to today").first, steps=16)
    page.wait_for_timeout(600)
    scroll_smooth(page, ".scenario-bar")
    click_loc(page, page.locator(".scenario-bar .seg", has_text="Intake rising").first, steps=18)
    page.wait_for_timeout(600)
    click_loc(page, page.locator("button", has_text="Free play").first, steps=18)
    page.wait_for_timeout(900)
    scroll_smooth(page, ".manual-panel")
    drag_slider(page, page.locator(".manual-input").nth(0), 150/180)
    page.wait_for_timeout(500)
    drag_slider(page, page.locator(".manual-input").nth(1), (80+50)/150)
    page.wait_for_timeout(500)
    drag_slider(page, page.locator(".manual-input").nth(2), 120/140)
    page.wait_for_timeout(800)
    mark("manual_end")
    page.wait_for_timeout(300)

    # olaya atla + jüri turu
    click_loc(page, page.locator(".event-row").first, steps=22)
    page.wait_for_timeout(900)
    mark("events_end")
    click_loc(page, page.locator("button", has_text="Jury tour").first, steps=24)
    page.wait_for_timeout(1200)
    mark("record_end")
    ctx.close()
    browser.close()

print(json.dumps(marks, indent=1))
print("videos:", glob.glob(OUT + "/*.webm"))
with open(r"C:\Users\efakmansoy\AppData\Local\Temp\opencode\vidmarks2.json", "w") as f:
    json.dump(marks, f)
