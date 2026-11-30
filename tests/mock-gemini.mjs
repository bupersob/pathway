// Local stand-in for the Gemini API, used only for offline testing of Pathway's AI code paths.
import http from "node:http";
const port = Number(process.argv[2] || 4010);
http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (req.method === "GET") { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ models: [{ name: "models/gemini-9.9-flash-tts", supportedGenerationMethods: ["generateContent"] }, { name: "models/gemini-9.0-flash", supportedGenerationMethods: ["generateContent"] }] })); return; }
    const j = JSON.parse(body || "{}");
    const sys = j.systemInstruction?.parts?.[0]?.text ?? "";
    const last = j.contents?.at(-1)?.parts?.[0]?.text ?? "";
    let out;
    if (sys.includes("interviewing")) {
      const rem = (sys.match(/Topics still needed, in order: (.*)\./) || [])[1] || "";
      const topics = rem.split(", ").map((t) => t.split(" ")[0]).filter(Boolean);
      const updates = {};
      const ap = [...last.matchAll(/(Calculus BC|Calculus AB|Chemistry|Psychology|Biology)\s*:?\s*([1-5])/gi)].map((m) => ({ exam: m[1], score: Number(m[2]) }));
      if (ap.length) updates.apScores = ap;
      if (/nursing/i.test(last)) updates.majorName = "Nursing (BSN)";
      if (/mechanical/i.test(last)) updates.majorName = "Mechanical Engineering (BSME)";
      if (/biolog|pre-?med/i.test(last)) updates.majorName = "Biology, Human Biology (BSBio)";
      const g = last.match(/gpa (?:is )?(\d\.\d+)/i); if (g) updates.gpa = Number(g[1]);
      const w = last.match(/(\d+) hours/i); if (w) updates.workHours = Number(w[1]);
      if (/robot|club|research|job/i.test(last)) { updates.experience = last.slice(0, 200); updates.goals = "Mock goal"; }
      const next = topics[0] && !last.includes("(The student opened") ? topics[0] : topics[0];
      out = { reply: `(mock AI) Got it. Next: ${next ?? "all done"}.`, topic: next ?? "done", updates };
    } else if (sys.includes("reviewing a UT Austin student's whole degree plan")) {
      const slots = [...last.matchAll(/- id=(\S+) \| [^|]+ \| options: ([^\n]*)/g)];
      out = {
        summary: "(mock AI) Your plan fits your interest in robotics, but your first fall is heavy.",
        picks: slots.map((m) => ({ slot: m[1], code: (m[2].split(";")[0] || "").replace(/\s*\(.*$/, "").trim(), reason: "(mock AI) Matches your goals." })).filter((x) => x.code),
        moves: [{ code: "ECE 319K", term: 1, summer: false, reason: "(mock AI) Start embedded systems early." }, { code: "M 340L", term: 4, summer: false, reason: "(mock AI) Balances your load." }],
        tips: [{ text: "(mock AI) Claim your Calculus BC credit for M 408C and M 408D." }],
      };
    } else if (sys.includes("open requirements")) {
      const slots = [...last.matchAll(/- id=(\S+) \| ([^|]+) \| options: ([^\n]*)/g)];
      out = { suggestions: slots.map((m) => ({ id: m[1], code: (m[3].split(";")[0] || "").replace(/\s*\(.*$/, "").trim(), reason: "(mock AI) Fits your stated goals." })).filter((x) => x.code) };
    } else {
      const m = last.match(/Term (\d+) \([^)]*\): ([^\n]*)/g) || [];
      const core = /Visual and Performing Arts|U\.S\. History/.exec(last);
      out = { answer: "(mock AI) Your heaviest term is the one with the most hours. I suggest moving a core class to summer.", moves: /move|lighten/i.test(last) && core ? [{ code: core[0], term: 1, summer: true }, { code: "ECE 411", term: 1, summer: false }] : [] };
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }));
  });
}).listen(port, () => console.log("mock gemini on", port));
