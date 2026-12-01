"use client";

import { useMemo } from "react";
import { QRCodeSVG } from "qrcode.react";
import { DOC_TYPES } from "@/lib/catalog";
import { mulberry32 } from "@/lib/simulation";
import type { DocRequest } from "@/lib/types";
import { cn, fmtDate } from "@/lib/utils";

const COURSES = [
  ["IE 411", "Operations Research 2", 3],
  ["IE 412", "Production Systems", 3],
  ["IE 413", "Ergonomics 2", 3],
  ["IE 424", "Manufacturing and Quality Control", 3],
  ["IE 425", "Systems Engineering", 3],
  ["IE 426", "Facilities Planning and Design", 3],
  ["MATH 403", "Engineering Data Analysis", 3],
  ["GEd 109", "Science, Technology and Society", 3],
] as const;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Synthetic sample document. Always watermarked SAMPLE / DEMO. */
export function DocumentPreview({ req, className, compact, highlight }: { req: DocRequest; className?: string; compact?: boolean; highlight?: string[] }) {
  const cfg = DOC_TYPES[req.docType];
  const grades = useMemo(() => {
    const r = mulberry32(hash(req.studentId));
    return COURSES.slice(0, compact ? 5 : 8).map(([code, title, units]) => ({ code, title, units, grade: (1 + Math.round(r() * 6) * 0.25).toFixed(2) }));
  }, [req.studentId, compact]);
  const gwa = (grades.reduce((a, g) => a + Number(g.grade) * g.units, 0) / grades.reduce((a, g) => a + g.units, 0)).toFixed(4);
  const hl = (k: string) => (highlight?.includes(k) ? "outline outline-2 outline-offset-2 outline-[var(--amber)] rounded-sm" : "");

  return (
    <div
      className={cn("relative mx-auto aspect-[8.5/11] w-full overflow-hidden rounded-md bg-[#fbfaf6] text-[#222] shadow-[0_1px_2px_rgba(0,0,0,0.1),0_12px_32px_-12px_rgba(0,0,0,0.35)]", className)}
      style={{ fontFamily: "var(--font-geist)", containerType: "inline-size" }}
      aria-label={`Sample ${cfg.name} for ${req.studentId}`}
    >
      <div className="watermark" aria-hidden>
        SAMPLE
      </div>
      <div className="relative flex h-full flex-col p-[7cqw]" style={{ fontSize: "2.1cqw" }}>
        <div className={cn("text-center", hl("format"))}>
          <div style={{ fontSize: "1.7cqw", letterSpacing: "0.2em" }} className="uppercase text-[#666]">
            Registration Services Office · Sample layout
          </div>
          <div style={{ fontSize: "3.2cqw", fontFamily: "var(--font-serif)" }} className="mt-[1cqw]">
            {cfg.name}
          </div>
          <div style={{ fontSize: "1.6cqw" }} className="mt-[0.6cqw] text-[#9b2c2c]">
            DEMO DOCUMENT — NOT VALID FOR ANY OFFICIAL PURPOSE
          </div>
        </div>
        <div className="mt-[4cqw] grid grid-cols-2 gap-x-[3cqw] gap-y-[1cqw] border-y border-[#ddd] py-[2cqw]" style={{ fontSize: "1.9cqw" }}>
          <div className={hl("identity")}>
            <span className="text-[#888]">Name</span> <b>{req.studentAlias}</b>
          </div>
          <div className={hl("identity")}>
            <span className="text-[#888]">Student ID</span> <b className="font-mono">{req.studentId}</b>
          </div>
          <div className="col-span-2">
            <span className="text-[#888]">Program</span> {req.program}
          </div>
          <div>
            <span className="text-[#888]">Reference</span> <span className="font-mono">{req.id}</span>
          </div>
          <div>
            <span className="text-[#888]">Date issued</span> {fmtDate(new Date().toISOString())}
          </div>
        </div>

        {(req.docType === "CTC" || req.docType === "TOR") && (
          <table className={cn("mt-[2.5cqw] w-full", hl("accuracy"), hl("completeness"))} style={{ fontSize: "1.8cqw" }}>
            <thead>
              <tr className="border-b border-[#ccc] text-left text-[#777]">
                <th className="py-[0.6cqw] font-medium">Code</th>
                <th className="font-medium">Descriptive title</th>
                <th className="text-right font-medium">Units</th>
                <th className="text-right font-medium">Grade</th>
              </tr>
            </thead>
            <tbody>
              {grades.map((g) => (
                <tr key={g.code} className="border-b border-[#eee]">
                  <td className="py-[0.5cqw] font-mono">{g.code}</td>
                  <td>{g.title}</td>
                  <td className="text-right tnum">{g.units}</td>
                  <td className="text-right tnum">{g.grade}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {req.docType !== "CTC" && req.docType !== "TOR" && (
          <p className={cn("mt-[3cqw] leading-relaxed", hl("accuracy"), hl("completeness"))} style={{ fontSize: "2cqw" }}>
            This is to certify that <b>{req.studentAlias}</b> ({req.studentId}) {req.docType === "COG" || req.docType === "DIP" ? "has completed all academic requirements for the degree of" : "is officially enrolled in"}{" "}
            <b>{req.program}</b>. This certification is issued upon request for <i>{req.purpose.toLowerCase()}</i> purposes.
          </p>
        )}
        {(req.docType === "CTC" || req.docType === "TOR") && (
          <div className="mt-[1.5cqw] text-right" style={{ fontSize: "1.8cqw" }}>
            Weighted average: <b className="tnum">{gwa}</b>
          </div>
        )}

        <div className="mt-auto flex items-end justify-between">
          <div className={cn("flex items-end gap-[2cqw]", hl("signatory"))}>
            <div className="text-center" style={{ fontSize: "1.7cqw" }}>
              <div className="h-[5cqw] w-[24cqw] border-b border-[#333]">
                {req.certification && <span className="display block text-center italic text-[#33698a]" style={{ fontSize: "3cqw" }}>signed</span>}
              </div>
              <div className="mt-[0.5cqw] text-[#666]">{cfg.certification.signatory}</div>
            </div>
            {cfg.certification.drySeal && (
              <div
                className={cn("grid h-[11cqw] w-[11cqw] place-items-center rounded-full border text-center", req.certification?.drySeal ? "border-[#9b8f7a] bg-[radial-gradient(circle,#efe9dd,#e3dccd)] text-[#8a7f6c]" : "border-dashed border-[#ccc] text-[#bbb]")}
                style={{ fontSize: "1.3cqw" }}
              >
                {req.certification?.drySeal ? "DRY SEAL (sample)" : "dry seal"}
              </div>
            )}
          </div>
          <div className="text-center" style={{ fontSize: "1.4cqw" }}>
            <QRCodeSVG value={`REGISYNC-SAMPLE:${req.id}`} size={64} bgColor="transparent" style={{ width: "11cqw", height: "11cqw" }} />
            <div className="mt-[0.5cqw] text-[#888]">verification (demo)</div>
          </div>
        </div>
      </div>
    </div>
  );
}
