import "server-only";

import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";

import { formatMoney, type GuideDay, type GuidePlan, type GuideStyle } from "@/lib/guide-options";

import { type GuideFonts, pdfSafe } from "./fonts";

interface Theme {
  paper: string;
  ink: string;
  muted: string;
  faint: string;
  accent: string;
  accentSoft: string;
  card: string;
  rule: string;
  size: number;
  /** Full-bleed cover + glance page, or a compact masthead on page one. */
  cover: "full" | "masthead";
  dayBreak: boolean;
  schedule: "timeline" | "table";
  margin: number;
}

const THEMES: Record<GuideStyle, Theme> = {
  editorial: {
    paper: "#f6efe2", ink: "#1f1a14", muted: "#6b5f51", faint: "#9a8d7c", accent: "#c96442", accentSoft: "#f0d9c8",
    card: "#fbf7ee", rule: "#e3d7c1", size: 10, cover: "full", dayBreak: true, schedule: "timeline", margin: 46,
  },
  compact: {
    paper: "#f6efe2", ink: "#1f1a14", muted: "#6b5f51", faint: "#9a8d7c", accent: "#c96442", accentSoft: "#f0d9c8",
    card: "#fbf7ee", rule: "#e3d7c1", size: 8.6, cover: "masthead", dayBreak: false, schedule: "timeline", margin: 34,
  },
  classic: {
    paper: "#ffffff", ink: "#16130f", muted: "#4f473d", faint: "#8a8073", accent: "#c96442", accentSoft: "#f4e6dc",
    card: "#ffffff", rule: "#d9d2c6", size: 9.6, cover: "full", dayBreak: true, schedule: "table", margin: 50,
  },
};

interface Ctx {
  t: Theme;
  f: GuideFonts;
  s: (text: string) => string;
}

function Kicker({ c, children, color }: { c: Ctx; children: string; color?: string }) {
  return (
    <Text style={{ fontFamily: c.f.mono, fontSize: c.t.size * 0.72, letterSpacing: 1.6, color: color ?? c.t.accent, textTransform: "uppercase" }}>
      {c.s(children)}
    </Text>
  );
}

function Footer({ c, destination }: { c: Ctx; destination: string }) {
  return (
    <View
      fixed
      style={{
        position: "absolute", bottom: 22, left: c.t.margin, right: c.t.margin,
        flexDirection: "row", justifyContent: "space-between", borderTopWidth: 0.6, borderTopColor: c.t.rule, paddingTop: 6,
      }}
    >
      <Text style={{ fontFamily: c.f.mono, fontSize: 6.8, color: c.t.faint, letterSpacing: 1.2 }}>{c.s(`ATLAS · ${destination.toUpperCase()}`)}</Text>
      <Text
        style={{ fontFamily: c.f.mono, fontSize: 6.8, color: c.t.faint, letterSpacing: 1.2 }}
        render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
      />
    </View>
  );
}

function routeLine(days: GuideDay[]): string {
  const titles = days.map((d) => d.title);
  if (titles.length <= 6) return titles.join("  ·  ");
  return [...titles.slice(0, 5), "…", titles[titles.length - 1]].join("  ·  ");
}

function CoverInfo({ c, label, lines }: { c: Ctx; label: string; lines: string[] }) {
  return (
    <View style={{ marginBottom: 14 }} wrap={false}>
      <Kicker c={c}>{label}</Kicker>
      {lines.map((l, i) => (
        <Text key={i} style={{ fontFamily: c.f.sans, fontSize: c.t.size, color: c.t.ink, marginTop: 3, lineHeight: 1.45 }}>
          {c.s(l)}
        </Text>
      ))}
    </View>
  );
}

