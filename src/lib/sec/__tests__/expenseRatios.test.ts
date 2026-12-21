import { describe, expect, it } from "vitest";
import { classIdsInHeader, parseExpenseRatios } from "../expenseRatios";

// Trimmed from a real Vanguard N-CSRS instance (tm2620528d8_ncsrs_htm.xml).
const xml = `
<xbrli:xbrl>
  <xbrli:context id="From2026-01-01to2026-06-30_C000007773Member">
    <xbrli:entity>
      <xbrli:identifier scheme="http://www.sec.gov/CIK">0000036405</xbrli:identifier>
      <xbrli:segment>
        <xbrldi:explicitMember dimension="oef:ClassAxis">nacc2:C000007773Member</xbrldi:explicitMember>
      </xbrli:segment>
    </xbrli:entity>
    <xbrli:period><xbrli:startDate>2026-01-01</xbrli:startDate><xbrli:endDate>2026-06-30</xbrli:endDate></xbrli:period>
  </xbrli:context>
  <xbrli:context id="From2026-01-01to2026-06-30_C000092055Member">
    <xbrli:entity>
      <xbrli:segment><xbrldi:explicitMember dimension="oef:ClassAxis">nacc2:C000092055Member</xbrldi:explicitMember></xbrli:segment>
    </xbrli:entity>
    <xbrli:period><xbrli:startDate>2026-01-01</xbrli:startDate><xbrli:endDate>2026-06-30</xbrli:endDate></xbrli:period>
  </xbrli:context>
  <xbrli:context id="From2026-01-01to2026-06-30">
    <xbrli:entity><xbrli:identifier scheme="http://www.sec.gov/CIK">0000036405</xbrli:identifier></xbrli:entity>
    <xbrli:period><xbrli:startDate>2026-01-01</xbrli:startDate><xbrli:endDate>2026-06-30</xbrli:endDate></xbrli:period>
  </xbrli:context>
  <oef:ExpenseRatioPct contextRef="From2026-01-01to2026-06-30_C000007773Member" decimals="4" id="f-1" unitRef="Unit_pure">0.0014</oef:ExpenseRatioPct>
  <oef:ExpenseRatioPct decimals="4" id="f-2" unitRef="Unit_pure" contextRef="From2026-01-01to2026-06-30_C000092055Member">0.0003</oef:ExpenseRatioPct>
  <oef:ExpenseRatioPct contextRef="From2026-01-01to2026-06-30" decimals="4" unitRef="Unit_pure">0.0099</oef:ExpenseRatioPct>
</xbrli:xbrl>`;

describe("parseExpenseRatios", () => {
  it("reads each share class's ratio, whatever the attribute order", () => {
    const r = parseExpenseRatios(xml);
    expect(r.get("C000007773")).toEqual({ ratio: 0.0014, periodEnd: "2026-06-30" });
    expect(r.get("C000092055")?.ratio).toBe(0.0003);
  });

  it("ignores facts that aren't tied to a share class", () => {
    expect([...parseExpenseRatios(xml).keys()].sort()).toEqual(["C000007773", "C000092055"]);
  });

  it("keeps the latest period when a report has two", () => {
    const older = xml
      .replace(/From2026-01-01to2026-06-30_C000092055Member/g, "Older_C000092055Member")
      .replace("<xbrli:endDate>2026-06-30</xbrli:endDate></xbrli:period>\n  </xbrli:context>\n  <xbrli:context id=\"From2026-01-01to2026-06-30\">", "<xbrli:endDate>2025-12-31</xbrli:endDate></xbrli:period>\n  </xbrli:context>\n  <xbrli:context id=\"From2026-01-01to2026-06-30\">")
      .replace("0.0003", "0.0005");
    const both = older + xml;
    expect(parseExpenseRatios(both).get("C000092055")).toEqual({ ratio: 0.0003, periodEnd: "2026-06-30" });
  });

  it("rejects implausible values", () => {
    expect(parseExpenseRatios(xml.replace(">0.0014<", ">14<")).has("C000007773")).toBe(false);
  });
});

describe("classIdsInHeader", () => {
  it("lists the share classes a filing covers", () => {
    const header = "<SERIES-ID>S000002839\n<CLASS-CONTRACT-ID>C000007773\n<CLASS-CONTRACT-NAME>Investor\n<CLASS-CONTRACT-ID>C000092055\n";
    expect([...classIdsInHeader(header)]).toEqual(["C000007773", "C000092055"]);
  });
});
