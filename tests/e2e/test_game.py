import functools
import http.server
import json
import os
import pathlib
import socketserver
import threading
import pytest
from playwright.sync_api import sync_playwright

ROOT_DIR = pathlib.Path(__file__).resolve().parents[2]
INDEX_HTML = ROOT_DIR / "index.html"
SCREENSHOT_DIR = os.environ.get("E2E_SCREENSHOT_DIR")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


@pytest.fixture(scope="module")
def game_server():
    handler = functools.partial(QuietHandler, directory=str(ROOT_DIR))
    with socketserver.TCPServer(("127.0.0.1", 0), handler) as httpd:
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{port}/index.html"
        finally:
            httpd.shutdown()


def attach_error_collectors(page):
    errors = []
    failed_requests = []
    page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
    page.on(
        "console",
        lambda msg: errors.append(f"console.{msg.type}: {msg.text}")
        if msg.type == "error"
        else None,
    )
    page.on(
        "requestfailed",
        lambda req: failed_requests.append(f"{req.method} {req.url}: {req.failure}"),
    )
    return errors, failed_requests


def test_file_protocol_standalone_boots_with_zero_errors():
    assert INDEX_HTML.exists(), "index.html must exist before E2E tests"
    file_url = INDEX_HTML.as_uri()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed_requests = attach_error_collectors(page)

        page.goto(file_url, wait_until="domcontentloaded")
        page.wait_for_selector("#gameCanvas")
        page.wait_for_timeout(250)

        box = page.locator("#gameCanvas").bounding_box()
        assert box is not None and box["width"] >= 1200 and box["height"] >= 700
        assert page.locator("#roundBanner").inner_text().find("RAUND 1") != -1
        assert errors == [], f"Unexpected file:// console/page errors: {errors}"
        assert failed_requests == [], f"Unexpected file:// network failures: {failed_requests}"
        browser.close()