function FullCover({ c, plan }: { c: Ctx; plan: GuidePlan }) {
  const big = plan.destination.length > 22 ? 40 : 56;
  const classic = c.t.schedule === "table";
  return (
    <Page size="A4" style={{ backgroundColor: c.t.paper, padding: 0 }}>
      {!classic && <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 10, backgroundColor: c.t.accent }} />}
      <View style={{ flexGrow: 1, paddingHorizontal: c.t.margin + 8, paddingTop: classic ? 150 : 120, paddingBottom: 36, justifyContent: "space-between" }}>
        <View>
        <Kicker c={c}>Atlas · Travel guide</Kicker>
        <View style={{ width: 42, height: 2, backgroundColor: c.t.accent, marginTop: 14, marginBottom: 18 }} />
        <Text style={{ fontFamily: c.f.serif, fontSize: big, color: c.t.ink, lineHeight: 1.02 }}>{c.s(plan.destination)}</Text>
        <Text style={{ fontFamily: c.f.serif, fontStyle: c.f.builtin ? "normal" : "italic", fontSize: 17, color: c.t.muted, marginTop: 12 }}>
          {c.s(plan.subtitle)}
        </Text>
        </View>
        <View style={{ marginTop: 48, padding: 20, backgroundColor: c.t.card, borderRadius: classic ? 0 : 10, borderWidth: 0.7, borderColor: c.t.rule }}>
          {plan.style && <CoverInfo c={c} label="Travel style" lines={[plan.style.slice(0, 200)]} />}
          {plan.hotels.length > 0 && <CoverInfo c={c} label="Where to stay" lines={plan.hotels.slice(0, 4)} />}
          <CoverInfo c={c} label="Route" lines={[routeLine(plan.days)]} />
        </View>
      </View>
      <View style={{ paddingHorizontal: c.t.margin + 8, paddingBottom: 40, flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ fontFamily: c.f.mono, fontSize: 7, color: c.t.faint, letterSpacing: 1.4 }}>
          {c.s(`${plan.days.length} DAYS · PRINTED GUIDE`)}
        </Text>
        <Text style={{ fontFamily: c.f.mono, fontSize: 7, color: c.t.faint, letterSpacing: 1.4 }}>ATLAS</Text>
      </View>
    </Page>
  );
}

function highlights(d: GuideDay): string {
  return d.schedule
    .slice(1, 4)
    .map((s) => s.activity.split(/[,;(]| - | — /)[0].trim())
    .filter(Boolean)
    .join(" · ");
}

function Glance({ c, plan }: { c: Ctx; plan: GuidePlan }) {
  return (
    <View style={{ marginBottom: 10 }}>
      <Kicker c={c}>At a glance</Kicker>
      <Text style={{ fontFamily: c.f.serif, fontSize: c.t.size * 2.6, color: c.t.ink, marginTop: 6, marginBottom: 16 }}>The shape of the trip</Text>
      {plan.days.map((d) => (
        <View key={d.number} wrap={false} style={{ flexDirection: "row", paddingVertical: 9, borderTopWidth: 0.6, borderTopColor: c.t.rule }}>
          <Text style={{ fontFamily: c.f.serif, fontSize: c.t.size * 2.4, color: c.t.accent, width: 44, lineHeight: 1 }}>{String(d.number).padStart(2, "0")}</Text>
          <View style={{ flex: 1 }}>
            <Kicker c={c} color={c.t.faint}>{d.label}</Kicker>
            <Text style={{ fontFamily: c.f.serif, fontSize: c.t.size * 1.55, color: c.t.ink, marginTop: 2 }}>{c.s(d.title)}</Text>
            {highlights(d) && <Text style={{ fontFamily: c.f.sans, fontSize: c.t.size * 0.9, color: c.t.muted, marginTop: 3, lineHeight: 1.4 }}>{c.s(highlights(d))}</Text>}
          </View>
        </View>
      ))}
    </View>
  );
}

function Masthead({ c, plan }: { c: Ctx; plan: GuidePlan }) {
  return (
    <View style={{ marginBottom: 18, paddingBottom: 14, borderBottomWidth: 1.4, borderBottomColor: c.t.accent }}>
      <Kicker c={c}>Atlas · Travel guide</Kicker>
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 6 }}>
        <Text style={{ fontFamily: c.f.serif, fontSize: 34, color: c.t.ink, lineHeight: 1, flex: 1 }}>{c.s(plan.destination)}</Text>
        <Text style={{ fontFamily: c.f.mono, fontSize: 7.2, color: c.t.muted, letterSpacing: 1.1, marginLeft: 12 }}>{c.s(plan.subtitle.toUpperCase())}</Text>
      </View>
      <Text style={{ fontFamily: c.f.sans, fontSize: c.t.size, color: c.t.muted, marginTop: 8 }}>{c.s(routeLine(plan.days))}</Text>
      {plan.hotels.length > 0 && (
        <Text style={{ fontFamily: c.f.sans, fontSize: c.t.size * 0.92, color: c.t.faint, marginTop: 3 }}>{c.s(`Stay: ${plan.hotels.slice(0, 3).join(" · ")}`)}</Text>
      )}
    </View>
  );
}

