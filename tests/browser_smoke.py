"""Exercise the built starter at a project subpath in Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "example-tool")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                url=f"http://127.0.0.1:{server.server_port}/example-tool/"
                page.goto(url)
                page.wait_for_selector('#fall-live')
                assert page.inner_text('#fall-answer') == '5.654 m more at Saint John'
                page.set_viewport_size({"width":320,"height":844})
                assert page.locator('#next-fall').bounding_box()['y'] < 690
                page.press('#next-fall','Enter')
                assert '(+1 day)' in page.inner_text('#fall-b')
                page.select_option('#fall-date','2027-01-01')
                page.goto(url+page.get_attribute('#share-fall','href'))
                page.wait_for_selector('#fall-live')
                assert page.input_value('#fall-left')=='vancouver'
                assert page.input_value('#fall-date')=='2027-01-01'
                page.click('#fall-proof summary')
                assert '3.269 m' in page.inner_text('#fall-source')
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                page.goto(url)
                page.set_viewport_size({"width":1280,"height":1000})
                page.wait_for_function("document.querySelector('#day-date').min !== ''")
                page.fill("#day-date", page.locator("#day-date").get_attribute("min"))
                page.wait_for_selector("#day-tides tr")
                assert page.locator("#day-mode").get_attribute("aria-pressed") == "true"
                assert page.locator("#day-sunrise").inner_text() != "—"
                page.select_option("#day-station", "yarmouth")
                assert page.get_attribute('#tide-dial','href') == '/tide-and-dark/tidedial/?station=00365#lookup'
                page.select_option("#day-station", "vancouver")
                assert page.get_attribute('#tide-dial','href') == '/tide-and-dark/tidedial/?station=07735&at=2026-12-18T10:00Z'
                assert "America/Vancouver" in page.locator("#day-source").inner_text()
                assert "lat=" in page.locator("#day-weather-link").get_attribute("href")
                page.select_option('#day-photo-place','peggys-cove')
                assert page.locator('#day-station').input_value()=='halifax'
                assert '?station=00490&' in page.get_attribute('#tide-dial','href')
                assert 'not a prediction for Peggy' in page.locator('#day-photo-note').inner_text()
                assert 'Peggy' in page.locator('#day-light-place').inner_text()
                assert 'Halifax' in page.locator('#day-tide-place').inner_text()
                assert 'photo_place=peggys-cove' in page.locator('#day-photo-sky').get_attribute('href')
                page.get_by_text('Save this coastal location',exact=True).click()
                page.fill('#day-save-name','Photo trip');page.click('#day-save')
                page.reload();page.wait_for_function("document.querySelector('#day-date').min !== ''")
                page.get_by_text('Save this coastal location',exact=True).click()
                page.select_option('#day-photo-place','stanley-park')
                page.select_option('#day-saved',label='Photo trip');page.click('#day-load-saved')
                assert page.locator('#day-photo-place').input_value()=='peggys-cove'
                page.select_option('#day-station','vancouver')
                assert page.locator('#day-photo-place').input_value()==''
                page.screenshot(path=str(screenshots / "daylight.png"), full_page=True)
                first_day=page.locator("#day-date").get_attribute("min")
                last_day=page.locator("#day-date").get_attribute("max")
                if first_day <= "2026-12-09" <= last_day:
                    page.fill("#day-date","2026-12-09")
                    assert "8:57" in page.inner_text("#day-sunrise")
                selected=page.input_value("#day-date")
                expected=f"tide_station=vancouver&date={selected}#photography"
                assert expected in page.get_attribute("#day-photo-sky","href")
                page.select_option("#day-near","120")
                page.locator("#night-mode").click()
                page.wait_for_selector("#results:visible")
                assert page.input_value("#station")=="vancouver"
                assert page.input_value("#from")==selected
                assert page.input_value("#near")=="120"
                assert expected in page.get_attribute("#night-photo-sky","href")
                page.select_option("#near","60")
                page.fill("#from",first_day)
                page.click("#day-mode")
                assert page.input_value("#day-date")==first_day
                assert page.input_value("#day-near")=="60"
                page.click("#night-mode")
                page.wait_for_selector("#results:visible")
                page.select_option("#station","halifax")
                first=page.locator("#from").get_attribute("min")
                last=page.locator("#from").get_attribute("max")
                checks_launch_month=first <= "2026-12-01" <= last
                page.fill("#from","2026-12-01" if checks_launch_month else first)
                page.select_option("#days","30")
                page.wait_for_function("document.querySelectorAll('#rows tr').length > 0")
                count=page.locator("#rows tr").count()
                if checks_launch_month:
                    assert count==11
                    assert "22%" in page.locator("#rows tr").first.inner_text()
                page.locator("#rows button").first.click()
                low_day=page.locator("#rows button").first.inner_text()
                assert f"tide_station=halifax&date={low_day}#photography" in page.get_attribute("#chosen-sky","href")
                if checks_launch_month: assert "10:08" in page.locator("#chosen").inner_text()
                page.select_option("#below","below")
                assert page.locator("#rows tr").count() <= count
                page.select_option("#below","any")
                with page.expect_download() as saved: page.locator("#download").click()
                assert saved.value.suggested_filename.endswith(".csv")
                page.select_option("#station","point-atkinson")
                assert "America/Vancouver" in page.locator("#coverage").inner_text()
                page.screenshot(path=str(screenshots / "desktop.png"))
                page.set_viewport_size({"width":390,"height":844})
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.screenshot(path=str(screenshots / "mobile.png"))
                page.set_viewport_size({"width":320,"height":800})
                page.goto(url+"?mode=day&day_station=vancouver&day_date=2035-01-01")
                page.wait_for_selector("#day-warning:visible")
                assert page.input_value("#day-date")=="2035-01-01"
                assert "Official predictions cover" in page.inner_text("#day-warning")
                assert page.is_hidden("#day-results")
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                edition=json.loads((ROOT / "dist/daylight.json").read_text())
                page.clock.set_fixed_time(edition["retrieved"])
                page.goto(url+"?mode=day&day_station=halifax#same-wharf")
                page.wait_for_selector("#same-wharf[open]")
                assert "America/Halifax" in page.inner_text("#wharf-plan")
                for width in [320,1280]:
                    page.set_viewport_size({"width":width,"height":900})
                    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                    page.locator("#same-wharf").screenshot(path=str(screenshots/f"wharf-{width}.png"))
                visits=page.locator("#wharf-plan article")
                if visits.count():
                    assert visits.count()==2
                    for card in visits.all():
                        sketch=card.locator("img")
                        sketch.scroll_into_view_if_needed()
                        sketch.evaluate("img => img.decode()")
                        kind="high" if "High tide" in card.inner_text() else "low"
                        assert sketch.get_attribute("src")==f"./assets/wharf-{kind}.webp"
                        assert sketch.get_attribute("alt")
                    assert "Low tide" in page.inner_text("#wharf-plan")
                    assert "High tide" in page.inner_text("#wharf-plan")
                    for link in visits.locator("a").all():
                        assert "tide_station=halifax&date=" in link.get_attribute("href")
                else:
                    assert "No matching future pair" in page.inner_text("#wharf-plan")
                page.fill("#day-date",last_day)
                assert "No matching future pair" in page.inner_text("#wharf-plan")
                assert visits.count()==0
                page.clock.set_fixed_time(edition["through"])
                page.reload()
                page.wait_for_selector("#same-wharf[open]")
                assert "fresh tide edition" in page.inner_text("#wharf-plan")
                assert not errors, errors
                browser.close()
            print("Browser checks passed: project subpath, source data, interactive filters, CSV and mobile layout")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
