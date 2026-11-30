import sys, asyncio
from playwright.async_api import async_playwright
import os
BASE=os.environ.get("BASE","http://localhost:3000")
async def main(which, out, pages, width):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": width, "height": 900})
        pg = await ctx.new_page(); errs=[]
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type=="error" else None)
        await pg.goto(BASE+"/")
        await pg.get_by_role("button", name="incoming engineering freshman" if which=="freshman" else "current economics student").click()
        await pg.wait_for_url("**/plan"); await pg.wait_for_timeout(1200)
        for path in pages:
            await pg.goto(BASE+path); await pg.wait_for_timeout(1000)
            f=f"{out}/{which}{width}{path.replace('/','_')}.png"; await pg.screenshot(path=f, full_page=True); print(f)
        print("errors:", errs[:5]); await b.close()
asyncio.run(main(sys.argv[1], sys.argv[2], sys.argv[3].split(","), int(sys.argv[4]) if len(sys.argv)>4 else 1440))
