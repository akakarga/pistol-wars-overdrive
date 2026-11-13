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
        assert page.locator("#themeGrid .theme-item").count() == 5
        assert page.locator("#achievementsList .ach-item").count() == 10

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
        page.wait_for_selector("#cardDraftModal:not(.hidden)", timeout=12000)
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
