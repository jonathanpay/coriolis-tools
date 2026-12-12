/* ctth-nav.js — the strip along the top of every Third Horizon tool.
 *
 * It names the campaign the page is working in, lets you switch, add, rename or delete
 * campaigns, and links the tools together: Campaign (the sheets), Missions, Charts
 * (System and Atlas), Readings, and the Records desk.
 *
 * Load as a plain script after /tools/ctth-campaign.js:
 *     <script src="/tools/ctth-nav.js"></script>
 * The strip lives in a shadow root, so it takes nothing from the page's styles and
 * gives nothing back. Without the campaign script it still draws the links.
 * Nothing leaves the browser.
 */
(function () {
  "use strict";
  if (window.__ctthNav) return;
  window.__ctthNav = true;

  const LINKS = [
    { href: "/tools/ctth-sheets/", label: "Campaign", note: "Sheets and the linked web" },
    { href: "/tools/ctth-mission/", label: "Missions", note: "The Mission Board" },
    { group: "Charts", items: [
      { href: "/tools/ctth-system/", label: "System" },
      { href: "/tools/ctth-atlas/", label: "Atlas" }
    ] },
    { href: "/tools/ctth-readings/", label: "Readings", note: "The Icon deck" },
    { href: "/tools/ctth-data/", label: "Table data", note: "The Records desk", quiet: true }
  ];

  const CSS = `
    :host { all: initial; display: block; position: sticky; top: 0; z-index: 2147483000; }
    * { box-sizing: border-box; }
    .bar { font: 13px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; background: #151a24; color: #d9dde6;
      border-bottom: 1px solid #2c3446; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; padding: 6px 12px; }
    a { color: inherit; text-decoration: none; padding: 3px 7px; border-radius: 5px; }
    a:hover, a:focus-visible { background: #263044; color: #fff; outline: none; }
    a[aria-current="page"] { background: #2f3b55; color: #fff; }
    a.quiet { opacity: .7; }
    .grp { display: inline-flex; align-items: center; gap: 2px; }
    .grp > span { opacity: .6; padding-left: 4px; margin-right: 2px; }
    nav { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 6px; }
    .camp { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; }
    .camp label { opacity: .6; }
    select, button, input { font: inherit; color: inherit; background: #1d2433; border: 1px solid #36405a; border-radius: 5px; padding: 3px 7px; }
    select { max-width: 16em; }
    button { cursor: pointer; }
    button:hover, button:focus-visible { background: #2a3550; outline: none; }
    .panel { flex-basis: 100%; display: grid; gap: 8px; padding: 8px 2px 4px; border-top: 1px solid #2c3446; }
    .panel[hidden] { display: none; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .row > span { min-width: 7em; opacity: .7; }
    .msg { opacity: .85; }
    .warn { background: #3a2a14; border: 1px solid #6b4a1c; border-radius: 5px; padding: 4px 8px; }
    @media (prefers-color-scheme: light) {
      .bar { background: #eef0f4; color: #1d2433; border-bottom-color: #c9cfdb; }
      a:hover, a:focus-visible { background: #dde2ec; color: #000; }
      a[aria-current="page"] { background: #cfd7e8; color: #000; }
      select, button, input { background: #fff; border-color: #b8c0d0; }
      button:hover, button:focus-visible { background: #e4e8f1; }
      .panel { border-top-color: #c9cfdb; }
      .warn { background: #fff3dc; border-color: #e0b668; }
    }
    @media print { :host { display: none; } }
  `;

  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "text") n.textContent = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    n.append(...kids.flat().filter(x => x != null));
    return n;
  }

  function link(item, here) {
    const a = el("a", { href: item.href, text: item.label, title: item.note || null, class: item.quiet ? "quiet" : null });
    if (here.startsWith(item.href)) a.setAttribute("aria-current", "page");
    return a;
  }

  function build() {
    const C = window.CtthCampaign && typeof window.CtthCampaign.campaigns === "function" ? window.CtthCampaign : null;
    const here = location.pathname;
    const host = el("div", { id: "ctth-nav" });
    const root = host.attachShadow({ mode: "open" });
    root.append(el("style", { text: CSS }));

    const bar = el("div", { class: "bar", role: "navigation", "aria-label": "Third Horizon tools" });
    const nav = el("nav", {});
    LINKS.forEach(item => {
      if (item.group) nav.append(el("span", { class: "grp" }, el("span", { text: item.group }), item.items.map(i => link(i, here))));
      else nav.append(link(item, here));
    });
    bar.append(nav);

    if (C) {
      const panel = el("div", { class: "panel", hidden: true });
      const msg = el("div", { class: "msg", role: "status" });
      const pick = el("select", { id: "camp", "aria-label": "Active campaign" });
      const manage = el("button", { type: "button", text: "Manage", "aria-expanded": "false" });

      const fill = () => {
        pick.replaceChildren(...C.campaigns().map(c => el("option", { value: c.id, text: c.name, selected: c.active })));
      };
      const say = t => { msg.textContent = t; };
      const switchTo = id => { if (C.setActive(id)) location.reload(); else say("This browser would not switch campaign (storage is full or off)."); };

      pick.addEventListener("change", () => switchTo(pick.value));
      manage.addEventListener("click", () => {
        const open = panel.hidden;
        panel.hidden = !open;
        manage.setAttribute("aria-expanded", String(open));
        if (open) renderPanel();
      });

      const renderPanel = () => {
        const cur = C.activeCampaign();
        const rename = el("input", { type: "text", value: cur.name, maxlength: "80", "aria-label": "Campaign name" });
        const fresh = el("input", { type: "text", placeholder: "Name the new campaign", maxlength: "80", "aria-label": "New campaign name" });
        const others = C.campaigns().filter(c => !c.active && c.id !== "main");
        const del = el("select", { "aria-label": "Campaign to delete" }, others.map(c => el("option", { value: c.id, text: c.name })));
        const confirmRow = el("div", { class: "row" });

        panel.replaceChildren(
          el("div", { class: "row" }, el("span", { text: "This campaign" }), rename,
            el("button", { type: "button", text: "Rename", onclick: () => { if (C.renameCampaign(cur.id, rename.value)) { fill(); say("Renamed."); } else say("Could not rename it."); } })),
          el("div", { class: "row" }, el("span", { text: "Start another" }), fresh,
            el("button", { type: "button", text: "Create and switch", onclick: () => { const c = C.createCampaign(fresh.value); if (!c) { say("Could not add a campaign (the limit is 24, or storage is full)."); return; } switchTo(c.id); } })),
          el("div", { class: "row" }, el("span", { text: "Delete one" }),
            others.length ? [del, el("button", { type: "button", text: "Delete…", onclick: () => {
              const id = del.value, name = del.options[del.selectedIndex].text;
              confirmRow.replaceChildren(el("span", { class: "warn", text: `Delete “${name}” and everything in it? This cannot be undone.` }),
                el("button", { type: "button", text: "Delete it", onclick: () => { if (C.deleteCampaign(id)) { fill(); renderPanel(); say(`Deleted ${name}.`); } else say("Could not delete it."); } }),
                el("button", { type: "button", text: "Keep", onclick: () => confirmRow.replaceChildren() }));
            } })] : el("span", { class: "msg", text: "No other campaign to delete. The first campaign and the one open now stay." })),
          confirmRow,
          el("div", { class: "msg", text: "Each campaign keeps its own sheets, missions, worlds, maps and saved readings. Your imported table data is shared by all of them." }),
          msg);
      };

      fill();
      bar.append(el("span", { class: "camp" }, el("label", { for: "camp", text: "Campaign" }), pick, manage), panel);

      // Another tab changed which campaign is active: this page is now working in the wrong one.
      window.addEventListener("storage", e => {
        if (e.key !== C.INDEX_KEY) return;
        const now = C.campaigns();
        const stillThere = now.some(c => c.id === C.ACTIVE);
        let active = C.ACTIVE;
        try { active = JSON.parse(e.newValue || "{}").active || "main"; } catch { /* keep */ }
        if (active !== C.ACTIVE || !stillThere) {
          bar.append(el("div", { class: "panel" }, el("div", { class: "row" },
            el("span", { class: "warn", text: "The campaign was changed in another tab. This page is still on the old one." }),
            el("button", { type: "button", text: "Reload", onclick: () => location.reload() }))));
        } else fill();
      });
    }

    root.append(bar);
    return host;
  }

  function mount() {
    if (document.getElementById("ctth-nav")) return;
    document.body.insertBefore(build(), document.body.firstChild);
  }
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount);
})();
