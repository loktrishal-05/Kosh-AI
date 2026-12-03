import test from "node:test";
import assert from "node:assert/strict";
import { NAV_GROUPS, groupOf, initials, isNavActive, readClosedGroups, readCollapsed, writeClosedGroups, writeCollapsed } from "./sidebar.ts";

test("clients stays active on a client record and nothing else claims the home route", () => {
  assert.equal(isNavActive("/", "/"), true);
  assert.equal(isNavActive("/clients/ca-001", "/"), true);
  assert.equal(isNavActive("/books", "/"), false);
  assert.equal(isNavActive("/owner", "/impact"), false);
});

test("exactly one destination is current on every route, including trailing slashes and sub-pages", () => {
  const hrefs = NAV_GROUPS.flatMap(group => group.items.map(item => item.href));
  for (const path of [...hrefs, "/clients/ca-009", "/owner/approve", "/books/", "/tally/bank/"]) {
    const hits = hrefs.filter(href => isNavActive(path, href));
    assert.equal(hits.length, 1, `${path} -> ${hits.join(",")}`);
  }
  assert.equal(isNavActive("/owner/approve", "/owner"), true);
  assert.equal(isNavActive("/books/ledgers", "/books"), false);
  assert.equal(isNavActive("/tally/approvals", "/tally"), false);
});

test("every destination appears once and groups are found from the path", () => {
  const hrefs = NAV_GROUPS.flatMap(group => group.items.map(item => item.href));
  assert.equal(new Set(hrefs).size, hrefs.length);
  assert.equal(hrefs.length, 24);
  assert.equal(groupOf("/books/journal"), "groupAccounting");
  assert.equal(groupOf("/tally/connection"), "groupTally");
  assert.equal(groupOf("/clients/ca-002"), "groupOverview");
  assert.equal(groupOf("/cash/discounting"), "groupCash");
  assert.equal(groupOf("/import"), "groupOverview");
  assert.equal(groupOf("/reconcile"), "groupOverview");
  assert.equal(groupOf("/compliance/notices"), "groupCompliance");
  assert.equal(groupOf("/nowhere"), undefined);
});

test("initials handle one name, two names, extra spaces, scripts and empty", () => {
  assert.equal(initials("Demo Admin"), "DA");
  assert.equal(initials("  priya  "), "P");
  assert.equal(initials("Anil Kumar Rao"), "AK");
  assert.equal(initials("ಲೋಹಿತ್ ಕೆ"), "ಲಕ");
  assert.equal(initials(""), "?");
});

test("collapsed and folded-group preferences round-trip and survive broken storage", () => {
  const data = new Map<string, string>();
  const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  assert.equal(readCollapsed(store), false);
  writeCollapsed(store, true);
  assert.equal(readCollapsed(store), true);
  assert.deepEqual(readClosedGroups(store), []);
  writeClosedGroups(store, ["groupTally", "groupInsights"]);
  assert.deepEqual(readClosedGroups(store), ["groupTally", "groupInsights"]);
  data.set("kosh-nav-groups", '["groupTally","bogus",5]');
  assert.deepEqual(readClosedGroups(store), ["groupTally"]);
  data.set("kosh-nav-groups", "not json");
  assert.deepEqual(readClosedGroups(store), []);
  const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
  assert.equal(readCollapsed(broken), false);
  assert.deepEqual(readClosedGroups(broken), []);
  assert.doesNotThrow(() => { writeCollapsed(broken, true); writeClosedGroups(broken, ["groupTally"]); });
  assert.equal(readCollapsed(undefined), false);
});
