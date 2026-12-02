import functools
import http.server
import json
import os
import pathlib
import socketserver
import threading
import pytest
from playwright.sync_api import expect, sync_playwright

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

        # Toggle SFX and Music buttons safely while AI is paused in READY
        page.locator("#btnSfx").click()
        assert "KAPALI" in page.locator("#sfxLabel").inner_text()
        page.locator("#btnMusic").click()
        assert "AÇIK" in page.locator("#musicLabel").inner_text()

        # 1. Start from READY with Space, then fire once inside spawn-protect
        page.keyboard.press("Space")
        page.wait_for_timeout(120)
        page.keyboard.press("Space")
        page.wait_for_timeout(180)
        p1_buff = page.locator("#blueBuffText").inner_text()
        assert "MERMİ:" in p1_buff or "DOLDURULUYOR" in p1_buff

        # 2. Open pause menu & verify dirty-draft warning + context-aware summary mid-match
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        assert page.locator("#menuDirtyNote").is_visible() is False
        assert page.locator("#menuSummaryCard").is_visible() is True
        assert page.locator("#keyPresetBlock").is_visible() is False

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_desktop_menu.png"))

        page.locator('#weaponSelect button[data-val="ROCKET"]').click()
        assert page.locator("#menuDirtyNote").is_visible() is True
        assert "HYDRA ROKET" in page.locator("#menuSummaryChips").inner_text()

        # Resume must preserve match unchanged (dirty changes discarded)
        page.locator("#btnResumeMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")

        # 3. Re-open menu -> inspect Workshop & Achievements tab -> start Arcade Cup
        page.locator("#btnMenu").click()
        page.locator("#tabBtnWorkshop").click()
        assert page.locator("#themeGrid .theme-item").count() == 6
        assert page.locator("#p2ThemeGrid .p2-theme-item").count() == 6
        assert page.locator("#codexGrid .codex-item").count() == 12
        assert page.locator("#synergiesList .synergy-card").count() == 21
        assert page.locator("#achievementsList .ach-item").count() == 20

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
        assert page.locator("#codexGrid .codex-item img.codex-svg").count() == 12
        assert page.evaluate(
            "Array.from(document.querySelectorAll('#codexGrid img.codex-svg')).every(img => img.complete && img.naturalWidth > 0)"
        ) is True
        assert page.locator("#synergiesList .synergy-card").count() == 21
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
        assert page.locator("#trialsStageGrid .trial-stage-btn").count() == 12
        page.locator('#trialsStageGrid button[data-trial-idx="1"]').click()
        assert "AÇI MÜHENDİSİ" in page.locator("#trialsDescNote").inner_text()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_timeout(150)

        assert "GÖREV 2" in page.locator("#arcadeStageBanner").inner_text()
        assert "ÇAYLAK AI" in page.locator("#redNameLabel").inner_text()
        assert "MAGNUM" in page.locator("#blueWeaponBadge").inner_text()

        # 3. TRAINING (Poligon) sandbox on PORTAL_LAB with live weapon + card equip
        if page.locator("#gameOverModal").is_visible():
            page.locator("#btnOpenConfigFromEnd").click()
        else:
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
        page.locator("#btnTrainingDummy").click()
        assert "KAÇIN" in page.locator("#btnTrainingDummy").inner_text()
        page.locator("#btnTrainingDummyShield").click()
        assert "AÇIK" in page.locator("#btnTrainingDummyShield").inner_text()
        page.locator("#trainingDummyWeaponSelect").select_option("SHOTGUN")
        assert "HELLFIRE" in page.locator("#redWeaponBadge").inner_text() or "SHOTGUN" in page.locator("#redWeaponBadge").inner_text()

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
        host_page.wait_for_selector("#replayControls:not(.hidden)", timeout=3000)
        host_page.locator('#replayControls button[data-spd="0.25"]').click()
        assert "active" in (host_page.locator('#replayControls button[data-spd="0.25"]').get_attribute("class") or "")
        host_page.wait_for_timeout(200)
        # Skip remaining replay by pressing Space -> GameOver modal restores cleanly
        host_page.keyboard.press("Space")
        host_page.wait_for_selector("#gameOverModal:not(.hidden)", timeout=3000)
        assert host_page.locator("#statFastReloads").is_visible() is True
        assert host_page.locator("#statStyleKills").is_visible() is True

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
        assert page.locator("#achievementsList .ach-item").count() == 20
        assert "Daily Conqueror" in page.locator("#achievementsList").inner_text()

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_en_workshop.png"))

        # Switch back to Match tab, verify DAILY, BOSS_RUSH, and Custom Presets
        page.locator("#tabBtnMatch").click()
        page.locator('#modeSelect button[data-val="DAILY"]').click()
        assert page.locator("#dailyPickerBlock").is_visible() is True
        assert page.locator("#aiDiffBlock").is_visible() is False
        assert page.locator("#weaponBlock").is_visible() is False
        assert page.locator("#arenaScoreBlock").is_visible() is False
        assert "DAILY RUN" in page.locator("#menuSummaryMode").inner_text()
        assert page.locator("#dailyStagePreview .daily-stage-chip").count() == 3
        assert "SEED:" in page.locator("#dailyMetaLine").inner_text()

        page.locator('#modeSelect button[data-val="BOSS_RUSH"]').click()
        assert page.locator("#bossRushBlock").is_visible() is True
        assert "BOSS RUSH" in page.locator("#menuSummaryMode").inner_text()
        assert page.locator("#bossRushPreview .boss-rush-card").count() == 5

        page.locator('#presetsGrid button[data-preset-id="ROCKET_MAYHEM"]').click()
        assert page.locator("#weaponBlock").is_visible() is True
        assert page.locator("#arenaScoreBlock").is_visible() is True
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

        # 1. Start 2P PVP (CLASSIC + FOUNDRY bumper) with PISTOL (6-round mag) and test simultaneous Space + ArrowUp
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator('#modeSelect button[data-val="PVP"]').click()
        page.locator('#ruleSelect button[data-val="CLASSIC"]').click()
        page.locator('#arenaSelect button[data-val="FOUNDRY"]').click()
        page.locator('#weaponSelect button[data-val="PISTOL"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")

        assert "6/6" in page.locator("#blueBuffText").inner_text()
        assert "6/6" in page.locator("#redBuffText").inner_text()

        # Hold Space and ArrowUp simultaneously -> BOTH P1 and P2 must fire without misfiring Focus Shot
        page.keyboard.down("Space")
        page.keyboard.down("ArrowUp")
        page.wait_for_timeout(45)
        page.keyboard.up("ArrowUp")
        page.keyboard.up("Space")

        expect(page.locator("#blueBuffText")).to_contain_text("5/6")
        expect(page.locator("#redBuffText")).to_contain_text("5/6")

        # 2. Click #btnSfx mid-match (previously trapped Space focus!), then fire Space+ArrowUp again
        sfx_before = page.locator("#sfxLabel").inner_text()
        page.locator("#btnSfx").click()
        assert page.locator("#sfxLabel").inner_text() != sfx_before
        page.wait_for_timeout(240)

        page.keyboard.down("Space")
        page.keyboard.down("ArrowUp")
        page.wait_for_timeout(45)
        page.keyboard.up("ArrowUp")
        page.keyboard.up("Space")

        expect(page.locator("#blueBuffText")).to_contain_text("4/6")
        expect(page.locator("#redBuffText")).to_contain_text("4/6")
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
        expect(page.locator("#blueBuffText")).not_to_have_text(before_tr_ammo)

        # 4. Select SLIPSTREAM + CHAOS_ROULETTE + LADDER + WIDE_AL preset and run live 2P Key Test
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator('#modeSelect button[data-val="PVP"]').click()
        assert page.locator("#keyPresetBlock").is_visible() is True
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

        # Verify WebGL2 Visual Engine Mode toggle (ULTRA GPU -> ARCADE CRT -> CLEAN 2D)
        assert page.locator("#glPostCanvas").count() == 1
        assert page.locator("#gfxModeLabel").inner_text().strip() == "ULTRA GPU"
        page.locator("#btnGfxMode").click()
        assert page.locator("#gfxModeLabel").inner_text().strip() == "ARCADE CRT"
        page.locator("#btnGfxMode").click()
        assert page.locator("#gfxModeLabel").inner_text().strip() == "CLEAN 2D"
        page.locator("#btnGfxMode").click()
        assert page.locator("#gfxModeLabel").inner_text().strip() == "ULTRA GPU"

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
        expect(page.locator("#blueBuffText")).not_to_have_text(before_slip_p1)
        expect(page.locator("#redBuffText")).not_to_have_text(before_slip_p2)
        page.keyboard.up("KeyL")
        page.keyboard.up("KeyA")

        if SCREENSHOT_DIR:
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz10_slipstream.png"))

        assert errors == [], f"Faz 10 Console/Page errors: {errors}"
        assert failed == [], f"Faz 10 Failed requests: {failed}"
        browser.close()


def test_share_url_tournament_and_killcam_export(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 720}, accept_downloads=True)

        # 1. Verify #offer=PW1:... URL opens P2P advanced offer panel cleanly with token pre-filled
        offer_page = context.new_page()
        offer_errors, offer_failed = attach_error_collectors(offer_page)
        offer_token = "PW1:eyJ0eXBlIjoib2ZmZXIiLCJzZHAiOiJ2PTBcclxuIn0="
        offer_page.goto(f"{game_server}#mode=P2P&offer={offer_token}", wait_until="networkidle")
        offer_page.wait_for_selector("#menuModal:not(.hidden)")
        assert "selected" in (offer_page.locator('#modeSelect button[data-val="P2P"]').get_attribute("class") or "")
        assert offer_page.locator("#p2pRoomBlock").is_visible() is True
        assert offer_page.locator("#p2pSignalText").input_value() == offer_token
        assert offer_errors == [], f"Offer URL console errors: {offer_errors}"
        assert offer_failed == [], f"Offer URL failed requests: {offer_failed}"
        offer_page.close()

        # 2. Verify Shareable Rule/Seed/Tournament URL boots cleanly into 4P Tournament Match 1
        page = context.new_page()
        errors, failed = attach_error_collectors(page)
        share_url = f"{game_server}#mode=TOURNAMENT&arena=CYBER&weapon=PISTOL&rule=CLASSIC&mut=FAST_SUDDEN&win=2&seed=4242&tsize=4&players=Ali,Veli,Ayse,Can"
        page.goto(share_url, wait_until="networkidle")
        page.wait_for_selector("#hud")

        assert page.locator("#blueNameLabel").text_content().strip() == "Ali"
        assert page.locator("#redNameLabel").text_content().strip() == "Veli"
        assert "YARI FİNAL" in page.locator("#arcadeStageBanner").inner_text()
        assert "HEDEF: 2" in page.locator("#winTargetLabel").inner_text()
        assert "VIPER" in page.locator("#blueWeaponBadge").inner_text()

        # Open Settings -> verify bracket UI (4P = 3 cards, 8P = 7 cards), typing safety, and Challenge Link button
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        assert page.locator("#tournamentBlock").is_visible() is True
        assert page.locator("#tournamentPreviewBracket .tournament-match-card").count() == 3

        page.locator('#tournamentSizeSelect button[data-val="8"]').click()
        assert page.locator("#tournamentPreviewBracket .tournament-match-card").count() == 7
        page.locator('#tournamentSizeSelect button[data-val="4"]').click()
        assert page.locator("#tournamentPreviewBracket .tournament-match-card").count() == 3

        # Typing W/A/L/Space in player names input must NOT fire or close menu
        page.locator("#tournamentPlayersInput").fill("Ali, Veli, Ayse, Can")
        assert page.locator("#menuModal").is_visible() is True

        page.locator("#btnCopyRuleLink").click()
        page.wait_for_selector("#menuShareNote:not(.hidden)")
        assert "seed=4242" in page.locator("#menuShareNote").inner_text()

        # Start Tournament Match 1
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        assert page.locator("#p2SplitGuide").is_visible() is True

        # Active exchange until Match 1 (Ali vs Veli) reaches Game Over (FAST_SUDDEN + win=2)
        for _ in range(120):
            if page.locator("#gameOverModal").is_visible():
                break
            page.keyboard.press("Space")
            page.wait_for_timeout(120)
            if page.locator("#gameOverModal").is_visible():
                break
            page.keyboard.press("ArrowUp")
            page.wait_for_timeout(180)

        page.wait_for_selector("#gameOverModal:not(.hidden)", timeout=15000)
        assert page.locator("#tournamentEndWrap").is_visible() is True
        assert page.locator("#tournamentEndBracket .tournament-match-card").count() == 3
        assert page.locator("#btnNextStage").is_visible() is True
        assert page.locator("#btnExportKillcam").is_visible() is True

        # Verify Killcam Clip Export produces a non-empty .webm or .json fallback download cleanly
        with page.expect_download(timeout=20000) as download_info:
            page.locator("#btnExportKillcam").click()
        dl = download_info.value
        assert dl.suggested_filename.startswith("pistol-wars-killcam-")
        assert dl.suggested_filename.endswith((".webm", ".json"))
        dl_path = dl.path()
        assert dl_path is not None and pathlib.Path(dl_path).stat().st_size > 0
        page.wait_for_selector("#gameOverModal:not(.hidden)", timeout=10000)
        page.wait_for_selector("#killcamExportNote:not(.hidden)", timeout=5000)

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_tournament_gameover.png"))

        # Advance to Tournament Match 2 -> HUD updates to Ayse vs Can
        page.locator("#btnNextStage").click()
        page.locator("#gameOverModal").wait_for(state="hidden")
        assert page.locator("#blueNameLabel").text_content().strip() == "Ayse"
        assert page.locator("#redNameLabel").text_content().strip() == "Can"

        assert errors == [], f"Tournament/Export Console/Page errors: {errors}"
        assert failed == [], f"Tournament/Export Failed requests: {failed}"
        browser.close()