function SectionTitle({ c, children }: { c: Ctx; children: string }) {
  return (
    <View minPresenceAhead={60} style={{ flexDirection: "row", alignItems: "center", marginTop: c.t.size * 1.6, marginBottom: c.t.size * 0.7 }}>
      <Text style={{ fontFamily: c.f.serif, fontSize: c.t.size * 1.55, color: c.t.ink }}>{c.s(children)}</Text>
      <View style={{ flex: 1, height: 0.6, backgroundColor: c.t.rule, marginLeft: 10 }} />
    </View>
  );
}

function Timeline({ c, day }: { c: Ctx; day: GuideDay }) {
  return (
    <View>
      {day.schedule.map((s, i) => (
        <View key={i} wrap={false} style={{ flexDirection: "row" }}>
          <Text style={{ fontFamily: c.f.mono, fontSize: c.t.size * 0.82, color: c.t.accent, width: 46, paddingTop: 1.5 }}>{c.s(s.time)}</Text>
          <View style={{ width: 14, alignItems: "center" }}>
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: i === 0 ? c.t.accent : c.t.paper, borderWidth: 1, borderColor: c.t.accent, marginTop: 4 }} />
            {i < day.schedule.length - 1 && <View style={{ width: 0.9, flexGrow: 1, backgroundColor: c.t.accent, opacity: 0.35, marginTop: 1.5 }} />}
          </View>
          <View style={{ flex: 1, paddingLeft: 6, paddingBottom: c.t.size * 0.75 }}>
            <Text style={{ fontFamily: c.f.sans, fontSize: c.t.size, color: c.t.ink, lineHeight: 1.4 }}>{c.s(s.activity)}</Text>
            {s.note && <Text style={{ fontFamily: c.f.sans, fontSize: c.t.size * 0.86, color: c.t.muted, marginTop: 1.5, lineHeight: 1.4 }}>{c.s(s.note)}</Text>}
          </View>
        </View>
      ))}
    </View>
  );
}

function ScheduleTable({ c, day }: { c: Ctx; day: GuideDay }) {
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: c.t.ink }}>
      {day.schedule.map((s, i) => (
        <View key={i} wrap={false} style={{ flexDirection: "row", paddingVertical: 5, borderBottomWidth: 0.5, borderBottomColor: c.t.rule }}>
          <Text style={{ fontFamily: c.f.mono, fontSize: c.t.size * 0.84, color: c.t.accent, width: 54 }}>{c.s(s.time)}</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: c.f.sans, fontSize: c.t.size, color: c.t.ink, lineHeight: 1.38 }}>{c.s(s.activity)}</Text>
            {s.note && <Text style={{ fontFamily: c.f.sans, fontSize: c.t.size * 0.86, color: c.t.muted, marginTop: 1, lineHeight: 1.38 }}>{c.s(s.note)}</Text>}
          </View>
        </View>
      ))}
    </View>
  );
}

function Grid({ children }: { children: ReactNode[] }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 }}>{children}</View>;
}

function Card({ c, children }: { c: Ctx; children: ReactNode }) {
  const classic = c.t.schedule === "table";
  return (
    <View wrap={false} style={{ width: "50%", padding: 4 }}>
      <View
        style={{
          flexGrow: 1, padding: c.t.size, backgroundColor: c.t.card, borderRadius: classic ? 0 : 8,
          borderWidth: 0.6, borderColor: c.t.rule, borderTopWidth: classic ? 1.6 : 0.6, borderTopColor: classic ? c.t.accent : c.t.rule,
        }}
      >
        {children}
      </View>
    </View>
  );
}

