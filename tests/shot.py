import sys, json, asyncio
from playwright.async_api import async_playwright
BASE = "http://localhost:3000"
async def main(out, pages, example):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        for w, h, tag in [(1440, 900, "desk"), (390, 844, "mob")]:
            ctx = await b.new_context(viewport={"width": w, "height": h})
            pg = await ctx.new_page()
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            await pg.goto(BASE + "/")
            if example:
                await pg.evaluate("""(ex) => localStorage.setItem('pathway:v1', ex)""", example)
            for path in pages:
                await pg.goto(BASE + path)
                await pg.wait_for_timeout(900)
                name = f"{out}/{tag}{path.replace('/','_') or '_home'}.png"
                await pg.screenshot(path=name, full_page=True)
                print(name)
            print("errors:", errs[:5])
            await ctx.close()
        await b.close()
out = sys.argv[1]; pages = sys.argv[2].split(","); example = sys.argv[3] if len(sys.argv) > 3 else None
asyncio.run(main(out, pages, example))