def test_faz31_codex_poligon2_score2_and_mobile_layout(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()

        # 1. Desktop: Workshop Career KPIs, 16-Card Codex, 2 PUAN (BO3), and Poligon 2.0
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")

        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator("#tabBtnWorkshop").click()
        assert page.locator("#workshopCareerStats .career-kpi").count() == 9
        assert page.locator("#cardsCodexGrid .card-codex-item").count() == 18

        # Select BO3 (2 PUAN) and verify HUD win target updates
        page.locator("#tabBtnMatch").click()
        page.locator('#modeSelect button[data-val="AI"]').click()
        page.locator('#scoreSelect button[data-val="2"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        assert "HEDEF: 2" in page.locator("#winTargetLabel").inner_text()

        # Switch to TRAINING (Poligon 2.0) and verify new arena switch, card removal, fast-cd, and telemetry reset
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator('#modeSelect button[data-val="TRAINING"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_selector("#trainingBar:not(.hidden)")

        page.locator("#trainingArenaSelect").select_option("CANYON")
        assert page.locator("#trainingArenaSelect").input_value() == "CANYON"

        fast_cd_before = page.locator("#btnTrainingFastCd").get_attribute("class") or ""
        assert "active" not in fast_cd_before
        page.locator("#btnTrainingFastCd").click()
        expect(page.locator("#btnTrainingFastCd")).to_have_class(
            __import__("re").compile(r"\bactive\b")
        )

        # Add 2 distinct cards and click a removable card chip in HUD to remove it
        page.locator("#trainingCardSelect").select_option(index=0)
        page.locator("#btnTrainingAddCard").click()
        page.locator("#trainingCardSelect").select_option(index=1)
        page.locator("#btnTrainingAddCard").click()
        assert page.locator("#blueCardsRow .card-chip.removable").count() == 2
        page.locator("#blueCardsRow .card-chip.removable").first.click()
        assert page.locator("#blueCardsRow .card-chip.removable").count() == 1

        # Fire to populate telemetry, then click #btnTrainingResetStats to reset
        idle_text = "SON ATIŞ: -- • İSABET: 0/0"
        page.keyboard.press("Space")
        expect(page.locator("#trainingTelemetry")).not_to_have_text(idle_text)
        page.locator("#btnTrainingResetStats").click()
        expect(page.locator("#trainingTelemetry")).to_have_text(idle_text)

        assert errors == [], f"Desktop Faz 31-32 E2E errors: {errors}"
        assert failed == [], f"Desktop Faz 31-32 E2E failed requests: {failed}"
        context.close()

        # 2. Mobile 390x844: Workshop Codex & Career KPIs fit without horizontal overflow
        m_context = browser.new_context(
            viewport={"width": 390, "height": 844},
            has_touch=True,
            is_mobile=True,
        )
        m_page = m_context.new_page()
        m_errors, m_failed = attach_error_collectors(m_page)

        m_page.goto(game_server, wait_until="networkidle")
        m_page.wait_for_selector("#hud")
        m_page.locator("#btnMenu").tap()
        m_page.wait_for_selector("#menuModal:not(.hidden)")
        m_page.locator("#tabBtnWorkshop").tap()

        assert m_page.locator("#cardsCodexGrid .card-codex-item").count() == 18
        overflow_ok = m_page.evaluate(
            "() => document.documentElement.scrollWidth <= window.innerWidth"
        )
        assert overflow_ok is True, "Mobile Workshop must not cause document horizontal overflow"
        codex_box = m_page.locator("#cardsCodexGrid").bounding_box()
        assert codex_box is not None and codex_box["width"] <= 390

        assert m_errors == [], f"Mobile Faz 31-32 E2E errors: {m_errors}"
        assert m_failed == [], f"Mobile Faz 31-32 E2E failed requests: {m_failed}"
        m_context.close()
        browser.close()


def test_faz33_fixes_hud_draft_and_landscape(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()

        # 1. Desktop: #btnSfx live toggle, #roundBanner.upper-band, #draftSelfBuild, and Space on focused Draft button
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)

        page.goto(f"{game_server}?seed=20261115", wait_until="networkidle")
        page.wait_for_selector("#hud")

        # Toggle #btnSfx off -> on and verify label & active class synchronization
        page.locator("#btnSfx").click()
        assert "KAPALI" in page.locator("#sfxLabel").inner_text()
        assert "active" not in (page.locator("#btnSfx").get_attribute("class") or "")
        page.locator("#btnSfx").click()
        assert "AÇIK" in page.locator("#sfxLabel").inner_text()
        assert "active" in (page.locator("#btnSfx").get_attribute("class") or "")

        # Start AI CARDS duel with GOD RAILGUN -> verify #roundBanner.upper-band in active combat
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator('#modeSelect button[data-val="AI"]').click()
        page.locator('#ruleSelect button[data-val="CARDS"]').click()
        page.locator('#aiSelect button[data-val="GOD"]').click()
        page.locator('#weaponSelect button[data-val="RAILGUN"]').click()
        page.locator('#arenaSelect button[data-val="CYBER"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")

        banner_cls = page.locator("#roundBanner").get_attribute("class") or ""
        assert "upper-band" in banner_cls, f"Expected upper-band on #roundBanner during PLAYING, got: {banner_cls}"

        # Wait for Round 1 CARD_DRAFT -> focus card button & activate with Spacebar
        page.wait_for_selector("#cardDraftModal:not(.hidden)", timeout=25000)
        assert page.locator("#cardDraftModal .draft-build-row #draftSelfBuild").count() == 1
        first_card = page.locator("#draftCardsGrid .draft-card").first
        first_card.focus()
        page.keyboard.press("Space")
        page.locator("#cardDraftModal").wait_for(state="hidden")
        assert page.locator("#blueCardsRow .card-chip").count() == 1

        # Wait for Round 2 CARD_DRAFT -> verify #draftSelfBuild displays player's active card badge
        page.wait_for_selector("#cardDraftModal:not(.hidden)", timeout=25000)
        self_build = page.locator("#draftSelfBuild")
        expect(self_build).not_to_have_class(__import__("re").compile(r"\bhidden\b"))
        assert "SENİN DİZİLİMİN" in self_build.inner_text()

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_desktop_draft.png"))

        assert errors == [], f"Desktop Faz 33 E2E errors: {errors}"
        assert failed == [], f"Desktop Faz 33 E2E failed requests: {failed}"
        context.close()

        # 2. Mobile landscape 844x390: HUD height <= 52px, TRAINING suppresses #onboardingStrip & avoids #trainingBar overlap
        l_context = browser.new_context(
            viewport={"width": 844, "height": 390},
            has_touch=True,
            is_mobile=True,
        )
        l_page = l_context.new_page()
        l_errors, l_failed = attach_error_collectors(l_page)

        l_page.goto(game_server, wait_until="networkidle")
        l_page.wait_for_selector("#hud")

        hud_box = l_page.locator("#hud").bounding_box()
        assert hud_box is not None and hud_box["height"] <= 52, (
            f"Mobile landscape HUD height must stay <= 52px above arena top; got {hud_box}"
        )

        # Open Menu -> enter TRAINING -> assert #onboardingStrip suppressed & #trainingBar non-overlapping with #hud
        l_page.locator("#btnMenu").tap()
        l_page.wait_for_selector("#menuModal:not(.hidden)")
        l_page.locator('#modeSelect button[data-val="TRAINING"]').tap()
        l_page.locator("#btnStartMatch").tap()
        l_page.locator("#menuModal").wait_for(state="hidden")
        l_page.wait_for_selector("#trainingBar:not(.hidden)")

        onboard_cls = l_page.locator("#onboardingStrip").get_attribute("class") or ""
        assert "hidden" in onboard_cls, f"TRAINING mode must suppress #onboardingStrip, got: {onboard_cls}"

        hud_box2 = l_page.locator("#hud").bounding_box()
        tr_box = l_page.locator("#trainingBar").bounding_box()
        assert hud_box2 is not None and tr_box is not None
        assert tr_box["y"] >= hud_box2["y"] + hud_box2["height"] - 1 or (
            tr_box["y"] + tr_box["height"] <= hud_box2["y"] + 1
        ), f"Landscape #trainingBar {tr_box} must not overlap #hud {hud_box2}"

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            l_page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_mobile_landscape_training.png"))

        assert l_errors == [], f"Mobile landscape Faz 33 E2E errors: {l_errors}"
        assert l_failed == [], f"Mobile landscape Faz 33 E2E failed requests: {l_failed}"
        l_context.close()
        browser.close()


def test_faz35_synergy_hover_popover_workshop_hud_and_draft(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()

        # 1. Desktop: Workshop synergy hover/click opens #synergyPopover with live Canvas preview + clean close
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")

        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator("#tabBtnWorkshop").click()

        cards = page.locator("#synergiesList .synergy-card")
        assert cards.count() == 21

        cards.first.hover()
        pop = page.locator("#synergyPopover")
        pop.wait_for(state="visible")
        assert "Büyüyen Sekme" in page.locator("#synPopTitle").inner_text()
        assert page.locator("#synPopReqs .syn-req-pill").count() == 2

        pop_box = pop.bounding_box()
        assert pop_box is not None
        assert pop_box["x"] >= 0 and pop_box["y"] >= 0
        assert pop_box["x"] + pop_box["width"] <= 1280
        assert pop_box["y"] + pop_box["height"] <= 720

        # Confirm preview canvas actively drew non-uniform scene pixels
        has_drawn = page.evaluate(
            """() => {
                const c = document.getElementById('synergyPreviewCanvas');
                if (!c || c.width === 0 || c.height === 0) return false;
                const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                let distinct = 0;
                const base = (d[0] << 16) | (d[1] << 8) | d[2];
                for (let i = 4; i < d.length; i += 16) {
                    const col = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
                    if (col !== base) { distinct++; break; }
                }
                return distinct > 0;
            }"""
        )
        assert has_drawn is True, "Mini synergy preview canvas must render live geometry"

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_workshop_synergy_popover.png"))

        # Verify all 10 synergy cards populate the popover cleanly without errors
        for idx in range(cards.count()):
            cards.nth(idx).hover()
            assert len(page.locator("#synPopTitle").inner_text().strip()) > 0
            assert len(page.locator("#synPopDesc").inner_text().strip()) > 0

        page.locator("#btnCloseSynPop").click()
        pop.wait_for(state="hidden")

        # 2. TRAINING mode: earn SYN_CARPET_BOMB via SPLIT_BARREL + BLAST_CORE -> hover HUD chip shows live mini-arena
        page.locator("#tabBtnMatch").click()
        page.locator('#modeSelect button[data-val="TRAINING"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_selector("#trainingBar:not(.hidden)")

        page.locator("#trainingCardSelect").select_option("SPLIT_BARREL")
        page.locator("#btnTrainingAddCard").click()
        page.locator("#trainingCardSelect").select_option("BLAST_CORE")
        page.locator("#btnTrainingAddCard").click()

        syn_chip = page.locator("#blueSynergyRow .synergy-chip")
        assert syn_chip.count() == 1
        syn_chip.first.hover()
        pop.wait_for(state="visible")
        assert "Çift Bomba Alanı" in page.locator("#synPopTitle").inner_text()
        assert page.locator("#synPopReqs .syn-req-pill.owned").count() == 2
        assert page.locator("#synergyPreviewCanvas").is_visible()

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_poligon_synergy_popover.png"))

        page.locator("#btnCloseSynPop").click()
        pop.wait_for(state="hidden")

        assert errors == [], f"Desktop Faz 35 E2E errors: {errors}"
        assert failed == [], f"Desktop Faz 35 E2E failed requests: {failed}"
        context.close()

        # 3. Mobile 390x844: tapping a Workshop synergy card opens clamped popover & close works without overflow
        m_context = browser.new_context(
            viewport={"width": 390, "height": 844},
            has_touch=True,
            is_mobile=True,
        )
        m_page = m_context.new_page()
        m_errors, m_failed = attach_error_collectors(m_page)

        m_page.goto(game_server, wait_until="networkidle")
        m_page.wait_for_selector("#hud")
        m_page.locator("#btnMenu").tap()
        m_page.wait_for_selector("#menuModal:not(.hidden)")
        m_page.locator("#tabBtnWorkshop").tap()

        m_cards = m_page.locator("#synergiesList .synergy-card")
        m_cards.nth(7).scroll_into_view_if_needed()
        m_cards.nth(7).tap()
        m_pop = m_page.locator("#synergyPopover")
        m_pop.wait_for(state="visible")
        m_box = m_pop.bounding_box()
        assert m_box is not None and m_box["x"] >= 0 and m_box["x"] + m_box["width"] <= 390

        m_page.locator("#btnCloseSynPop").tap()
        m_pop.wait_for(state="hidden")

        assert m_errors == [], f"Mobile Faz 35 E2E errors: {m_errors}"
        assert m_failed == [], f"Mobile Faz 35 E2E failed requests: {m_failed}"
        m_context.close()
        browser.close()


def test_faz36_new_weapons_and_duel_clarity(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")

        # 1. Verify all 12 weapon buttons, live #weaponDescNote preview & Workshop Codex SVGs render cleanly
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        assert page.locator("#weaponSelect .seg-btn").count() == 15  # 3 dynamic modes + 12 individual weapons
        assert page.locator("#weaponDescNote").is_visible() is True
        page.locator('#weaponSelect button[data-val="MORTAR"]').click()
        assert "BOMBA ATAR" in page.locator("#weaponDescName").inner_text()
        assert "KAVİS+PATLAMA" in page.locator("#weaponDescBadge").inner_text()
        assert page.locator("#weaponDescImg").is_visible() is True
        assert page.evaluate("(() => { const i = document.getElementById('weaponDescImg'); return i && i.complete && i.naturalWidth > 0; })()") is True
        page.locator('#weaponSelect button[data-val="DYNAMIC"]').click()
        assert page.locator("#weaponDescImg").is_hidden() is True

        page.locator("#tabBtnWorkshop").click()
        assert page.locator("#codexGrid .codex-item").count() == 12
        assert page.evaluate(
            "Array.from(document.querySelectorAll('#codexGrid img.codex-svg')).every(i => i.complete && i.naturalWidth > 0)"
        ) is True

        # 2. Switch to Poligon and fire SAW, MORTAR, and MINIGUN cleanly
        page.locator("#tabBtnMatch").click()
        page.locator('#modeSelect button[data-val="TRAINING"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_selector("#trainingBar:not(.hidden)")

        for wpn in ("SAW", "MORTAR", "MINIGUN"):
            page.locator(f'#trainingWeaponsRow button[data-weapon-key="{wpn}"]').click()
            page.keyboard.press("KeyW")
            page.wait_for_timeout(180)
            page.keyboard.press("KeyW")
            page.wait_for_timeout(120)

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz36_poligon_weapons.png"))

        # 3. Start a real AI duel with SAW and capture mid-combat clarity screenshot
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator('#modeSelect button[data-val="AI"]').click()
        page.locator('#weaponSelect button[data-val="SAW"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_timeout(450)
        page.keyboard.press("KeyW")
        page.wait_for_timeout(650)

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz36_duel_clarity.png"))

        assert errors == [], f"Faz 36 E2E console/page errors: {errors}"
        assert failed == [], f"Faz 36 E2E failed requests: {failed}"
        context.close()
        browser.close()


def test_faz39_gameover_recap_pause_restore_and_hud_polish(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)

        page.goto(f"{game_server}?seed=20261115", wait_until="networkidle")
        page.wait_for_selector("#hud")

        # 1. Start fast FT2 AI CARDS match so score -> CARD_DRAFT -> GAMEOVER flow runs end-to-end
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator('#modeSelect button[data-val="AI"]').click()
        page.locator('#ruleSelect button[data-val="CARDS"]').click()
        page.locator('#aiSelect button[data-val="GOD"]').click()
        page.locator('#mutatorSelect button[data-val="FAST_SUDDEN"]').click()
        page.locator('#weaponSelect button[data-val="SMG"]').click()
        page.locator('#arenaSelect button[data-val="CYBER"]').click()
        page.locator('#scoreSelect button[data-val="2"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")

        # Player stays idle so GOD AI wins Round 1 and triggers #cardDraftModal
        page.wait_for_selector("#cardDraftModal:not(.hidden)", timeout=35000)
        draft_subhint = page.locator("#draftSubhint").inner_text()
        assert "SKOR 0-1" in draft_subhint and "HEDEF 2" in draft_subhint, f"Unexpected draft subhint: {draft_subhint}"
        assert page.locator("#draftCardsGrid .draft-card[data-tier]").count() == 3
        assert page.locator("#draftCardsGrid .draft-card-preview-btn").count() == 3

        # Preview ANY single draft card (even without unlocking a synergy)
        page.locator("#draftCardsGrid .draft-card-preview-btn").first.click()
        pop = page.locator("#synergyPopover")
        pop.wait_for(state="visible")
        assert page.locator("#synergyPreviewCanvas").is_visible()
        page.locator("#btnCloseSynPop").click()
        pop.wait_for(state="hidden")

        page.keyboard.press("Digit1")
        page.locator("#cardDraftModal").wait_for(state="hidden")
        assert "match-point" in (page.locator("#winTargetLabel").get_attribute("class") or "")
        assert "MAÇ SAYISI" in page.locator("#winTargetLabel").inner_text()

        # Round 2 reaches GAMEOVER naturally -> verify #gameOverRecap renders rounds + build
        page.wait_for_selector("#gameOverModal:not(.hidden)", timeout=25000)
        expect(page.locator("#gameOverRecap")).not_to_have_class(__import__("re").compile(r"\bhidden\b"))
        assert page.locator("#gameOverRecap .recap-rounds .recap-pill").count() >= 2

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz39_gameover.png"))

        # Open Menu from GameOver -> inspect Workshop Overdrive Card Codex preview -> restore GameOver on Escape
        page.locator("#btnOpenConfigFromEnd").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator("#gameOverModal").wait_for(state="hidden")
        page.locator("#tabBtnWorkshop").click()
        shield_codex = page.locator('#cardsCodexGrid .card-codex-item[data-card-id="VAMPIRIC_SHIELD"]')
        shield_codex.scroll_into_view_if_needed()
        shield_codex.click()
        pop.wait_for(state="visible")
        assert "Kalkan Yenileyici" in page.locator("#synPopTitle").inner_text()
        assert "Can Çalan" not in page.locator("#cardsCodexGrid").inner_text()
        assert page.locator("#synergyPreviewCanvas").is_visible()
        page.locator("#btnCloseSynPop").click()
        pop.wait_for(state="hidden")
        page.locator("#tabBtnMatch").click()
        page.keyboard.press("Escape")
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_selector("#gameOverModal:not(.hidden)", timeout=3000)

        # 2. Switch to Poligon -> verify Digit4 hotkey swaps weapon & HUD .card-chip preview opens live canvas
        page.locator("#btnOpenConfigFromEnd").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator('#modeSelect button[data-val="TRAINING"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_selector("#trainingBar:not(.hidden)")
        page.keyboard.press("Digit4")
        page.wait_for_timeout(120)
        assert "VECTOR SMG" in page.locator("#blueWeaponBadge").inner_text()
        assert "active" in (page.locator('#trainingWeaponsRow button[data-weapon-key="SMG"]').get_attribute("class") or "")
        page.locator("#trainingCardSelect").select_option("VAMPIRIC_SHIELD")
        page.locator("#btnTrainingAddCard").click()
        page.locator('#blueCardsRow .card-chip[data-card-id="VAMPIRIC_SHIELD"]').hover()
        pop.wait_for(state="visible")
        assert "Kalkan Yenileyici" in page.locator("#synPopTitle").inner_text()
        assert page.locator("#synergyPreviewCanvas").is_visible()
        page.locator("#btnCloseSynPop").click()
        pop.wait_for(state="hidden")

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz39_poligon.png"))

        assert errors == [], f"Faz 39 E2E console/page errors: {errors}"
        assert failed == [], f"Faz 39 E2E failed requests: {failed}"
        context.close()
        browser.close()


def test_faz41_42_ui_arena_codex_training(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)
        page.goto(f"{game_server}?seed=20261118", wait_until="networkidle")
        page.wait_for_selector("#hud")

        # Open Menu and check Arena SVG schematic + Mutator note + Arcade 5-stage preview
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")

        page.locator('#mutatorSelect button[data-val="TURBO_RELOAD"]').click()
        mut_note = page.locator("#mutatorDescNote").inner_text()
        assert "%32" in mut_note, f"Expected TURBO_RELOAD description, got: {mut_note}"

        page.locator('#arenaSelect button[data-val="ORBITAL"]').click()
        assert page.locator("#arenaDescNote svg.arena-mini-svg circle").count() >= 1
        assert "UZAY" in page.locator("#arenaDescNote").inner_text()

        page.locator('#modeSelect button[data-val="ARCADE"]').click()
        expect(page.locator("#arcadePreviewBlock")).not_to_have_class(__import__("re").compile(r"\bhidden\b"))
        assert page.locator("#arcadeStagePreview .daily-stage-chip").count() == 5

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz42_menu_preview.png"))

        # Check Workshop achievement progress counter and Codex rate + Poligon direct jump
        page.locator("#tabBtnWorkshop").click()
        ach_title = page.locator("#achTitleLabel").inner_text()
        assert "/20)" in ach_title, f"Expected X/20 counter in achievement header, got: {ach_title}"
        codex_text = page.locator("#codexGrid").inner_text()
        assert "atış/sn" in codex_text

        rocket_test_btn = page.locator('#codexGrid .codex-practice-btn[data-weapon-test="ROCKET"]')
        rocket_test_btn.scroll_into_view_if_needed()
        rocket_test_btn.click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_selector("#trainingBar:not(.hidden)")
        assert "HYDRA" in page.locator("#blueWeaponBadge").inner_text()

        # Verify Training Mutator selector and Spawn Crate button
        page.locator("#trainingMutatorSelect").select_option("MIRROR_BLAST")
        page.locator("#btnTrainingSpawnCrate").click()
        page.wait_for_timeout(180)
        tel_text = page.locator("#trainingTelemetry").inner_text()
        assert len(tel_text) > 0

        # Fire to verify active shots increment expanded Training telemetry
        page.mouse.click(640, 360)
        page.wait_for_timeout(200)
        tel_after = page.locator("#trainingTelemetry").inner_text()
        assert "PARRY:" in tel_after and "HIZLI:" in tel_after, f"Expected expanded telemetry, got: {tel_after}"

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz42_training_crate.png"))

        assert errors == [], f"Faz 41-42 E2E console/page errors: {errors}"
        assert failed == [], f"Faz 41-42 E2E failed requests: {failed}"
        context.close()
        browser.close()


def test_faz43_faz44_ui_accessibility_overflow_and_responsive(game_server):
    """Faz 43-44: Modal focus trap, Space on HUD button, +N card overflow popover, Chaos mutator badge, & 390x844/844x390 Poligon fit."""
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors = []
        failed = []
        page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
        page.on("console", lambda msg: errors.append(f"console.{msg.type}: {msg.text}") if msg.type == "error" else None)
        page.on("requestfailed", lambda req: failed.append(f"{req.url}: {req.failure}"))

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")

        # 1. Modal Tab focus trap stays strictly inside #menuModal when open
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.evaluate("document.getElementById('btnStartMatch').focus()")
        page.keyboard.press("Tab")
        in_menu = page.evaluate("Boolean(document.getElementById('menuModal')?.contains(document.activeElement))")
        assert in_menu is True, "Tab inside #menuModal must wrap inside the modal"

        # 2. CHAOS_ROULETTE surfaces live active mutator pill on HUD + Daily/Boss Rush lock ruleMode
        page.locator('#modeSelect button[data-val="DAILY"]').click()
        assert page.locator("#ruleBlock").evaluate("el => el.classList.contains('hidden')") is True, "DAILY locks Round Rule selector"
        page.locator('#modeSelect button[data-val="AI"]').click()
        page.locator('#mutatorSelect button[data-val="CHAOS_ROULETTE"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        assert page.locator("#mutatorHudPill").is_visible(), "CHAOS_ROULETTE shows active mutator HUD badge"

        # 3. Focused #btnSfx toggled by Space does NOT double-fire weapon during PLAYING
        page.locator("#btnSfx").focus()
        page.keyboard.press("Space")
        page.wait_for_timeout(80)
        assert "KAPALI" in page.locator("#sfxLabel").inner_text() or "OFF" in page.locator("#sfxLabel").inner_text()
        page.locator("#btnSfx").click()

        # 4. AI card overflow badge (+N) is a focusable button opening OVERFLOW_LIST & Esc closes popover before menu
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator("#btnQuickTraining").click()
        page.wait_for_selector("#trainingBar:not(.hidden)")
        for cid in ["DRUM_MAG", "OPTIC_LOCK", "SPLIT_BARREL", "HEAVY_CALIBER"]:
            page.locator("#trainingCardSelect").select_option(cid)
            page.locator("#btnTrainingAddCard").click()
        assert page.locator("#blueCardsRow button.card-chip").count() == 4
        page.locator("#blueCardsRow button.card-chip").first.hover()
        page.wait_for_selector("#synergyPopover:not(.hidden)")
        page.keyboard.press("Escape")
        page.locator("#synergyPopover").wait_for(state="hidden")
        assert page.locator("#menuModal").evaluate("el => el.classList.contains('hidden')") is True, "Escape should close #synergyPopover before opening pause menu"
        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz44_desktop_polish.png"))

        # 5. Mobile 390x844 Poligon bar & telemetry fit within viewport without right bleed + collapsible toggle works
        m_ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
        m_page = m_ctx.new_page()
        m_page.on("pageerror", lambda err: errors.append(f"m_pageerror: {err}"))
        m_page.goto(game_server, wait_until="networkidle")
        m_page.locator("#btnMenu").click()
        m_page.wait_for_selector("#menuModal:not(.hidden)")
        m_page.locator("#btnQuickTraining").click()
        m_page.wait_for_selector("#trainingBar:not(.hidden)")
        m_page.wait_for_timeout(120)
        tel_box = m_page.locator("#trainingTelemetry").bounding_box()
        assert tel_box is not None and tel_box["x"] >= 0 and tel_box["x"] + tel_box["width"] <= 390.5, (
            f"Mobile 390x844 trainingTelemetry overflowed viewport: {tel_box}"
        )
        m_page.locator("#btnTrainingToggle").click()
        assert m_page.locator("#trainingBar").evaluate("el => el.classList.contains('collapsed')") is True
        if SCREENSHOT_DIR:
            m_page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz44_mobile_poligon.png"))
        m_ctx.close()

        # 6. Landscape 844x390 Poligon toolbar & touch targets >= 34px without clipping
        l_ctx = browser.new_context(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
        l_page = l_ctx.new_page()
        l_page.on("pageerror", lambda err: errors.append(f"l_pageerror: {err}"))
        l_page.goto(game_server, wait_until="networkidle")
        l_page.locator("#btnMenu").click()
        l_page.wait_for_selector("#menuModal:not(.hidden)")
        l_page.locator("#btnQuickTraining").click()
        l_page.wait_for_selector("#trainingBar:not(.hidden)")
        l_page.wait_for_timeout(120)
        bar_box = l_page.locator("#trainingBar").bounding_box()
        wpn_box = l_page.locator("#trainingWeaponsRow .training-wpn-btn").first.bounding_box()
        assert bar_box is not None and bar_box["y"] >= 0 and bar_box["x"] + bar_box["width"] <= 844.5
        assert wpn_box is not None and wpn_box["height"] >= 35, f"Expected >=36px landscape touch target, got {wpn_box}"
        if SCREENSHOT_DIR:
            l_page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz44_landscape_poligon.png"))
        l_ctx.close()

        assert errors == [], f"Faz 43-44 E2E errors: {errors}"
        assert failed == [], f"Faz 43-44 E2E failed requests: {failed}"
        context.close()
        browser.close()


def test_faz45_gameplay_workshop_poligon_and_killcam_shield(game_server):
    """Faz 45 E2E: 17 synergies + 16 achievements, Workshop non-destructive theme pick & jump bar, Poligon continuous drill + desktop collapse, Killcam HUD click block, Landscape 844x390 HUD<=52px."""
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")

        # 1. Workshop jump bar, 17 synergies, 16 achievements, 9 career KPIs, and non-destructive theme selection
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator("#tabBtnWorkshop").click()
        assert page.locator("#workshopJumpBar .sub-tab-btn").count() == 3
        assert page.locator("#workshopCareerStats .career-kpi").count() == 9
        assert page.locator("#synergiesList .synergy-card").count() == 21
        assert page.locator("#achievementsList .ach-item").count() == 20

        # Clicking a theme updates .selected WITHOUT replacing DOM node (preserves scroll/focus)
        first_theme_preserved = page.evaluate("""() => {
            const btn = document.querySelector('#themeGrid .theme-item[data-theme-id="CRYSTAL"]');
            if (!btn) return false;
            btn.__sentinel = 'kept';
            btn.click();
            const after = document.querySelector('#themeGrid .theme-item[data-theme-id="CRYSTAL"]');
            return after === btn && after.__sentinel === 'kept' && after.classList.contains('selected');
        }""")
        assert first_theme_preserved is True, "Theme click should update selection in-place without rebuilding Workshop DOM"

        # Verify one of the 4 new Faz 45 synergies previews cleanly
        syn_card = page.locator('#synergiesList .synergy-card[data-syn-id="SYN_REFLEX_AEGIS"]')
        assert syn_card.count() == 1
        syn_card.scroll_into_view_if_needed()
        syn_card.hover()
        page.wait_for_selector("#synergyPopover:not(.hidden)")
        assert "Refleks" in page.locator("#synPopTitle").inner_text()
        page.keyboard.press("Escape")

        # 2. Poligon continuous mode & desktop collapsible trainingBar toggle
        page.locator("#tabBtnMatch").click()
        page.locator("#btnQuickTraining").click()
        page.wait_for_selector("#trainingBar:not(.hidden)")
        assert page.locator("#btnTrainingToggle").is_visible() is True, "Desktop Poligon exposes collapse toggle"
        page.locator("#btnTrainingContinuous").click()
        assert "AÇIK" in page.locator("#btnTrainingContinuous").inner_text() or "NONSTOP" in page.locator("#btnTrainingContinuous").inner_text()

        # Verify Killcam pointer-events shield blocks child HUD buttons too
        page.evaluate("document.body.classList.add('killcam-playing')")
        hud_btn_pe = page.evaluate("getComputedStyle(document.getElementById('btnMenu')).pointerEvents")
        assert hud_btn_pe == "none", f"Expected #btnMenu pointer-events: none during Killcam, got {hud_btn_pe}"
        page.evaluate("document.body.classList.remove('killcam-playing')")

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz45_desktop_poligon.png"))

        # 3. Landscape 844x390 HUD height <= 52px & #roundBanner non-overlap check
        l_ctx = browser.new_context(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
        l_page = l_ctx.new_page()
        l_page.on("pageerror", lambda err: errors.append(f"l_pageerror: {err}"))
        l_page.goto(game_server, wait_until="networkidle")
        l_page.wait_for_selector("#hud")
        l_page.mouse.click(420, 220)
        l_page.wait_for_timeout(160)
        hud_box = l_page.locator("#hud").bounding_box()
        assert hud_box is not None and hud_box["height"] <= 52.5, f"844x390 HUD height exceeded 52px: {hud_box}"
        if SCREENSHOT_DIR:
            l_page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz45_landscape_play.png"))
        l_ctx.close()

        assert errors == [], f"Faz 45 E2E errors: {errors}"
        assert failed == [], f"Faz 45 E2E failed requests: {failed}"
        context.close()
        browser.close()


def test_faz46_all_8_arenas_and_prism_live_play(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")

        # 1. Verify all 9 arenas exist in Menu & PRISM mini-SVG renders crystal polygon + speed gates
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        arena_btns = page.locator("#arenaSelect .seg-btn")
        assert arena_btns.count() == 10, f"Expected 10 arena buttons, got {arena_btns.count()}"
        page.locator('#arenaSelect button[data-val="PRISM"]').click()
        assert "PRİZMA" in page.locator("#arenaDescNote").inner_text()
        assert page.locator("#arenaDescNote svg polygon").count() >= 1, "PRISM mini-SVG draws crystal polygon"

        # Verify PRISM launches cleanly in live match and renders zero errors across shots
        page.locator('#modeSelect button[data-val="AI"]').click()
        page.locator('#weaponSelect button[data-val="PISTOL"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_timeout(160)
        page.keyboard.press("Space")
        page.wait_for_timeout(320)
        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz46_prism.png"))

        # 2. Switch into Poligon & cycle through SLIPSTREAM, FOUNDRY, PORTAL_LAB, ORBITAL, PRISM cleanly
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator("#btnQuickTraining").click()
        page.wait_for_selector("#trainingBar:not(.hidden)")
        assert page.locator("#trainingArenaSelect option").count() == 10
        assert "KESİNTİSİZ" in page.locator("#btnTrainingContinuous").inner_text() or "DRILL" in page.locator("#btnTrainingContinuous").inner_text()

        for aid in ["SLIPSTREAM", "FOUNDRY", "PORTAL_LAB", "ORBITAL", "PRISM"]:
            page.locator("#trainingArenaSelect").select_option(aid)
            page.wait_for_timeout(140)
            page.keyboard.press("Space")
            page.wait_for_timeout(140)
            if SCREENSHOT_DIR and aid == "SLIPSTREAM":
                page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz46_slipstream.png"))

        assert errors == [], f"Faz 46 E2E errors: {errors}"
        assert failed == [], f"Faz 46 E2E failed requests: {failed}"
        context.close()
        browser.close()


def test_faz47_flak_mutators_mastery_and_responsive_hud(game_server):
    """Faz 47 E2E: 12th weapon FLAK, 11 mutators (PARRY_OVERDRIVE/RICOCHET_ONLY/DRAFT_START), 10 Trials, 4 Bosses, Codex Mastery pills, Round pips, & 667x375 single-row landscape HUD."""
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")

        # 1. Menu: FLAK weapon preview, 11 mutators (including PARRY_OVERDRIVE/RICOCHET_ONLY/DRAFT_START), 10 Trials, 4 Boss Rush
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        assert page.locator("#mutatorSelect .seg-btn").count() == 11
        for mut_id in ("PARRY_OVERDRIVE", "RICOCHET_ONLY", "DRAFT_START"):
            assert page.locator(f'#mutatorSelect button[data-val="{mut_id}"]').count() == 1

        page.locator('#weaponSelect button[data-val="FLAK"]').click()
        assert "KASET TOPU" in page.locator("#weaponDescName").inner_text()
        assert "PARÇALANAN" in page.locator("#weaponDescBadge").inner_text()
        assert page.locator("#weaponDescImg").is_visible() is True

        # Workshop: 12 Codex weapons with mastery pills & 17 achievements including Arsenal Ace
        page.locator("#tabBtnWorkshop").click()
        assert page.locator("#codexGrid .codex-mastery-pill").count() == 12
        assert page.locator("#achievementsList .ach-item").count() == 20

        # 2. Launch FLAK + RICOCHET_ONLY on PRISM -> verify mutator HUD pill, round pips, and live fire
        page.locator("#tabBtnMatch").click()
        page.locator('#modeSelect button[data-val="AI"]').click()
        page.locator('#mutatorSelect button[data-val="RICOCHET_ONLY"]').click()
        page.locator('#arenaSelect button[data-val="PRISM"]').click()
        page.locator('#weaponSelect button[data-val="FLAK"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_timeout(160)

        assert page.locator("#mutatorHudPill").is_visible() is True
        assert "SEKME" in page.locator("#mutatorHudPill").inner_text().upper()
        assert page.locator("#blueRoundPips .round-pip").count() == 5
        assert page.locator("#redRoundPips .round-pip").count() == 5

        page.keyboard.press("Space")
        page.wait_for_timeout(260)
        page.keyboard.press("Space")
        page.wait_for_timeout(220)

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz47_flak_prism.png"))

        # 3. Verify 667x375 compact phone landscape HUD stays single-row (<= 52px)
        l_ctx = browser.new_context(viewport={"width": 667, "height": 375}, has_touch=True, is_mobile=True)
        l_page = l_ctx.new_page()
        l_page.on("pageerror", lambda err: errors.append(f"l_pageerror: {err}"))
        l_page.goto(game_server, wait_until="networkidle")
        l_page.wait_for_selector("#hud")
        l_page.mouse.click(320, 200)
        l_page.wait_for_timeout(160)
        hud_box = l_page.locator("#hud").bounding_box()
        assert hud_box is not None and hud_box["height"] <= 52.5, f"667x375 landscape HUD exceeded 52px: {hud_box}"
        if SCREENSHOT_DIR:
            l_page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz47_landscape_667.png"))
        l_ctx.close()

        assert errors == [], f"Faz 47 E2E errors: {errors}"
        assert failed == [], f"Faz 47 E2E failed requests: {failed}"
        context.close()
        browser.close()


def test_faz48_modern_menu_custom_lab_p2weapon_qr_and_timeline(game_server):
    """Faz 48-49 E2E: Widescreen Split-Deck Command Center, Live Stage badge, 6 presets (FLAK_RICOCHET), 4 Weapon Stat Bars, Asymmetric P1 vs P2 weapon matchup, Custom Match Lab, and P2P QR SVG invite."""
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")

        # 1. Open widescreen Split-Deck Command Center menu
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        assert page.locator("#liveStageBadge").is_visible() is True

        left_box = page.locator(".menu-deck-left").bounding_box()
        right_box = page.locator("#menuRulesGroup").bounding_box()
        assert left_box is not None and right_box is not None
        assert right_box["x"] > left_box["x"] + 200, f"Expected 2-column widescreen split deck on 1280x720, got left={left_box}, right={right_box}"

        # 2. Verify symmetric 4x2 (8 presets) including FLAK_RICOCHET
        assert page.locator("#presetsGrid .preset-btn").count() == 8
        assert page.locator('#presetsGrid button[data-preset-id="FLAK_RICOCHET"]').count() == 1

        # 3. Select FLAK for P1 -> verify 4 weapon stat bars & select RAILGUN for P2
        page.locator('#weaponSelect button[data-val="FLAK"]').click()
        assert page.locator("#weaponStatBars").is_visible() is True
        assert page.locator("#weaponStatBars .wstat-row").count() == 4
        assert page.locator("#p2WeaponRow").is_visible() is True
        page.locator("#p2WeaponSelect").select_option("RAILGUN")
        assert "KASET TOPU vs VOLT-X RAILGUN" in page.locator("#menuSummaryChips").inner_text()

        # 4. Open Custom Match Lab -> enable Start Shield & +2 Extra Bounces
        page.locator("#customLabBlock summary").click()
        page.locator("#customBounceSelect").select_option("2")
        page.locator("#btnCustomShield").click()
        assert "LAB:" in page.locator("#menuSummaryChips").inner_text()

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz48_modern_menu.png"))

        # 5. Switch to P2P mode -> click QR Invite button -> verify inline SVG QR code renders with visible non-zero box
        page.locator('#modeSelect button[data-val="P2P"]').click()
        page.locator("#btnP2pShowQr").click()
        assert page.locator("#p2pQrWrap").is_visible() is True
        assert page.locator("#p2pQrWrap svg path").count() >= 1
        qr_box = page.locator("#p2pQrWrap svg").bounding_box()
        assert qr_box is not None and qr_box["width"] >= 120 and qr_box["height"] >= 120, f"QR SVG must have visible non-zero dimensions, got {qr_box}"

        # 6. Switch back to AI mode and launch match -> verify P1=KASET TOPU, P2=RAILGUN, and Start Shield active
        page.locator('#modeSelect button[data-val="AI"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_timeout(160)

        assert "KASET TOPU" in page.locator("#blueWeaponBadge").inner_text()
        assert "RAILGUN" in page.locator("#redWeaponBadge").inner_text()
        assert "KALKAN" in page.locator("#blueBuffText").inner_text()
        assert "KALKAN" in page.locator("#redBuffText").inner_text()

        assert errors == [], f"Faz 48-49 E2E errors: {errors}"
        assert failed == [], f"Faz 48-49 E2E failed requests: {failed}"
        context.close()
        browser.close()


def test_faz50_career_rank_match_history_qr_and_audit_fixes(game_server):
    """Faz 50: Verify Turkish 10/4 labels, Career Rank pill & Workshop card, live QR refresh,
    Custom Lab active count, Match History Dossier + 1-click Replay Seed, and unified Game Over recap."""
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")

        # 1. Verify Menu Career Rank pill & corrected Turkish 10 Aşama / 4 Özel Boss labels
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        assert page.locator("#menuRankPill").is_visible() is True
        assert "XP" in page.locator("#menuRankPill").inner_text()

        page.locator('#modeSelect button[data-val="TRIALS"]').click()
        assert "12 AŞAMA" in page.locator("#trialsSectionLabel").inner_text().upper()
        page.locator('#modeSelect button[data-val="BOSS_RUSH"]').click()
        assert "5 ÖZEL BOSS" in page.locator("#bossRushSectionLabel").inner_text().upper()

        # 2. Custom Lab active counter & P2P live QR refresh on room code edit
        page.locator('#modeSelect button[data-val="P2P"]').click()
        page.locator("#customLabBlock summary").click()
        page.locator("#btnCustomShield").click()
        assert "1 AKTİF" in page.locator("#customLabSummary").inner_text()

        page.locator("#btnP2pShowQr").click()
        page.locator("#p2pRoomCodeInput").fill("Z9Q4")
        qr_note = page.locator("#p2pQrWrap .p2p-qr-note").inner_text()
        assert "Z9Q4" in qr_note, f"Expected QR note to live-update on room code input, got: {qr_note}"
        qr_box = page.locator("#p2pQrWrap svg").bounding_box()
        assert qr_box is not None and qr_box["width"] >= 120 and qr_box["height"] >= 120

        # Leaving P2P mode hides #p2pQrWrap cleanly
        page.locator('#modeSelect button[data-val="AI"]').click()
        assert page.locator("#p2pQrWrap").is_hidden() is True

        # 3. Complete a quick 2-point PVP match to populate Match History Dossier and check PVP mastery hiding
        page.locator('#modeSelect button[data-val="PVP"]').click()
        page.locator('#ruleSelect button[data-val="CLASSIC"]').click()
        page.locator('#scoreSelect button[data-val="2"]').click()
        page.locator("#btnCustomReset").click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")

        # Drive PVP match to GAMEOVER by pressing P1 & P2 fire keys
        for _ in range(120):
            if page.locator("#gameOverModal").is_visible():
                break
            page.keyboard.press("Space")
            page.keyboard.press("ArrowUp")
            page.wait_for_timeout(140)
        page.wait_for_selector("#gameOverModal:not(.hidden)", timeout=15000)

        # Unified recap timeline visible; PVP hides solo mastery progress bar
        assert page.locator("#gameOverRecap .recap-rounds .recap-pill").count() >= 2
        assert page.locator("#gameOverMasteryWrap").is_hidden() is True

        # 4. Open Menu -> Workshop -> Progress: verify Career Rank Card + Match History entry + Replay Seed
        page.locator("#btnOpenConfigFromEnd").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        page.locator("#tabBtnWorkshop").click()
        page.locator("#wsJumpProgress").click()
        page.wait_for_timeout(200)

        assert page.locator("#workshopRankCard").is_visible() is True
        assert page.locator("#matchHistoryList .history-row").count() >= 1
        assert page.locator("#matchHistoryList .history-row button[data-replay-seed]").count() >= 1

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz50_workshop_dossier.png"))

        # Click Replay Seed from Match History -> launches live match immediately
        page.locator("#matchHistoryList .history-row button[data-replay-seed]").first.click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_timeout(120)
        assert page.locator("#hud").is_visible() is True

        assert errors == [], f"Faz 50 E2E errors: {errors}"
        assert failed == [], f"Faz 50 E2E failed requests: {failed}"
        context.close()
        browser.close()


def test_faz51_chrono_solo_cup_daily_calendar_heat_analytics(game_server):
    """Faz 51: Verify 9th arena CHRONO, 3x3 arena grid, Surge HUD pill, Solo Cup bot fill,
    Daily 7-day calendar & localized labels, Boss Rush 4 Heat pills, Pilot Titles,
    3 pure inline SVG Workshop analytics charts, and mobile portrait/landscape HUD guards."""
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")

        # 1. Menu: 10 arenas (5x2) including CHRONO + live minimap preview
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        assert page.locator("#arenaSelect .seg-btn").count() == 10
        page.locator('#arenaSelect button[data-val="CHRONO"]').click()
        assert "KRONO" in page.locator("#arenaDescNote").inner_text().upper()
        assert page.locator("#arenaDescNote svg").count() == 1

        # 2. Daily Run: 7-day calendar strip, medal targets & zero raw enum keys in TR preview
        page.locator('#modeSelect button[data-val="DAILY"]').click()
        assert page.locator("#dailyCalendarStrip .daily-cal-cell").count() == 7
        assert page.locator("#dailyMedalTargetsLine").is_visible() is True
        daily_txt = page.locator("#dailyStagePreview").inner_text()
        for raw_key in ("PORTAL_LAB", "CHAOS_BOUNCE", "ONE_CHAMBER", "SLIPSTREAM", "FAST_SUDDEN"):
            assert raw_key not in daily_txt, f"Raw enum leaked in Turkish Daily preview: {raw_key}"

        # 3. Boss Rush: 4 toggleable Overclock Heat pills
        page.locator('#modeSelect button[data-val="BOSS_RUSH"]').click()
        heat_pills = page.locator("#bossHeatGrid .heat-pill")
        assert heat_pills.count() == 4
        heat_pills.nth(0).click()
        heat_pills.nth(1).click()
        assert page.locator("#bossHeatGrid .heat-pill.selected").count() == 2
        assert "2/4" in page.locator("#bossHeatSectionLabel").inner_text()
        # Reset heat toggles cleanly
        heat_pills.nth(0).click()
        heat_pills.nth(1).click()

        # 4. Tournament: Solo Cup bot fill renders AI opponents in bracket preview
        page.locator('#modeSelect button[data-val="TOURNAMENT"]').click()
        page.locator('#tournamentFormatSelect button[data-val="SOLO_CUP"]').click()
        bracket_txt = page.locator("#tournamentPreviewBracket").inner_text()
        assert "🤖" in bracket_txt, f"Expected AI bot markers in SOLO_CUP bracket preview, got: {bracket_txt}"

        # 5. Workshop: 8 Pilot Titles + 3 Pure Inline SVG Combat Analytics cards + Sticky Jump Bar
        page.locator("#tabBtnWorkshop").click()
        assert page.locator("#pilotTitleGrid .theme-item").count() == 8
        assert page.locator("#pilotTitleGrid .theme-item.selected").count() == 1
        page.locator("#wsJumpProgress").click()
        page.wait_for_timeout(180)
        page.locator("#workshopAnalyticsWrap").scroll_into_view_if_needed()
        page.wait_for_timeout(120)
        assert page.locator("#workshopAnalyticsWrap .analytics-card").count() == 4
        svgs = page.locator("#workshopAnalyticsWrap svg.analytics-svg")
        assert svgs.count() == 4
        for i in range(4):
            box = svgs.nth(i).bounding_box()
            assert box is not None and box["width"] > 120 and box["height"] > 40

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz51_workshop_analytics.png"))

        # 6. Launch CHRONO arena duel -> verify live gameplay, HUD height <= 96px & #surgeHudPill visible
        page.locator("#tabBtnMatch").click()
        page.locator('#modeSelect button[data-val="AI"]').click()
        page.locator('#ruleSelect button[data-val="CLASSIC"]').click()
        page.locator('#arenaSelect button[data-val="CHRONO"]').click()
        page.locator('#scoreSelect button[data-val="2"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")

        page.wait_for_timeout(400)
        page.keyboard.press("Space")
        page.wait_for_timeout(250)
        page.keyboard.press("Space")
        page.wait_for_timeout(250)

        hud_box = page.locator("#hud").bounding_box()
        assert hud_box is not None and hud_box["height"] <= 96
        assert page.locator("#surgeHudPill").is_visible() is True

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz51_chrono_arena.png"))

        assert errors == [], f"Desktop Faz 51 E2E errors: {errors}"
        assert failed == [], f"Desktop Faz 51 E2E failed requests: {failed}"
        context.close()

        # 7. Mobile portrait (390x844): zero horizontal overflow in Menu & Workshop Analytics
        p_ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
        p_page = p_ctx.new_page()
        p_errors, p_failed = attach_error_collectors(p_page)
        p_page.goto(game_server, wait_until="networkidle")
        p_page.wait_for_selector("#hud")
        p_page.locator("#btnMenu").tap()
        p_page.wait_for_selector("#menuModal:not(.hidden)")
        assert p_page.evaluate("document.documentElement.scrollWidth <= 391") is True
        p_page.locator("#tabBtnWorkshop").tap()
        p_page.wait_for_timeout(150)
        assert p_page.evaluate("document.documentElement.scrollWidth <= 391") is True
        assert p_errors == [], f"Mobile portrait Faz 51 E2E errors: {p_errors}"
        assert p_failed == [], f"Mobile portrait Faz 51 E2E failed requests: {p_failed}"
        p_ctx.close()

        # 8. Mobile landscape (844x390): HUD height stays <= 52px even with Surge HUD pill active
        l_ctx = browser.new_context(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
        l_page = l_ctx.new_page()
        l_errors, l_failed = attach_error_collectors(l_page)
        l_page.goto(game_server, wait_until="networkidle")
        l_page.wait_for_selector("#hud")
        l_page.locator("#btnMenu").tap()
        l_page.wait_for_selector("#menuModal:not(.hidden)")
        l_page.locator('#arenaSelect button[data-val="CHRONO"]').tap()
        l_page.locator("#btnStartMatch").tap()
        l_page.locator("#menuModal").wait_for(state="hidden")
        l_page.wait_for_timeout(300)
        lhud = l_page.locator("#hud").bounding_box()
        assert lhud is not None and lhud["height"] <= 52, f"Mobile landscape HUD exceeded 52px: {lhud}"
        assert l_errors == [], f"Mobile landscape Faz 51 E2E errors: {l_errors}"
        assert l_failed == [], f"Mobile landscape Faz 51 E2E failed requests: {l_failed}"
        l_ctx.close()
        browser.close()


def test_faz52_mirror_vault_chrono_warden_and_2x2_analytics(game_server):
    """Faz 52: Verify 10th arena MIRROR_VAULT (5x2 grid + 45deg minimap), 8 Party Presets (4x2),
    12 Trials, 5 Bosses (CHRONO_WARDEN), 18 Cards, 21 Synergies, 20 Achievements, symmetric 2x2
    4-card SVG Workshop Analytics, and live MIRROR_VAULT gameplay with zero errors."""
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)

        page.goto(game_server, wait_until="networkidle")
        page.wait_for_selector("#hud")

        # 1. Menu: 10 arenas (5x2), MIRROR_VAULT minimap, 8 presets (4x2), 12 trials, 5 bosses
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        assert page.locator("#arenaSelect .seg-btn").count() == 10
        assert page.locator("#presetsGrid .preset-btn").count() == 8
        assert page.locator('#presetsGrid button[data-preset-id="MIRROR_BILLIARDS"]').count() == 1
        assert page.locator('#presetsGrid button[data-preset-id="CHRONO_OVERCLOCK"]').count() == 1

        page.locator('#arenaSelect button[data-val="MIRROR_VAULT"]').click()
        assert "AYNA" in page.locator("#arenaDescNote").inner_text().upper()
        assert page.locator("#arenaDescNote svg line").count() >= 4, "MIRROR_VAULT mini-SVG draws 45deg mirror lines"

        page.locator('#modeSelect button[data-val="TRIALS"]').click()
        assert page.locator("#trialsStageGrid .trial-stage-btn").count() == 12
        page.locator('#trialsStageGrid button[data-trial-idx="11"]').click()
        assert "AYNA BİLARDOSU" in page.locator("#trialsDescNote").inner_text().upper()

        page.locator('#modeSelect button[data-val="BOSS_RUSH"]').click()
        assert page.locator("#bossRushPreview .boss-rush-card").count() == 5
        assert "ZAMAN BEKÇİSİ" in page.locator("#bossRushPreview").inner_text().upper()

        # 2. Workshop: 18 Cards, 21 Synergies, 20 Achievements, PHASE_DODGE/SYN_TEMPORAL_ECHO previews & 2x2 SVG Analytics
        page.locator("#tabBtnWorkshop").click()
        assert page.locator("#cardsCodexGrid .card-codex-item").count() == 18
        assert page.locator("#synergiesList .synergy-card").count() == 21
        assert page.locator("#achievementsList .ach-item").count() == 20
        assert page.locator('#cardsCodexGrid .card-codex-item[data-card-id="PHASE_DODGE"]').count() == 1
        assert page.locator('#cardsCodexGrid .card-codex-item[data-card-id="RICOCHET_SPLIT"]').count() == 1

        # Verify symmetric 2x2 4-card SVG Analytics (equal card widths in 2 columns)
        page.locator("#wsJumpProgress").click()
        page.wait_for_timeout(150)
        page.locator("#workshopAnalyticsWrap").scroll_into_view_if_needed()
        page.wait_for_timeout(150)
        cards = page.locator("#workshopAnalyticsWrap .analytics-card")
        assert cards.count() == 4
        boxes = [cards.nth(i).bounding_box() for i in range(4)]
        assert all(b is not None for b in boxes)
        # Card 0 & Card 1 sit in row 1; Card 2 & Card 3 sit in row 2 with symmetric widths!
        assert abs(boxes[0]["width"] - boxes[1]["width"]) < 6
        assert abs(boxes[2]["width"] - boxes[3]["width"]) < 6
        assert abs(boxes[0]["width"] - boxes[2]["width"]) < 6

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz52_workshop_2x2_analytics.png"))

        # Preview SYN_TEMPORAL_ECHO live animation popover
        page.locator("#wsJumpCodex").click()
        page.wait_for_timeout(120)
        echo_syn = page.locator('#synergiesList .synergy-card[data-syn-id="SYN_TEMPORAL_ECHO"]')
        assert echo_syn.count() == 1
        echo_syn.scroll_into_view_if_needed()
        echo_syn.hover()
        page.wait_for_selector("#synergyPopover:not(.hidden)")
        assert "Zaman Yankısı" in page.locator("#synPopTitle").inner_text()
        page.keyboard.press("Escape")

        # 3. Launch MIRROR_VAULT live match -> fire Magnum shots & capture visual screenshot
        page.locator("#tabBtnMatch").click()
        page.locator('#modeSelect button[data-val="AI"]').click()
        page.locator('#weaponSelect button[data-val="MAGNUM"]').click()
        page.locator('#arenaSelect button[data-val="MIRROR_VAULT"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_timeout(350)
        page.keyboard.press("Space")
        page.wait_for_timeout(240)
        page.keyboard.press("Space")
        page.wait_for_timeout(240)

        hud_box = page.locator("#hud").bounding_box()
        assert hud_box is not None and hud_box["height"] <= 96
        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz52_mirror_vault.png"))

        assert errors == [], f"Faz 52 Desktop E2E errors: {errors}"
        assert failed == [], f"Faz 52 Desktop E2E failed requests: {failed}"
        context.close()

        # 4. Mobile portrait (390x844): 2x2 analytics cleanly collapses to 1 column with zero overflow
        m_ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
        m_page = m_ctx.new_page()
        m_errors, m_failed = attach_error_collectors(m_page)
        m_page.goto(game_server, wait_until="networkidle")
        m_page.wait_for_selector("#hud")
        m_page.locator("#btnMenu").tap()
        m_page.wait_for_selector("#menuModal:not(.hidden)")
        assert m_page.evaluate("document.documentElement.scrollWidth <= 391") is True
        m_page.locator("#tabBtnWorkshop").tap()
        m_page.wait_for_timeout(150)
        assert m_page.evaluate("document.documentElement.scrollWidth <= 391") is True
        m_cards = m_page.locator("#workshopAnalyticsWrap .analytics-card")
        assert m_cards.count() == 4
        mb0 = m_cards.nth(0).bounding_box()
        mb1 = m_cards.nth(1).bounding_box()
        assert mb0 is not None and mb1 is not None and mb1["y"] > mb0["y"] + 40, "Mobile portrait analytics stack into 1 column"
        assert m_errors == [], f"Faz 52 Mobile E2E errors: {m_errors}"
        assert m_failed == [], f"Faz 52 Mobile E2E failed requests: {m_failed}"
        m_ctx.close()
        browser.close()


def test_faz53_55_polish_rally_draft_and_mobile(game_server):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        # 1. Desktop (1280x720): Focus management, ARIA sync, CRT fallback, MIRROR_VAULT obsidian-cyan sky & new controls
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()
        errors, failed = attach_error_collectors(page)

        page.goto(f"{game_server}?seed=20261202", wait_until="networkidle")
        page.wait_for_selector("#hud")

        # Open menu -> #btnStartMatch gets focus & segmented buttons carry aria-pressed
        page.locator("#btnMenu").click()
        page.wait_for_selector("#menuModal:not(.hidden)")
        assert page.evaluate("document.activeElement?.id") == "btnStartMatch", "Menu focuses #btnStartMatch on open"
        assert page.locator('#modeSelect button[data-val="AI"]').get_attribute("aria-pressed") == "true"
        assert page.locator('#modeSelect button[data-val="PVP"]').get_attribute("aria-pressed") == "false"

        # Verify #btnReplayExport and #btnDraftSurvivalPivot exist cleanly
        assert page.locator("#btnReplayExport").count() == 1
        assert page.locator("#btnDraftSurvivalPivot").count() == 1

        # Switch to Workshop tab -> toggle colorblind & GFX CRT mode and verify aria-pressed updates
        page.locator("#tabBtnWorkshop").click()
        cb_btn = page.locator("#btnColorblind")
        cb_btn.scroll_into_view_if_needed()
        cb_btn.click()
        assert cb_btn.get_attribute("aria-pressed") == "true"
        cb_btn.click()
        assert cb_btn.get_attribute("aria-pressed") == "false"

        # Cycle GFX mode to CRT and back to CLEAN (ensuring zero console errors)
        gfx_btn = page.locator("#btnGfxMode")
        gfx_btn.scroll_into_view_if_needed()
        gfx_btn.click()  # CRT
        page.wait_for_timeout(80)
        assert "CRT" in gfx_btn.inner_text().upper()
        gfx_btn.click()  # BLOOM
        gfx_btn.click()  # CLEAN

        # Switch back to Match tab -> launch MIRROR_VAULT match -> verify obsidian-cyan sky (B > R at sky band)
        page.locator("#tabBtnMatch").click()
        page.locator('#modeSelect button[data-val="AI"]').click()
        page.locator('#arenaSelect button[data-val="MIRROR_VAULT"]').click()
        page.locator('#weaponSelect button[data-val="MAGNUM"]').click()
        page.locator("#btnStartMatch").click()
        page.locator("#menuModal").wait_for(state="hidden")
        page.wait_for_timeout(400)
        page.keyboard.press("Space")
        page.wait_for_timeout(260)

        sky_rgb = page.evaluate("""() => {
            const c = document.getElementById('gameCanvas');
            const ctx = c.getContext('2d');
            const d = ctx.getImageData(Math.floor(c.width * 0.5), Math.floor(c.height * 0.14), 1, 1).data;
            return [d[0], d[1], d[2]];
        }""")
        assert sky_rgb[2] > sky_rgb[0], f"MIRROR_VAULT sky should be obsidian-cyan (B > R), got RGB={sky_rgb}"

        if SCREENSHOT_DIR:
            os.makedirs(SCREENSHOT_DIR, exist_ok=True)
            page.screenshot(path=os.path.join(SCREENSHOT_DIR, "e2e_faz53_mirror_vault_sky.png"))

        assert errors == [], f"Faz 53-55 Desktop E2E errors: {errors}"
        assert failed == [], f"Faz 53-55 Desktop E2E failed requests: {failed}"
        context.close()

        # 2. Mobile Landscape (844x390): #hud <= 52px even with Surge HUD pill visible
        ml_ctx = browser.new_context(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
        ml_page = ml_ctx.new_page()
        ml_errors, ml_failed = attach_error_collectors(ml_page)
        ml_page.goto(game_server, wait_until="networkidle")
        ml_page.wait_for_selector("#hud")
        ml_page.evaluate("""() => {
            const p = document.getElementById('surgeHudPill');
            if (p) { p.textContent = 'SURGE 5s'; p.classList.remove('hidden'); }
        }""")
        ml_page.wait_for_timeout(80)
        ml_hud_box = ml_page.locator("#hud").bounding_box()
        assert ml_hud_box is not None and ml_hud_box["height"] <= 52, f"Mobile landscape HUD exceeded 52px: {ml_hud_box}"
        assert ml_page.locator("#surgeHudPill").is_visible(), "Surge HUD pill stays visible on mobile landscape"
        assert ml_errors == [], f"Faz 53-55 Mobile Landscape errors: {ml_errors}"
        assert ml_failed == [], f"Faz 53-55 Mobile Landscape failed requests: {ml_failed}"
        ml_ctx.close()

        # 3. Mobile Portrait (390x844): Replay controls wrap inside viewport without horizontal overflow
        mp_ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
        mp_page = mp_ctx.new_page()
        mp_errors, mp_failed = attach_error_collectors(mp_page)
        mp_page.goto(game_server, wait_until="networkidle")
        mp_page.wait_for_selector("#hud")
        mp_page.evaluate("""() => {
            const bar = document.getElementById('replayControls');
            if (bar) bar.classList.remove('hidden');
            document.getElementById('btnReplayClipLast')?.classList.remove('hidden');
            document.getElementById('btnReplayClipBest')?.classList.remove('hidden');
        }""")
        mp_page.wait_for_timeout(80)
        rc_box = mp_page.locator("#replayControls").bounding_box()
        assert rc_box is not None and rc_box["width"] <= 390, f"Portrait replay controls overflowed 390px: {rc_box}"
        assert mp_page.evaluate("document.documentElement.scrollWidth <= 391") is True
        assert mp_errors == [], f"Faz 53-55 Mobile Portrait errors: {mp_errors}"
        assert mp_failed == [], f"Faz 53-55 Mobile Portrait failed requests: {mp_failed}"
        mp_ctx.close()
        browser.close()
















