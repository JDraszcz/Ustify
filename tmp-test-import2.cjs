const puppeteer = require("puppeteer-core");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const URL = "https://ustify-a27ea.web.app/";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"], defaultViewport: { width: 420, height: 900 } });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 150)); });
  await page.goto(URL, { waitUntil: "networkidle2", timeout: 60000 });
  await sleep(4000);
  const clickByText = async (txt) => {
    const els = await page.$$("*");
    for (const b of els) {
      const t = ((await b.evaluate((el) => (el.childElementCount === 0 ? el.innerText : ""))) || "").trim();
      if (t === txt || t.startsWith(txt)) { const r = await b.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, w: r.width, y: r.y }; }); if (r.x >= 0 && r.w > 0 && r.y >= 0) { await b.click(); return true; } }
    }
    return false;
  };
  await clickByText("J'ai déjà un compte");
  await sleep(1500);
  const inputs = await page.$$("input");
  await inputs[0].type("testeur9x2k@example.com");
  await inputs[1].type("MotDePasse123!");
  await clickByText("Se connecter");
  await sleep(5000);
  await page.mouse.click(418, 78); // hamburger
  await sleep(2000);
  await page.evaluate(() => {
    const els = [...document.querySelectorAll("div")].filter((d) => (d.innerText || "").trim() === "Paramètres" && d.getBoundingClientRect().x >= 0 && d.getBoundingClientRect().width > 0 && d.getBoundingClientRect().y < 400);
    if (els.length) els[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await sleep(2500);
  const fileInputs = await page.$$('input[type="file"]');
  await fileInputs[0].uploadFile("C:/tmp-apk/test.mp3");
  await sleep(3000);
  console.log("clic Importer:", await clickByText("Importer"));
  // attendre la fin de l'import (toast ou disparition de la liste) — le fichier fait 9 Mo, chunks de 700k -> ~13 chunks
  let done = false;
  for (let k = 0; k < 40; k++) {
    await sleep(3000);
    const txt = await page.evaluate(() => document.body.innerText);
    if (/importée\(s\) sur le serveur|Échec de l'import/.test(txt)) { console.log("TOAST:", txt.match(/.{0,20}(importée\(s\)|Échec).{0,30}/)?.[0]); done = true; break; }
  }
  console.log(">>> Import terminé:", done);
  console.log("Erreurs:", errors.length ? errors.slice(0, 6) : "aucune");
  await browser.close();
})().catch((e) => { console.error("FATAL", e); process.exit(1); });