function Day({ c, day, plan, first }: { c: Ctx; day: GuideDay; plan: GuidePlan; first: boolean }) {
  const { t, f, s } = c;
  return (
    <View break={t.dayBreak && !first} style={{ marginTop: t.dayBreak || first ? 0 : 26 }}>
      <View minPresenceAhead={140} wrap={false} style={{ flexDirection: "row", alignItems: "flex-start", marginBottom: t.size * 0.9 }}>
        <Text style={{ fontFamily: f.serif, fontSize: t.size * (t.dayBreak ? 6 : 4), color: t.accent, lineHeight: 0.9, marginRight: 14 }}>
          {String(day.number).padStart(2, "0")}
        </Text>
        <View style={{ flex: 1, paddingTop: 4 }}>
          <Kicker c={c} color={t.muted}>{day.label}</Kicker>
          <Text style={{ fontFamily: f.serif, fontSize: t.size * (t.dayBreak ? 2.7 : 2.1), color: t.ink, marginTop: 3, lineHeight: 1.08 }}>{s(day.title)}</Text>
        </View>
      </View>
      {day.intro && (
        <Text style={{ fontFamily: f.serif, fontStyle: f.builtin ? "normal" : "italic", fontSize: t.size * 1.25, color: t.muted, lineHeight: 1.4, marginBottom: t.size }}>
          {s(day.intro)}
        </Text>
      )}
      <SectionTitle c={c}>The day</SectionTitle>
      {t.schedule === "timeline" ? <Timeline c={c} day={day} /> : <ScheduleTable c={c} day={day} />}

      {plan.sections.food && day.food.length > 0 && (
        <>
          <SectionTitle c={c}>Where to eat</SectionTitle>
          <Grid>
            {day.food.map((fd, i) => (
              <Card key={i} c={c}>
                {fd.meal && <Kicker c={c}>{fd.meal}</Kicker>}
                <Text style={{ fontFamily: f.sans, fontWeight: 700, fontSize: t.size * 1.05, color: t.ink, marginTop: 3 }}>{s(fd.name)}</Text>
                {fd.area && <Text style={{ fontFamily: f.sans, fontSize: t.size * 0.84, color: t.faint, marginTop: 1 }}>{s(fd.area)}</Text>}
                {fd.note && <Text style={{ fontFamily: f.sans, fontSize: t.size * 0.9, color: t.muted, marginTop: 4, lineHeight: 1.4 }}>{s(fd.note)}</Text>}
              </Card>
            ))}
          </Grid>
        </>
      )}

      {plan.sections.photos && day.photos.length > 0 && (
        <>
          <SectionTitle c={c}>Photo spots</SectionTitle>
          {day.photos.map((p, i) => (
            <View key={i} wrap={false} style={{ flexDirection: "row", marginBottom: t.size * 0.6 }}>
              <View style={{ width: 3, backgroundColor: t.accentSoft, marginRight: 9, borderRadius: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: f.sans, fontSize: t.size, color: t.ink }}>
                  <Text style={{ fontWeight: 700 }}>{s(p.location)}</Text>
                  {p.when ? <Text style={{ color: t.accent }}>{s(`  ·  ${p.when}`)}</Text> : null}
                </Text>
                {p.what && <Text style={{ fontFamily: f.sans, fontSize: t.size * 0.9, color: t.muted, marginTop: 1.5, lineHeight: 1.4 }}>{s(p.what)}</Text>}
              </View>
            </View>
          ))}
        </>
      )}

      {plan.sections.tips && day.tips.length > 0 && (
        <View wrap={false} style={{ marginTop: t.size * 1.4, padding: t.size, backgroundColor: t.accentSoft, borderLeftWidth: 2.5, borderLeftColor: t.accent, borderRadius: t.schedule === "table" ? 0 : 6 }}>
          <Kicker c={c}>Before you go</Kicker>
          {day.tips.map((tip, i) => (
            <Text key={i} style={{ fontFamily: f.sans, fontSize: t.size * 0.94, color: t.ink, marginTop: 4, lineHeight: 1.4 }}>{s(`•  ${tip}`)}</Text>
          ))}
        </View>
      )}
    </View>
  );
}

