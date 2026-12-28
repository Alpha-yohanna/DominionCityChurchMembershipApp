"use client";

import { useState } from "react";
import type { TrendPoint } from "@/lib/domain/types";

/**
 * Stacked columns: returning + first-time attendees per service.
 * Palette validated with the dataviz validator on #ffffff:
 *   #2878c8 (returning) / #f47230 (first-time) — CVD ΔE 24.1, normal ΔE 34.0.
 * Orange is <3:1 on white, so relief is provided: total labels on each cap,
 * a legend, per-column tooltips, and a table view.
 */
const RETURNING = "#2878c8";
const FIRST_TIME = "#f47230";
const BAR_MAX = 24;

function niceMax(v: number): number {
  if (v <= 10) return 10;
  const pow = 10 ** Math.floor(Math.log10(v));
  const step = pow / 2;
  return Math.ceil(v / step) * step;
}

export function AttendanceTrendChart({ points }: { points: TrendPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  if (points.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">No past services to chart yet.</p>;
  }

  const width = 640;
  const height = 240;
  const pad = { top: 22, right: 8, bottom: 28, left: 36 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(...points.map((p) => p.attendees)));
  const ticks = [0, max / 2, max];
  const band = plotW / points.length;
  const barW = Math.min(BAR_MAX, band * 0.55);
  const y = (v: number) => pad.top + plotH - (v / max) * plotH;
  const hovered = hover !== null ? points[hover] : null;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <ul className="flex items-center gap-4 text-xs text-muted-foreground" aria-label="Legend">
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: RETURNING }} aria-hidden /> Returning attendees
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: FIRST_TIME }} aria-hidden /> First-time attendees
          </li>
        </ul>
        <button
          type="button"
          onClick={() => setShowTable((s) => !s)}
          className="text-xs font-semibold text-brand hover:underline"
          aria-expanded={showTable}
        >
          {showTable ? "Show chart" : "View as table"}
        </button>
      </div>

      {showTable ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 font-medium">Service date</th>
                <th className="py-2 text-right font-medium">Attendees</th>
                <th className="py-2 text-right font-medium">Returning</th>
                <th className="py-2 text-right font-medium">First-time</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.serviceId} className="border-b last:border-0">
                  <td className="py-2 text-brand-navy">{p.label}</td>
                  <td className="tabular py-2 text-right font-medium text-brand-navy">{p.attendees}</td>
                  <td className="tabular py-2 text-right">{p.attendees - p.firstTimers}</td>
                  <td className="tabular py-2 text-right">{p.firstTimers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label="Attendance per service, split into returning and first-time attendees">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="#e3e8ef" strokeWidth={1} />
                <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="#5b6b7f">
                  {t.toLocaleString()}
                </text>
              </g>
            ))}
            {points.map((p, i) => {
              const cx = pad.left + band * i + band / 2;
              const x = cx - barW / 2;
              const returning = p.attendees - p.firstTimers;
              const yReturningTop = y(returning);
              const yTop = y(p.attendees);
              const firstH = Math.max(0, yReturningTop - yTop - (p.firstTimers > 0 ? 2 : 0));
              const dim = hover !== null && hover !== i;
              return (
                <g key={p.serviceId} opacity={dim ? 0.45 : 1}>
                  {/* returning: square at baseline, rounded top only if it is the top segment */}
                  <path
                    d={roundedTopRect(x, yReturningTop, barW, y(0) - yReturningTop, p.firstTimers > 0 ? 0 : 4)}
                    fill={RETURNING}
                  />
                  {p.firstTimers > 0 && <path d={roundedTopRect(x, yTop, barW, firstH, 4)} fill={FIRST_TIME} />}
                  <text x={cx} y={yTop - 6} textAnchor="middle" fontSize={11} fontWeight={600} fill="#102a43">
                    {p.attendees}
                  </text>
                  <text x={cx} y={height - 8} textAnchor="middle" fontSize={11} fill="#5b6b7f">
                    {p.label}
                  </text>
                  {/* oversized hit target */}
                  <rect
                    x={pad.left + band * i}
                    y={pad.top}
                    width={band}
                    height={plotH + pad.bottom}
                    fill="transparent"
                    tabIndex={0}
                    aria-label={`${p.label}: ${p.attendees} attendees, ${p.firstTimers} first-time`}
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    className="outline-none"
                  />
                </g>
              );
            })}
          </svg>
          {hovered && hover !== null && (
            <div
              className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border bg-popover px-3 py-2 text-xs shadow-md"
              style={{ left: `${((pad.left + band * hover + band / 2) / width) * 100}%` }}
              role="status"
            >
              <p className="font-semibold text-brand-navy">{hovered.label}</p>
              <p className="tabular mt-1 text-muted-foreground">
                <span className="mr-1.5 inline-block size-2 rounded-sm" style={{ background: RETURNING }} />
                Returning <strong className="text-brand-navy">{hovered.attendees - hovered.firstTimers}</strong>
              </p>
              <p className="tabular text-muted-foreground">
                <span className="mr-1.5 inline-block size-2 rounded-sm" style={{ background: FIRST_TIME }} />
                First-time <strong className="text-brand-navy">{hovered.firstTimers}</strong>
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function roundedTopRect(x: number, y: number, w: number, h: number, r: number): string {
  if (h <= 0) return "";
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
}
