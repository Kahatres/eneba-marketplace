"""Optional local smoke test against an isolated, seeded development server."""
import os
import uuid
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:8080"


def matches_store(url, sort=""):
    """Match the selected filters regardless of URL parameter order."""
    parts = urlsplit(url)
    query = parse_qs(parts.query)
    return (
        parts.path == "/store"
        and query.get("platform") == ["Steam"]
        and query.get("region") == ["GLOBAL"]
        and query.get("max") == ["10"]
        and query.get("sort", [""]) == [sort]
    )


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROME_PATH"))
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(5000)
    page.add_init_script("""window.addEventListener('securitypolicyviolation', event => {
        document.documentElement.dataset.blocked = event.violatedDirective;
    });""")
    for route, heading in [("/this-page-does-not-exist", "Page not found"),
                           ("/product/999999", "Product not found")]:
        assert page.goto(base + route).status == 404
        page.get_by_role("heading", name=heading).wait_for()
        assert page.get_by_text("Try again").count() == 0
        page.get_by_role("link", name="Back to store").click()
        page.locator(".card").first.wait_for()
    page.goto(base)
    page.locator(".hero").wait_for()
    assert page.locator("html").get_attribute("data-blocked") is None
    assert "url(" in page.locator(".hero").evaluate("el => getComputedStyle(el).backgroundImage")
    for value in ["{bad", "null", "[{}]", "{}"]:
        page.evaluate("v => localStorage.setItem('cart', v)", value)
        page.goto(base + "/cart")
        page.get_by_text("Your cart is empty").wait_for()
    page.goto(base + "/product/1145360")
    page.locator(".row button").first.click()
    page.get_by_text("View cart").click()
    page.get_by_text("Checkout", exact=True).click()
    page.get_by_text("New here? Register").click()
    page.fill("[name=email]", uuid.uuid4().hex + "@example.com")
    page.fill("[name=password]", uuid.uuid4().hex)
    page.click(".panel button")
    page.get_by_text("Total €7.99").wait_for()
    page.evaluate("""() => {
        const cart = JSON.parse(localStorage.cart);
        cart[0].cents = 1;
        localStorage.cart = JSON.stringify(cart);
    }""")
    page.reload()
    with page.expect_response("**/api/checkout") as attempt:
        page.get_by_text("Pay €0.01", exact=False).click()
    assert attempt.value.status == 409
    page.get_by_role("alert").wait_for()
    page.get_by_text("Total €7.99").wait_for()
    assert page.evaluate("async () => (await (await fetch('/api/orders')).json()).length") == 0
    page.get_by_text("Pay €7.99", exact=False).click()
    code = page.locator("code").inner_text()
    assert code.startswith("DEMO-")
    page.reload()
    assert page.locator("code").inner_text() == code
    page.get_by_text("Log out").click()
    page.wait_for_selector(".hero")
    assert page.evaluate("localStorage.cart") == "[]"
    browser.close()
    print("PASS: corrupt storage, sign-in, price refresh, confirmation, key, logout")

    # New context for a two-tab checkout, then an account switch without a
    # storage notification, as can happen if the session cookie changes.
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROME_PATH"))
    context = browser.new_context()
    context.set_default_timeout(5000)
    a, b = context.new_page(), context.new_page()

    def register():
        response = context.request.post(base + "/api/register", headers={"X-Market": "1"},
            data={"email": uuid.uuid4().hex + "@example.com", "password": uuid.uuid4().hex})
        assert response.ok
        return response.json()

    first = register()
    for tab, product in [(a, 1145360), (b, 413150)]:
        tab.goto(f"{base}/product/{product}")
        tab.locator(".row button").first.wait_for()
    for tab in (a, b):
        tab.locator(".row button").first.click()
        tab.get_by_text("View cart").wait_for()
    for tab in (a, b):
        tab.get_by_label("Cart 2", exact=True).wait_for()
        tab.goto(base + "/checkout")
        tab.get_by_text(first, exact=True).wait_for()
        assert tab.locator(".row").count() == 2
    a.locator('button:has-text("Pay")').click()
    a.locator("code").first.wait_for()
    b.get_by_text("Your cart is empty").wait_for()
    receipts = context.request.get(base + "/api/orders").json()
    assert len(receipts) == 2 and len({r["id"] for r in receipts}) == 1
    b.goto(base + "/product/1145360")
    b.locator(".row button").first.click()
    b.get_by_text("View cart").wait_for()
    b.goto(base + "/checkout")
    b.get_by_text(first, exact=True).wait_for()
    second = register()
    assert first != second
    b.locator('button:has-text("Pay")').click()
    assert "account changed" in b.get_by_role("alert").inner_text()
    assert context.request.get(base + "/api/orders").json() == []
    browser.close()
    print("PASS: cross-tab edits, single order, stale account rejection")

    browser = playwright.chromium.launch(executable_path=os.getenv("CHROME_PATH"))
    for width in [390, 1380]:
        page = browser.new_page(viewport={"width": width, "height": 900})
        page.set_default_timeout(5000)
        page.goto(base)
        for label in ["My orders", "Global keys"]:
            link = page.get_by_role("link", name=label, exact=True)
            link.wait_for()
            box = link.bounding_box()
            assert box and 0 <= box["x"] <= width - box["width"] + 1
        page.get_by_label("Show Elden Ring", exact=True).click()
        assert page.locator(".hero h1").inner_text() == "Elden Ring"
        page.get_by_label("Save Elden Ring", exact=True).click()
        page.get_by_label("Saved games", exact=True).click()
        page.locator(".card").wait_for()
        assert page.locator(".card").count() == 1
        page.get_by_label("Unsave Elden Ring", exact=True).click()
        page.get_by_text("Explore games").wait_for()
        search = page.locator('input[name=q]')
        search.fill("elden rng")
        page.locator(".results img").first.wait_for()
        search.press("ArrowDown")
        search.press("Enter")
        page.locator(".lowest").wait_for()
        assert "Elden Ring" in page.locator("h1").inner_text()
        page.wait_for_function("document.title.includes('Elden Ring')")
        page.locator(".crumb a").last.click()
        page.locator(".card").first.wait_for()
        assert "genre=RPG" in page.url and "RPG" in page.locator("h1").inner_text()
        page.goto(base + "/store")
        page.locator(".card").first.wait_for()
        if width < 720:
            page.locator(".toggle").click()
        page.locator('[name=platform][value=Steam]').check()
        page.locator('[name=region][value=GLOBAL]').check()
        page.locator('[name=max]').fill("10")
        page.get_by_text("Apply filters").click()
        page.wait_for_url(matches_store)
        page.locator("select").select_option("low")
        page.wait_for_url(lambda url: matches_store(url, sort="low"))
        page.locator(".card").first.wait_for()
        assert "GLOBAL" in page.locator("h1").inner_text()
        prices = [float(t[1:]) for t in page.locator(".card b").all_inner_texts()]
        assert len(prices) == 3 and sorted(prices) == prices and max(prices) <= 10
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.close()
    browser.close()
    print("PASS: featured games, wishlist, live search, combined filters and sort")

    browser = playwright.chromium.launch(executable_path=os.getenv("CHROME_PATH"))
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(5000)
    reads = []
    page.on("request", lambda r: reads.append(r.url) if urlsplit(r.url).path == "/api/me" else None)
    page.goto(base)
    page.locator(".hero").wait_for()
    orders = page.locator('nav a[href="/orders"]')
    for width in [320, 360, 390, 430]:
        page.set_viewport_size({"width": width, "height": 844})
        orders.click(trial=True)
        assert orders.bounding_box()["y"] == page.locator('nav a[href="/store"]').bounding_box()["y"]
        assert page.evaluate("document.querySelector('nav .wrap').scrollWidth <= document.querySelector('nav .wrap').clientWidth")
    orders.click()
    page.get_by_text("New here? Register").click()
    page.fill("[name=email]", uuid.uuid4().hex + "@example.com")
    page.fill("[name=password]", uuid.uuid4().hex)
    page.click(".panel button")
    page.get_by_text("Order history", exact=True).wait_for()
    page.get_by_role("link", name="Global keys", exact=True).click()
    page.locator(".card").first.wait_for()
    page.locator("select").select_option("high")
    page.wait_for_url(lambda url: parse_qs(urlsplit(url).query).get("sort") == ["high"])
    page.locator(".card a").first.click()
    page.locator(".lowest").wait_for()
    page.go_back()
    page.locator(".card").first.wait_for()
    assert page.locator("select").input_value() == "high"
    orders.click()
    page.get_by_text("Order history", exact=True).wait_for()
    page.get_by_text("Log out", exact=True).click()
    page.locator(".hero").wait_for()
    orders.click()
    page.locator(".panel").wait_for()
    assert len(reads) == 1, reads
    page.reload()
    page.locator(".panel").wait_for()
    assert len(reads) == 2, reads
    browser.close()
    print("PASS: mobile orders, registration, filters, back, logout, one session read per load")
