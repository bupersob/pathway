// Local stand-in for catalog.utexas.edu course search, for offline tests only. Fixture sentences are test data.
import http from "node:http";
const port = Number(process.argv[2] || 4012);
const FIX = {
  "M X27J": "Pre/Corequisites: Mathematics 408D, 408L, or 408S with a grade of at least C-.",
  "PHY X03L": "Prerequisite: Physics 303K and credit or registration for Physics 105M.",
  "ECE X02": "Prerequisite: Credit or registration for Mathematics 408C.",
  "ECE X12": "Prerequisite: Electrical and Computer Engineering 306 with a grade of at least C-; and credit or registration for Mathematics 408D or 408M.",
  "C S X39": "Pre/Corequisites: Computer Science 429, or 429H with a grade of at least C-.",
  "ECE X60N": "Prerequisite: Upper-division standing; consent of instructor.",
};
http.createServer((req, res) => {
  const q = decodeURIComponent(new URL(req.url, "http://x").searchParams.get("P") || "");
  const pre = FIX[q] ?? "";
  res.writeHead(200, { "content-type": "text/html" });
  res.end(`<html><body><div class="searchresult search-courseresult"><h2>${q}</h2><div class="courseblock"><p class="courseblocktitle"><strong>${q} Test Course</strong></p><p class="courseblockdesc">Course description. Three lecture hours a week for one semester. ${pre} Offered on the letter-grade basis only.</p></div></div></body></html>`);
}).listen(port, () => console.log("mock catalog on", port));