def test_desktop_gameplay_menu_arcade_workshop_and_persistence(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed_requests = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")

        # 1. Start from READY with Space, then fire once
        page.keyboard.press("Space")
        page.wait_for_timeout(120)
        page.keyboard.press("Space")
        page.wait_for_timeout(180)
        p1_buff = page.locator("#blueBuffText").inner_text()
        assert "MERMİ:" in p1_buff or "DOLDURULUYOR" in p1_buff

        # Toggle SFX and Music buttons safely
        page.locator("#btnSfx").click()
        assert "KAPALI" in page.locator("#sfxLabel").inner_text()
        page.locator("#btnMusic").click()
        assert "AÇIK" in page.locator("#musicLabel").inner_text()

        # 2. Open pause menu & verify dirty-draft warning mid-match
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        assert page.locator("#menuDirtyNote").is_visible() is False

        page.locator('#weaponSelect button[data-val="ROCKET"]').click()
        assert page.locator("#menuDirtyNote").is_visible() is True

        # Resume must preserve match unchanged (dirty changes discarded)
        page.locator("#btnResumeMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")

        # 3. Re-open menu -> inspect Workshop & Achievements tab -> start Arcade Cup
        page.locator("#btnMenu").click()
        page.locator("#tabBtnWorkshop").click()
        assert page.locator("#themeGrid .theme-item").count() == 6
        assert page.locator("#p2ThemeGrid .p2-theme-item").count() == 6
        assert page.locator("#codexGrid .codex-item").count() == 8
        assert page.locator("#synergiesList .synergy-card").count() == 4
        assert page.locator("#achievementsList .ach-item").count() == 14

        page.locator("#btnReduceMotion").click()
        assert page.locator("#reduceMotionLabel").inner_text() == "AÇIK"

        page.locator("#tabBtnMatch").click()
        page.locator('#modeSelect button[data-val="ARCADE"]').click()
        page.locator('#mutatorSelect button[data-val="CHAOS_BOUNCE"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_timeout(200)

        assert page.locator("#arcadeStageBanner").is_visible() is True
        assert "AŞAMA 1" in page.locator("#arcadeStageBanner").inner_text()

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_desktop_arcade.png"))

        # 4. Reload and verify localStorage v2 persistence
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(180)
        assert page.locator("#arcadeStageBanner").is_visible() is True
        assert "KAPALI" in page.locator("#sfxLabel").inner_text()

        raw_v2 = page.evaluate("localStorage.getItem('pistol_wars_overdrive_v2')")
        assert raw_v2 is not None
        saved = json.loads(raw_v2)
        assert saved["config"]["mode"] == "ARCADE"
        assert saved["config"]["mutator"] == "CHAOS_BOUNCE"
        assert saved["reduceMotion"] is True

        # 5. Switch to SURVIVAL (Hayatta Kalma) mode and verify Wave/Lives HUD
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator('#modeSelect button[data-val="SURVIVAL"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_timeout(180)

        assert "DALGA 1" in page.locator("#roundLabel").inner_text()
        assert "CAN (3/3)" in page.locator("#winTargetLabel").inner_text()
        assert "HAYATTA KALMA" in page.locator("#arcadeStageBanner").inner_text()

        assert errors == [], f"Desktop console/page errors: {errors}"
        assert failed_requests == [], f"Desktop failed requests: {failed_requests}"
        browser.close()


def test_mobile_390x844_touch_layout_has_no_overlap_or_overflow(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(
            viewport={"width": 390, "height": 844},
            has_touch=True,
            is_mobile=True,
        )
        page = context.new_page()
        errors, failed_requests = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")
        page.wait_for_timeout(200)

        metrics = page.evaluate(
            """() => {
                const blue = document.getElementById('blueCard').getBoundingClientRect();
                const red = document.getElementById('redCard').getBoundingClientRect();
                const center = document.querySelector('.center-hud').getBoundingClientRect();
                const overlapBlueRed = !(blue.right <= red.left + 1 || red.right <= blue.left + 1 || blue.bottom <= red.top + 1 || red.bottom <= blue.top + 1);
                const overlapBlueCenter = !(blue.right <= center.left + 1 || center.right <= blue.left + 1 || blue.bottom <= center.top + 1 || center.bottom <= blue.top + 1);
                return {
                    scrollWidth: document.documentElement.scrollWidth,
                    innerWidth: window.innerWidth,
                    blue: { left: blue.left, right: blue.right, top: blue.top, bottom: blue.bottom },
                    red: { left: red.left, right: red.right, top: red.top, bottom: red.bottom },
                    center: { left: center.left, right: center.right, top: center.top, bottom: center.bottom },
                    overlapBlueRed,
                    overlapBlueCenter
                };
            }"""
        )

        assert metrics["scrollWidth"] <= metrics["innerWidth"], f"Horizontal overflow on mobile: {metrics}"
        assert metrics["overlapBlueRed"] is False, f"Blue/Red cards overlap on 390x844: {metrics}"
        assert metrics["overlapBlueCenter"] is False, f"Blue/Center HUD overlaps on 390x844: {metrics}"

        # Tap canvas to start from READY, then tap again to fire
        page.touchscreen.tap(120, 420)
        page.wait_for_timeout(120)
        page.touchscreen.tap(120, 420)
        page.wait_for_timeout(150)

        # Open menu on mobile & verify modal fits viewport cleanly
        page.locator("#btnMenu").tap()
        page.wait_for_selector("#menuModal:not(.hidden)")
        modal_box = page.locator("#menuModal .menu-card").bounding_box()
        assert modal_box is not None
        assert modal_box["width"] <= 390
        assert modal_box["height"] <= 844

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_mobile_menu.png"))

        page.locator("#btnResumeMatch").tap()
        page.locator("#menuModal").wait_for(state="hidden")

        if SCREENSHOT_DIR:
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_mobile_arena.png"))

        assert errors == [], f"Mobile console/page errors: {errors}"
        assert failed_requests == [], f"Mobile failed requests: {failed_requests}"
        browser.close()


def test_mobile_landscape_844x390_keeps_sticky_actions_visible(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(
            viewport={"width": 844, "height": 390},
            has_touch=True,
            is_mobile=True,
        )
        page = context.new_page()
        errors, failed_requests = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")
        page.locator("#btnMenu").tap()
        page.wait_for_selector("#menuModal:not(.hidden)")

        card_box = page.locator("#menuModal .menu-card").bounding_box()
        start_btn_box = page.locator("#btnStartMatch").bounding_box()
        assert card_box is not None and start_btn_box is not None
        assert card_box["height"] <= 390
        assert start_btn_box["y"] + start_btn_box["height"] <= 390, "Primary action button must stay visible in landscape"
        assert errors == []
        assert failed_requests == []
        browser.close()


def test_overdrive_card_draft_and_2p_mode_in_real_combat(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed_requests = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")

        # 1. Start CARDS duel vs GOD AI with RAILGUN on CYBER and wait for natural round defeat
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator('#modeSelect button[data-val="AI"]').click()
        page.locator('#ruleSelect button[data-val="CARDS"]').click()
        page.locator('#aiSelect button[data-val="GOD"]').click()
        page.locator('#weaponSelect button[data-val="RAILGUN"]').click()
        page.locator('#arenaSelect button[data-val="CYBER"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")

        # Player stays idle while GOD AI fires lethal railgun -> triggers CARD_DRAFT naturally
        page.wait_for_selector("#cardDraftModal:not(.hidden)", timeout=25000)
        assert page.locator("#draftCardsGrid .draft-card").count() == 3

        # Pick first card via Digit1 hotkey
        page.keyboard.press("Digit1")
        page.locator("#cardDraftModal").wait_for(state="hidden")
        assert page.locator("#blueCardsRow .card-chip").count() == 1
        assert page.locator("#roundLabel").inner_text() == "RAUND 2"

        # 2. Switch to 2P Couch mode and verify P2 controls indicator & P2 firing
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator('#modeSelect button[data-val="PVP"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")

        assert page.locator("#p2ControlHint").is_visible() is True
        page.keyboard.press("Enter")
        page.wait_for_timeout(150)
        p2_buff = page.locator("#redBuffText").inner_text()
        assert "MERMİ:" in p2_buff or "DOLDURULUYOR" in p2_buff

        assert errors == []
        assert failed_requests == []
        browser.close()


def test_trials_training_portals_codex_and_sliders(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed_requests = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")

        # 1. Workshop: Codex SVG, Synergies, P2 Themes, and Split Volume Sliders
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator("#tabBtnWorkshop").click()
        assert page.locator("#codexGrid .codex-item img.codex-svg").count() == 8
        assert page.evaluate(
            "Array.from(document.querySelectorAll('#codexGrid img.codex-svg')).every(img => img.complete && img.naturalWidth > 0)"
        ) is True
        assert page.locator("#synergiesList .synergy-card").count() == 4
        assert page.locator("#p2ThemeGrid .p2-theme-item").count() == 6

        page.locator("#sfxVolumeSlider").evaluate(
            "el => { el.value = '45'; el.dispatchEvent(new Event('input', { bubbles: true })); }"
        )
        page.locator("#musicVolumeSlider").evaluate(
            "el => { el.value = '20'; el.dispatchEvent(new Event('input', { bubbles: true })); }"
        )
        assert page.locator("#sfxVolumeVal").inner_text() == "%45"
        assert page.locator("#musicVolumeVal").inner_text() == "%20"

        # 2. TRIALS mode Stage 2 selection & HUD
        page.locator("#tabBtnMatch").click()
        page.locator('#modeSelect button[data-val="TRIALS"]').click()
        assert page.locator("#trialsPickerBlock").is_visible() is True
        assert page.locator("#trialsStageGrid .trial-stage-btn").count() == 8
        page.locator('#trialsStageGrid button[data-trial-idx="1"]').click()
        assert "AÇI MÜHENDİSİ" in page.locator("#trialsDescNote").inner_text()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_timeout(150)

        assert "GÖREV 2" in page.locator("#arcadeStageBanner").inner_text()
        assert "ÇAYLAK AI" in page.locator("#redNameLabel").inner_text()
        assert "MAGNUM" in page.locator("#blueWeaponBadge").inner_text()

        # 3. TRAINING (Poligon) sandbox on PORTAL_LAB with live weapon + card equip
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator('#modeSelect button[data-val="TRAINING"]').click()
        page.locator('#arenaSelect button[data-val="PORTAL_LAB"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_selector("#trainingBar:not(.hidden)")

        page.locator('#trainingWeaponsRow button[data-weapon-key="RAILGUN"]').click()
        assert "RAILGUN" in page.locator("#blueWeaponBadge").inner_text()
        page.locator("#btnTrainingAddCard").click()
        assert page.locator("#blueCardsRow .card-chip").count() == 1
        page.keyboard.press("Space")
        page.wait_for_timeout(120)
        page.locator("#btnTrainingDummy").click()
        assert "AÇIK" in page.locator("#btnTrainingDummy").inner_text()

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_desktop_training_portals.png"))

        # 4. REACTOR arena smoke verification
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator('#modeSelect button[data-val="AI"]').click()
        page.locator('#arenaSelect button[data-val="REACTOR"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_timeout(220)

        if SCREENSHOT_DIR:
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_desktop_reactor.png"))

        assert errors == [], f"Trials/Training/Portals errors: {errors}"
        assert failed_requests == [], f"Trials/Training/Portals failed requests: {failed_requests}"
        browser.close()


def test_killcam_replay_and_two_tab_p2p_broadcast(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        host_page = context.new_page()
        errors_host, failed_host = attach_error_collectors(host_page)

        host_page.goto(game_server, wait_until="networkidle")
        host_page.wait_for_selector("#hud")

        # Part A: Trigger real AI match over fast sudden death to unlock Killcam Replay
        host_page.locator("#btnMenu").click()
        host_page.wait_for_selector("#menuModal:not(.hidden)")
        host_page.locator('#modeSelect button[data-val="AI"]').click()
        host_page.locator('#ruleSelect button[data-val="CLASSIC"]').click()
        host_page.locator('#aiSelect button[data-val="GOD"]').click()
        host_page.locator('#mutatorSelect button[data-val="FAST_SUDDEN"]').click()
        host_page.locator('#weaponSelect button[data-val="SMG"]').click()
        host_page.locator('#arenaSelect button[data-val="CYBER"]').click()
        host_page.locator('#scoreSelect button[data-val="3"]').click()
        host_page.locator("#btnStartMatch").click()
        host_page.locator("#menuModal").wait_for(state="hidden")

        # Wait for AI to win 3 fast rounds under FAST_SUDDEN CYBER SMG
        host_page.wait_for_selector("#gameOverModal:not(.hidden)", timeout=45000)
        assert host_page.locator("#btnKillcamReplay").is_visible() is True
        host_page.locator("#btnKillcamReplay").click()
        host_page.locator("#gameOverModal").wait_for(state="hidden")
        host_page.wait_for_timeout(250)
        # Skip remaining replay by pressing Space -> GameOver modal restores cleanly
        host_page.keyboard.press("Space")
        host_page.wait_for_selector("#gameOverModal:not(.hidden)", timeout=3000)

        # Part B: Two-tab BroadcastChannel Online 1v1 P2P synchronization
        host_page.locator("#btnOpenConfigFromEnd").click()
        host_page.wait_for_selector("#menuModal:not(.hidden)")
        host_page.locator('#modeSelect button[data-val="P2P"]').click()
        assert host_page.locator("#p2pRoomBlock").is_visible() is True
        host_page.locator("#p2pRoomCodeInput").fill("PW2026")
        host_page.locator("#btnP2pHostLocal").click()
        host_page.wait_for_function(
            "() => document.getElementById('p2pStatusLine')?.textContent?.includes('PW2026')"
        )

        guest_page = context.new_page()
        errors_guest, failed_guest = attach_error_collectors(guest_page)
        guest_page.goto(game_server, wait_until="networkidle")
        guest_page.wait_for_selector("#hud")

        guest_page.locator("#btnMenu").click()
        guest_page.wait_for_selector("#menuModal:not(.hidden)")
        guest_page.locator('#modeSelect button[data-val="P2P"]').click()
        guest_page.locator("#p2pRoomCodeInput").fill("PW2026")
        guest_page.locator("#btnP2pJoinLocal").click()

        # Both peers reach CONNECTED state and automatically exit menu into live P2P match
        host_page.locator("#menuModal").wait_for(state="hidden", timeout=5000)
        guest_page.locator("#menuModal").wait_for(state="hidden", timeout=5000)
        host_page.wait_for_function(
            "() => document.getElementById('arcadeStageBanner')?.textContent?.includes('ONLINE 1v1')"
        )
        guest_page.wait_for_function(
            "() => document.getElementById('arcadeStageBanner')?.textContent?.includes('ONLINE 1v1')"
        )

        # Guest fires via Space -> Host simulates Red Gun shot and mirrors synced ammo back to Guest
        before_red = host_page.locator("#redBuffText").inner_text()
        guest_page.keyboard.press("Space")
        host_page.wait_for_timeout(200)
        host_red_buff = host_page.locator("#redBuffText").inner_text()
        guest_red_buff = guest_page.locator("#redBuffText").inner_text()
        assert host_red_buff != before_red, f"Expected remote fire to consume ammo from {before_red}, got {host_red_buff}"
        assert ("9/10" in host_red_buff or "DOLDURULUYOR" in host_red_buff), f"Host failed to receive remote shot: {host_red_buff}"
        assert ("9/10" in guest_red_buff or "DOLDURULUYOR" in guest_red_buff), f"Guest failed to receive synced ammo: {guest_red_buff}"

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            host_page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_desktop_p2p.png"))

        assert errors_host == [], f"Host errors: {errors_host}"
        assert failed_host == [], f"Host failed requests: {failed_host}"
        assert errors_guest == [], f"Guest errors: {errors_guest}"
        assert failed_guest == [], f"Guest failed requests: {failed_guest}"
        browser.close()


def test_language_switch_colorblind_daily_boss_rush_presets_and_split_guide(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")

        # Switch TR -> EN live and verify UI + Workshop + Achievements localization
        page.locator('#langToggleGroup button[data-lang="en"]').click()
        assert page.locator("#tabBtnMatch").inner_text() == "MATCH & WEAPONS"
        assert page.locator("#tabBtnWorkshop").inner_text() == "WORKSHOP & STATS"

        page.locator("#tabBtnWorkshop").click()
        assert page.locator("#btnColorblind").is_visible() is True
        page.locator("#btnColorblind").click()
        assert page.locator("#colorblindLabel").inner_text() == "ON"
        assert page.evaluate("document.body.classList.contains('colorblind-mode')") is True
        assert page.locator("#achievementsList .ach-item").count() == 14
        assert "Daily Conqueror" in page.locator("#achievementsList").inner_text()

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_en_workshop.png"))

        # Switch back to Match tab, verify DAILY, BOSS_RUSH, and Custom Presets
        page.locator("#tabBtnMatch").click()
        page.locator('#modeSelect button[data-val="DAILY"]').click()
        assert page.locator("#dailyPickerBlock").is_visible() is True
        assert page.locator("#dailyStagePreview .daily-stage-chip").count() == 3
        assert "SEED:" in page.locator("#dailyMetaLine").inner_text()

        page.locator('#modeSelect button[data-val="BOSS_RUSH"]').click()
        assert page.locator("#bossRushBlock").is_visible() is True
        assert page.locator("#bossRushPreview .boss-rush-card").count() == 3

        page.locator('#presetsGrid button[data-preset-id="ROCKET_MAYHEM"]').click()
        assert "selected" in page.locator('#modeSelect button[data-val="AI"]').get_attribute("class")
        assert "selected" in page.locator('#weaponSelect button[data-val="ROCKET"]').get_attribute("class")
        assert "selected" in page.locator('#arenaSelect button[data-val="REACTOR"]').get_attribute("class")

        # Start PVP to verify timed #p2SplitGuide overlay & EN persistence across reload
        page.locator('#modeSelect button[data-val="PVP"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        assert page.locator("#p2SplitGuide").is_visible() is True

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_pvp_split_en.png"))

        page.reload(wait_until="networkidle")
        page.wait_for_timeout(180)
        assert page.locator("#btnMenu").inner_text().strip() == "SETTINGS"
        saved = json.loads(page.evaluate("localStorage.getItem('pistol_wars_overdrive_v2')"))
        assert saved["lang"] == "en"
        assert saved["colorblindMode"] is True

        assert errors == [], f"Console/Page errors: {errors}"
        assert failed == [], f"Failed requests: {failed}"
        browser.close()


def test_dist_web_pwa_manifest_and_service_worker():
    dist_web = ROOT_DIR / "dist" / "web"
    assert (dist_web / "index.html").exists()
    assert (dist_web / "manifest.webmanifest").exists()
    assert (dist_web / "sw.js").exists()

    handler = functools.partial(QuietHandler, directory=str(dist_web))
    with socketserver.TCPServer(("127.0.0.1", 0), handler) as httpd:
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch()
                context = browser.new_context(viewport={"width": 1280, "height": 720})
                page = context.new_page()
                errors, failed = attach_error_collectors(page)

                page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                manifest_res = page.evaluate(
                    "async () => { const r = await fetch('./manifest.webmanifest'); return { status: r.status, body: await r.json() }; }"
                )
                assert manifest_res["status"] == 200
                assert manifest_res["body"]["short_name"] == "Pistol Wars"

                sw_url = page.evaluate(
                    "async () => { const reg = await navigator.serviceWorker.ready; return reg.active?.scriptURL || ''; }"
                )
                assert sw_url.endswith("/sw.js"), f"Expected active SW scriptURL, got {sw_url}"

                assert errors == [], f"PWA Console/Page errors: {errors}"
                assert failed == [], f"PWA Failed requests: {failed}"
                browser.close()
        finally:
            httpd.shutdown()


def test_simultaneous_2p_space_arrowup_and_faz10_features(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")

        # 1. Start 2P PVP with PISTOL (6-round mag) and test simultaneous Space + ArrowUp from READY
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator('#modeSelect button[data-val="PVP"]').click()
        page.locator('#weaponSelect button[data-val="PISTOL"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")

        assert "6/6" in page.locator("#blueBuffText").inner_text()
        assert "6/6" in page.locator("#redBuffText").inner_text()

        # Hold Space and ArrowUp simultaneously from READY state -> BOTH P1 and P2 must fire!
        page.keyboard.down("Space")
        page.keyboard.down("ArrowUp")
        page.wait_for_timeout(160)
        page.keyboard.up("ArrowUp")
        page.keyboard.up("Space")
        page.wait_for_timeout(80)

        p1_after_ready = page.locator("#blueBuffText").inner_text()
        p2_after_ready = page.locator("#redBuffText").inner_text()
        assert "5/6" in p1_after_ready, f"Expected P1 to fire on Space+ArrowUp, got {p1_after_ready}"
        assert "5/6" in p2_after_ready, f"Expected P2 to fire on Space+ArrowUp, got {p2_after_ready}"

        # 2. Click #btnSfx mid-match (previously trapped Space focus!), then fire Space+ArrowUp again
        sfx_before = page.locator("#sfxLabel").inner_text()
        page.locator("#btnSfx").click()
        assert page.locator("#sfxLabel").inner_text() != sfx_before
        page.wait_for_timeout(240)

        page.keyboard.down("Space")
        page.keyboard.down("ArrowUp")
        page.wait_for_timeout(140)
        page.keyboard.up("ArrowUp")
        page.keyboard.up("Space")
        page.wait_for_timeout(80)

        assert "4/6" in page.locator("#blueBuffText").inner_text(), "P1 shot failed after #btnSfx click (focus trap)"
        assert "4/6" in page.locator("#redBuffText").inner_text(), "P2 shot failed after #btnSfx click"
        assert page.locator("#sfxLabel").inner_text() != sfx_before, "Space must not re-toggle #btnSfx"

        # 3. Verify Training <select> does not trap Space after selection
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator('#modeSelect button[data-val="TRAINING"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_selector("#trainingBar:not(.hidden)")

        page.locator("#trainingCardSelect").select_option(index=1)
        page.locator("#btnTrainingAddCard").click()
        before_tr_ammo = page.locator("#blueBuffText").inner_text()
        page.keyboard.press("Space")
        page.wait_for_timeout(140)
        assert page.locator("#blueBuffText").inner_text() != before_tr_ammo, "Training select/button trapped Space"

        # 4. Select SLIPSTREAM + CHAOS_ROULETTE + LADDER + WIDE_AL preset and run live 2P Key Test
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator('#modeSelect button[data-val="PVP"]').click()
        page.locator('#mutatorSelect button[data-val="CHAOS_ROULETTE"]').click()
        page.locator('#weaponSelect button[data-val="LADDER"]').click()
        page.locator('#arenaSelect button[data-val="SLIPSTREAM"]').click()
        page.locator('#keyPresetSelect button[data-val="WIDE_AL"]').click()

        page.keyboard.down("KeyA")
        page.keyboard.down("KeyL")
        page.wait_for_timeout(100)
        badge_cls = page.locator("#keyTestBadge").get_attribute("class") or ""
        assert "both-ok" in badge_cls, f"Expected keyTestBadge .both-ok on KeyA+KeyL, got {badge_cls}"
        page.keyboard.up("KeyL")
        page.keyboard.up("KeyA")

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz10_menu_presets.png"))

        # Check EN volume formatting (suffix % in EN vs prefix % in TR)
        page.locator('#langToggleGroup button[data-lang="en"]').click()
        page.locator("#tabBtnWorkshop").click()
        page.locator("#sfxVolumeSlider").evaluate(
            "el => { el.value = '45'; el.dispatchEvent(new Event('input', { bubbles: true })); }"
        )
        assert page.locator("#sfxVolumeVal").inner_text() == "45%"

        page.locator("#tabBtnMatch").click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_timeout(180)

        assert page.locator("#p1KeyPill").inner_text().strip() == "A / SPACE"
        assert page.locator("#p2KeyPill").inner_text().strip() == "L / ↑"

        # Verify WIDE_AL simultaneous A + L fires both players on SLIPSTREAM
        before_slip_p1 = page.locator("#blueBuffText").inner_text()
        before_slip_p2 = page.locator("#redBuffText").inner_text()
        page.keyboard.down("KeyA")
        page.keyboard.down("KeyL")
        page.wait_for_timeout(150)
        page.keyboard.up("KeyL")
        page.keyboard.up("KeyA")
        page.wait_for_timeout(80)
        assert page.locator("#blueBuffText").inner_text() != before_slip_p1, "KeyA failed to fire P1 under WIDE_AL"
        assert page.locator("#redBuffText").inner_text() != before_slip_p2, "KeyL failed to fire P2 under WIDE_AL"

        if SCREENSHOT_DIR:
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz10_slipstream.png"))

        assert errors == [], f"Faz 10 Console/Page errors: {errors}"
        assert failed == [], f"Faz 10 Failed requests: {failed}"
        browser.close()