function Costs({ c, plan }: { c: Ctx; plan: GuidePlan }) {
  const costs = plan.costs!;
  const { t, f, s } = c;
  const max = Math.max(...costs.lines.map((l) => l.amount), 1);
  return (
    <View break={t.dayBreak} wrap={false} style={{ marginTop: t.dayBreak ? 0 : 28 }}>
      <Kicker c={c}>Estimated costs</Kicker>
      <Text style={{ fontFamily: f.serif, fontSize: t.size * 2.6, color: t.ink, marginTop: 6 }}>What it might cost</Text>
      <Text style={{ fontFamily: f.sans, fontSize: t.size * 0.9, color: t.muted, marginTop: 4, marginBottom: 16 }}>
        {s(`Per traveller, in ${costs.currency}. A rough guide, not a quote.`)}
      </Text>
      {costs.lines.map((l) => (
        <View key={l.name} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 7, borderTopWidth: 0.6, borderTopColor: t.rule }}>
          <Text style={{ fontFamily: f.sans, fontSize: t.size, color: t.ink, width: 90 }}>{l.name}</Text>
          <View style={{ flex: 1, height: 7, backgroundColor: t.card, borderRadius: 4, marginRight: 12, borderWidth: 0.5, borderColor: t.rule }}>
            <View style={{ width: `${Math.max(2, (l.amount / max) * 100)}%`, height: "100%", backgroundColor: t.accent, borderRadius: 4 }} />
          </View>
          <Text style={{ fontFamily: f.mono, fontSize: t.size * 0.95, color: t.ink, width: 80, textAlign: "right" }}>{s(formatMoney(l.amount, costs.currency))}</Text>
        </View>
      ))}
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingTop: 9, borderTopWidth: 1.2, borderTopColor: t.ink }}>
        <Text style={{ fontFamily: f.serif, fontSize: t.size * 1.6, color: t.ink }}>Total</Text>
        <Text style={{ fontFamily: f.serif, fontSize: t.size * 1.6, color: t.accent }}>{s(formatMoney(costs.total, costs.currency))}</Text>
      </View>
      {costs.note && <Text style={{ fontFamily: f.sans, fontSize: t.size * 0.86, color: t.faint, marginTop: 10, lineHeight: 1.4 }}>{s(costs.note)}</Text>}
    </View>
  );
}

export function GuideDocument({ plan, style, fonts }: { plan: GuidePlan; style: GuideStyle; fonts: GuideFonts }) {
  const t = THEMES[style];
  const c: Ctx = { t, f: fonts, s: (x) => pdfSafe(x, fonts) };
  const page = { backgroundColor: t.paper, paddingHorizontal: t.margin, paddingTop: t.margin, paddingBottom: t.margin + 18, fontFamily: fonts.sans, color: t.ink };
  return (
    <Document title={`${plan.destination} — Atlas travel guide`} author="Atlas" creator="Atlas" producer="Atlas">
      {t.cover === "full" && <FullCover c={c} plan={plan} />}
      {t.cover === "full" && plan.days.length > 1 && (
        <Page size="A4" style={page}>
          <Glance c={c} plan={plan} />
          <Footer c={c} destination={plan.destination} />
        </Page>
      )}
      <Page size="A4" style={page}>
        {t.cover === "masthead" && <Masthead c={c} plan={plan} />}
        {plan.days.map((d, i) => (
          <Day key={d.number} c={c} day={d} plan={plan} first={i === 0} />
        ))}
        {plan.sections.costs && plan.costs && <Costs c={c} plan={plan} />}
        <Footer c={c} destination={plan.destination} />
      </Page>
    </Document>
  );
}
