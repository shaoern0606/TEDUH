// Agent tool definitions and executors. Code owns every number returned to the agent.
import { LEVEL_LABEL } from "@/lib/risk";
import { findNearbyOsmSpots } from "@/lib/osm";
import { loadSpots, nearestSpot, type SpotType } from "@/lib/spots";
import type { TodayPayload } from "@/lib/today";

export type ToolTraceItem = { tool: string; args?: Record<string, unknown>; ms: number };

export const TOOLS = [
  {
    type: "function",
    function: {
      name: "get_risk",
      description: "Current heat level, heat index, temperature, humidity and data age for the rider's location",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_rehat_plan",
      description: "Today's Rehat Murah rest slot, expected RM loss and minutes until rest",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "find_spot",
      description: "Nearest verified shade spot",
      parameters: {
        type: "object",
        properties: { type: { type: "string", enum: ["any", "petrol", "convenience", "surau"] } },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "log_event",
      description: "Log that the rider rested or drank water",
      parameters: {
        type: "object",
        properties: { type: { type: "string", enum: ["rest", "water"] } },
        required: ["type"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "open_unwell",
      description: "Open the emergency 999 overlay. MUST be called if the rider mentions any symptom (dizzy, pening, nak pitam, faint, vomit, muntah, headache, confused).",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
] as const;

export type ToolContext = {
  today: TodayPayload;
  lang: "ms" | "en" | "zh" | "ta";
  onLogEvent?: (type: "rest" | "water") => Promise<void>;
};

export async function runAgentTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext,
): Promise<{ out: unknown; openUnwell?: boolean; logged?: "rest" | "water" }> {
  switch (name) {
    case "get_risk": {
      const r = ctx.today.risk;
      return {
        out: {
          location: ctx.today.location.label ?? null,
          level: r.level,
          label: r.level ? LEVEL_LABEL[r.level][ctx.lang === "en" ? "en" : "ms"] : null,
          hiC: r.hiC,
          tempC: r.tempC,
          rhPct: r.rhPct,
          cannotConfirm: r.cannotConfirm,
          dataAgeMin: r.dataAgeMin,
        },
      };
    }
    case "get_rehat_plan": {
      const p = ctx.today.plan;
      return {
        out: p
          ? { restStart: p.restStart, restEnd: p.restEnd, minutesUntil: p.minutesUntil, expectedLossRM: p.expectedLossRM }
          : { plan: null },
      };
    }
    case "find_spot": {
      const want = typeof args.type === "string" && args.type !== "any" ? (args.type as SpotType) : null;
      const loc = ctx.today.location;
      let spot = ctx.today.spot;
      if (loc) {
        // Always look fresh: the payload's spot may be null because its OSM query raced/failed
        // during /api/today, and "no spot found" is only true after checking here too.
        const extra = await findNearbyOsmSpots(loc.lat, loc.lon);
        const all = want ? [...loadSpots(), ...extra].filter((s) => s.type === want) : [...loadSpots(), ...extra];
        spot = nearestSpot(loc.lat, loc.lon, all) ?? ctx.today.spot;
      }
      return {
        out: spot
          ? { name: spot.name, distanceM: spot.distanceM, tier: spot.tier }
          : { spot: null, hint: "no spots in seed or OSM within 5 km — tell the rider to look for a petrol station or covered shop, and say this is a map-based suggestion, not a verified shade place" },
      };
    }
    case "log_event": {
      const type = args.type === "rest" ? "rest" : "water";
      await ctx.onLogEvent?.(type);
      return { out: { logged: type, ok: true }, logged: type };
    }
    case "open_unwell": {
      return { out: { opened: true, emergencyNumber: 999 }, openUnwell: true };
    }
    default:
      return { out: { error: "unknown_tool" } };
  }
}
