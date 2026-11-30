import { ExternalLink } from "lucide-react";
import { PILOT_PLANS } from "@/lib/data/plans";
import { PROGRAMS } from "@/lib/data/programs";
import { PREREQS } from "@/lib/data/prereqs";

export const metadata = { title: "How Pathway works" };

const L = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noreferrer">{children} <ExternalLink size={12} /></a>;

export default function Sources() {
  return (
    <div className="page prose-page">
      <h1>How Pathway works</h1>
      <p className="lead">Pathway splits the work in two. The AI handles conversation: it interviews you and explains your plan. Deterministic rules handle anything that must be correct: requirements, prerequisites, credit, and transfer.</p>

      <h2>The AI&rsquo;s job</h2>
      <ul className="prose">
        <li><strong>Interview.</strong> Google Gemini reads your answers in plain language and turns them into a structured profile: major, GPA, AP scores, prior courses, work hours, and goals. Pathway checks every field it returns (for example, an AP exam name must match UT&rsquo;s list) before using it.</li>
        <li><strong>Plan questions.</strong> On the plan page you can ask why a term is hard or ask for a change. The AI only sees your plan and Pathway&rsquo;s data. When it proposes moving a course, the rule engine re-checks the whole plan and rejects the move if it breaks a prerequisite.</li>
        <li><strong>Starting plan.</strong> From your answers, Pathway&rsquo;s rule engine builds a complete first plan: credit you already have is applied, early terms are balanced for your workload, and the plan becomes yours to edit.</li>
        <li><strong>Course suggestions.</strong> For each requirement that still needs a course, the AI picks one from that requirement&rsquo;s real options and explains the fit with your goals. You accept or dismiss each one.</li>
        <li><strong>Without a key.</strong> If the site has no AI key, the interview switches to guided questions with rule-based answer parsing, and everything else still works.</li>
      </ul>

      <h2>The rules&rsquo; job</h2>
      <ul className="prose">
        <li><strong>Degree plans.</strong> {PILOT_PLANS.length} majors were transcribed by hand from the 2026–2028 catalog&rsquo;s Plan of Study pages: {PILOT_PLANS.map((p) => p.name).join("; ")}. The other {PROGRAMS.length - PILOT_PLANS.length}-plus programs are read live from their official catalog page and marked unverified.</li>
        <li><strong>Prerequisites.</strong> {PREREQS.length} prerequisites were verified in the catalog&rsquo;s course search and are enforced as errors ({PREREQS.map((p) => p.course).join(", ")}). For every other course on your plan, Pathway looks the course up in the <a href="https://catalog.utexas.edu/" target="_blank" rel="noreferrer">UT catalog&rsquo;s course search</a>, shows its prerequisite sentence word for word, and turns the course numbers in it into checks: a prerequisite placed in the same or a later term is an error, and one missing from the plan is a warning. Conditions Pathway cannot check, like upper-division standing or consent of instructor, are listed for you to confirm. Other ordering comes from UT&rsquo;s suggested plan and shows as a warning.</li>
        <li><strong>AP credit.</strong> Each score is matched to UT&rsquo;s credit table, then to an open slot in your degree. Credit that fills nothing is marked &ldquo;don&rsquo;t claim,&rdquo; because each hour costs $10 to claim.</li>
        <li><strong>Transfer credit.</strong> Community college courses are matched with UT&rsquo;s Texas Common Course Numbering table. Courses below C- never transfer.</li>
        <li><strong>Readiness.</strong> Work hours and GPA can lighten your first term by moving core courses later. Grade data flags early courses where students historically struggle. These are suggestions: no course or major is ever hidden because of your grades.</li>
      </ul>

      <h2>Why this matters</h2>
      <ul className="prose">
        <li>UT reported a four-year graduation rate of 77.7% in fall 2026, so roughly one student in five takes longer (<L href="https://reports.utexas.edu/reporting/student-achievement">UT IRRIS, student achievement</L>).</li>
        <li>Texas public universities may charge resident undergraduates up to the nonresident tuition rate once they attempt 30 or more hours beyond their degree (<L href="https://texas.public.law/statutes/tex._educ._code_section_54.014">Tex. Educ. Code § 54.014</L>).</li>
        <li>The median full-time academic advisor in a national NACADA survey had 296 advisees (<L href="https://nacada.ksu.edu/Resources/Clearinghouse/View-Articles/Advisor-to-Student-Ratio-Caseload-Resources.aspx">NACADA</L>).</li>
      </ul>

      <h2>Sources</h2>
      <ul className="prose small">
        <li><L href="https://catalog.utexas.edu/undergraduate/programs/">UT Austin Undergraduate Catalog 2026–2028, program pages and Plans of Study</L></li>
        <li><L href="https://catalog.utexas.edu/undergraduate/general-education/">UT Austin Catalog, general education and the 42-hour core curriculum</L></li>
        <li><L href="https://testingservices.utexas.edu/search-undergraduate-exams">UT Student Testing Services, AP credit table</L> and <L href="https://testingservices.utexas.edu/information-incoming-students">information for incoming students</L></li>
        <li><L href="https://catalog.utexas.edu/general-information/appendices/texas-common-course-numbering-system/">UT Catalog, Texas Common Course Numbering System</L></li>
        <li><L href="https://admissions.utexas.edu/apply/transfer/">UT Office of Admissions, transfer credit resources</L></li>
        <li><L href="https://github.com/DereC4/ut-grade-data">ut-grade-data</L>, a compilation of UT&rsquo;s public grade distribution reports</li>
      </ul>

      <h2>Limits</h2>
      <ul className="prose">
        <li>Pathway is an unofficial student project for an AI and Communication class. It is not affiliated with or endorsed by UT Austin.</li>
        <li>It does not replace your academic advisor or UT&rsquo;s Interactive Degree Audit (IDA), which is the official record.</li>
        <li>Technical-area electives, minors, and honors options are shown as placeholders for you and your advisor to fill.</li>
        <li>Your answers are stored only in this browser. Interview messages are sent to Google Gemini to be read; do not share anything you would not put in an email.</li>
      </ul>
    </div>
  );
}
