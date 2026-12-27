import * as F from "./vendor.js";
const firebase = F.initializeApp({
  apiKey: "AIzaSyBWV-9u2fusZDUVD4N8vjGL0Z5BHA8Pkzg",
  authDomain: "aaroh-e08dc.firebaseapp.com",
  projectId: "aaroh-e08dc",
  appId: "1:252946703996:web:38a171e483385a5e1d0bf9",
});
const auth = F.getAuth(firebase),
  db = F.initializeFirestore(firebase, {
    localCache: F.persistentLocalCache({
      tabManager: F.persistentMultipleTabManager(),
    }),
  });
const $ = (s) => document.querySelector(s),
  main = $("main"),
  nav = $("nav"),
  modal = $("dialog"),
  account = $("#account"),
  status = $("#status");
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icon = (name, cls = "") =>
  F.createElement(F[name], { class: cls, "aria-hidden": "true" }).outerHTML;
const btn = (action, label, cls = "") =>
  `<button type="button" class="${cls}" data-do="${action}">${label}</button>`;
const line = (a, b) => `<div class="line"><span>${a}</span><b>${b}</b></div>`;
const amount = (n) => Number(n.toFixed(2)).toLocaleString("en-IN"),
  rs = (n) => "₹" + amount(n);
const day = 86400000,
  local = (t) => {
    let d = new Date(t);
    return new Date(+d - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  };
const date = (t) => local(t).slice(0, 10),
  nice = (d) =>
    new Date(d + "T12:00").toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
let store = {},
  ref,
  stop,
  tab = "home",
  ready = false,
  online = false,
  pending = false,
  timer,
  toastTimer;
function notify(text) {
  $("output").textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("output").textContent = ""), 5000);
}
function login(message = "") {
  ready = false;
  nav.hidden = true;
  account.hidden = true;
  status.innerHTML = "";
  main.innerHTML = `<div class="login"><img src="lotus.webp" alt=""><h1>One day at a time.</h1><p class="sub">Your rides, your progress, your reasons.</p><p class="error">${esc(message)}</p>${btn(auth.currentUser ? "logout" : "login", auth.currentUser ? "Sign out" : "Continue with Google", "primary")}<p class="sub">Use a personal device. This app keeps an offline copy in your browser.</p></div>`;
}
function connect(user) {
  stop?.();
  modal.close();
  store = {};
  tab = "home";
  ready = false;
  online = false;
  pending = false;
  nav.hidden = account.hidden = true;
  if (!user) return login();
  main.textContent = "Opening your journal…";
  ref = F.collection(db, "users", user.uid, "journal");
  stop = F.onSnapshot(
    ref,
    { includeMetadataChanges: true },
    (snap) => {
      online = !snap.metadata.fromCache;
      pending = snap.metadata.hasPendingWrites;
      if (!online && !ready && snap.empty) {
        main.innerHTML =
          "Waiting for your first sync. Check your connection." +
          btn("logout", "Sign out", "wide");
        return;
      }
      store = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
      ready = true;
      render();
    },
    (e) => {
      store = {};
      login(
        "Cannot open your journal. Check the Google account allowed in Firestore. " +
          e.code,
      );
    },
  );
}
F.onAuthStateChanged(auth, connect);
function sync() {
  if (!ready) return;
  const ok = navigator.onLine && online && !pending;
  status.innerHTML =
    icon(ok ? "CloudCheck" : "CloudOff") +
    (ok ? "Synced" : pending ? "Pending" : "Offline");
}
window.onoffline = window.ononline = sync;
function write(id, data) {
  pending = true;
  sync();
  const target = F.doc(ref, id);
  const task = data ? F.setDoc(target, data) : F.deleteDoc(target);
  modal.close();
  task.catch((e) => {
    pending = false;
    online = false;
    sync();
    notify("Save failed. " + e.code);
  });
}
function sheet(title, html, save) {
  modal.innerHTML = `<div class="row"><h2>${title}</h2>${btn("close", icon("X"), "link")}</div><form>${html}<p class="error"></p>${save ? '<button class="primary">Save</button>' : ""}</form>`;
  modal.querySelector("button").ariaLabel = "Close";
  modal.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    try {
      save?.(Object.fromEntries(new FormData(e.target)));
    } catch (err) {
      modal.querySelector(".error").textContent = err.message;
    }
  };
  if (!modal.open) modal.showModal();
}
modal.onclose = () => {
  clearInterval(timer);
  modal.innerHTML = "";
};
const input = (label, key, value, type = "number", attrs = "required") =>
  `<label>${label}<input name="${key}" type="${type}" value="${esc(value)}" ${type === "number" ? 'min="0" step="0.01" inputmode="decimal"' : ""} ${attrs}></label>`;
const pair = (a, b) => `<div class="pair">${a}${b}</div>`;
const milestones = [
  [1, "First breath"],
  [3, "Three sunrises"],
  [7, "One week"],
  [14, "Two weeks"],
  [21, "Three weeks"],
  [30, "First month"],
  [50, "Half a century"],
  [100, "Century club"],
  [365, "A year of freedom"],
];
const tips = [
  "Put a glass of water where you used to keep cigarettes.",
  "Give yourself a different break after lunch. Try a short walk.",
  "Tell someone you trust about a moment you got through.",
  "Write down one trigger and what helped you today.",
  "Choose a song for your next smoke-free break.",
  "Take a minute to read your reason again.",
  "Plan a small reward for your next milestone.",
];
function data() {
  const now = Date.now(),
    today = date(now),
    p = store.profile,
    all = Object.entries(store)
      .map(([id, x]) => ({ ...x, id }))
      .sort((a, b) => a.date?.localeCompare(b.date) || 0);
  const rides = all.filter((x) => x.kind === "odo"),
    fuels = all.filter((x) => x.kind === "fuel").sort((a, b) => a.odo - b.odo),
    checks = all.filter((x) => x.kind === "check");
  let last = p?.quit,
    avoided = 0,
    total = 0,
    days = 0,
    best = 0;
  if (p) {
    for (let c of checks.filter((x) => x.count && x.time >= p.quit)) {
      best = Math.max(best, Math.floor((c.time - last) / day));
      last = c.time;
    }
    days = Math.max(0, Math.floor((now - last) / day));
    best = Math.max(best, days);
    total = Math.max(0, Math.floor((now - p.quit) / day));
    avoided = Math.max(
      0,
      total * p.rate -
        checks.filter((c) => c.time >= p.quit).reduce((s, c) => s + c.count, 0),
    );
  }
  let anchor,
    sum = 0,
    km = 0,
    litres = 0;
  for (let f of fuels) {
    if (anchor) sum += f.cost / f.price;
    if (f.full) {
      if (anchor && f.odo > anchor.odo) {
        km += f.odo - anchor.odo;
        litres += sum;
      }
      anchor = f;
      sum = 0;
    }
  }
  const mileage = litres ? km / litres : 0;
  return {
    today,
    p,
    rides,
    fuels,
    checks,
    last,
    days,
    best,
    avoided,
    saved: avoided * (p?.price || 0),
    mileage,
  };
}
function render() {
  if (!ready) return;
  const {
    today,
    p,
    rides,
    fuels,
    checks,
    last,
    days,
    best,
    avoided,
    saved,
    mileage,
  } = data();
  sync();
  account.hidden = nav.hidden = false;
  const name = (p?.name || auth.currentUser?.displayName || "Rider").split(
    " ",
  )[0];
  account.textContent = name[0]?.toUpperCase() || "S";
  nav.innerHTML = [
    ["home", "House", "Home"],
    ["ride", "Bike", "Ride"],
    ["add", "Plus", ""],
    ["breathe", "Flower2", "Breathe"],
    ["insights", "ChartNoAxesColumn", "Insights"],
  ]
    .map(([id, i, l]) =>
      btn(id, icon(i) + l, tab === id ? "mint" : id === "add" ? "add" : ""),
    )
    .join("");
  nav.children[2].ariaLabel = "Add entry";
  const h = new Date().getHours(),
    start = p && Date.now() >= last,
    award = milestones.find(([d]) => d === days);
  const hero = `<section class="hero ${award ? "award" : ""}"><img class="art" src="lotus.webp" alt=""><b class="mint">Smoke-free streak</b><strong>${start ? days + " day" + (days === 1 ? "" : "s") : p ? "Ready" : "Begin"}</strong><p>${!p ? "Choose your quit date." : !start ? "Starts " + nice(date(last)) : days === 7 ? "One week. You did it." : award ? award[1] + " unlocked!" : days ? "Keep going, " + esc(name) + "." : "One hour at a time."}</p>
 <div class="stats"><div><strong>${rs(saved)}</strong><small>Est. saved</small></div><div><strong>${avoided}</strong><small>Cigarettes avoided</small></div></div></section>`;
  const r = rides.at(-1),
    prev = rides.at(-2),
    delta = r?.date === today && prev ? r.odo - prev.odo : null;
  const bike =
    `<section class="bike"><img class="art" src="ride.webp" alt=""><div><strong>${delta !== null ? amount(delta) + " km" : r ? "— km" : "Start"}</strong><small>${r ? "ODO " + amount(r.odo) + " km" : "Log first ODO"}</small></div></section>` +
    (delta !== null && Date.parse(today) - Date.parse(prev.date) > day
      ? `<p class="sub">Total since ${nice(prev.date)}, including missed days.</p>`
      : "") +
    pair(
      btn("odo", icon("Gauge", "blue") + " Log ODO"),
      btn("fuel", icon("Fuel", "gold") + " Add petrol"),
    );
  const reason = btn(
    "reason",
    icon("Heart", "gold") +
      " The Reason<small>" +
      (p?.memory ? nice(p.memory) : "Private") +
      "</small>" +
      icon("ChevronRight"),
    "wide",
  );
  const check = btn(
    "check",
    icon("CalendarCheck", "mint") +
      (store["check-" + today]
        ? "Today’s check-in · " + store["check-" + today].count + " smoked"
        : "Daily check-in"),
    "wide",
  );
  const fuelTotal = fuels
    .filter((f) => f.date.startsWith(today.slice(0, 7)))
    .reduce((s, f) => s + f.cost, 0);
  const fuelInfo =
    line("Petrol this month", rs(fuelTotal)) +
    line(
      "Full-tank mileage",
      mileage ? amount(mileage) + " km/L" : "Need two full tanks",
    );
  if (tab === "home")
    main.innerHTML = `<h1>Good ${h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"}, ${esc(name)}</h1><time>${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</time>${hero}${p ? "" : btn("profile", "Set up my journey", "primary")}<div class="row"><h2>Today’s ride</h2>${btn("ride", "History " + icon("ChevronRight"), "link")}</div>${bike}${reason}${check}`;
  if (tab === "ride")
    main.innerHTML =
      `<h1>Ride</h1><p class="sub">Distance since your previous reading</p>${bike}${btn("rest", "No ride today", "wide")}<section>${fuelInfo}</section><h2>History</h2><small>Tap an entry to correct it.</small>` +
      [...rides, ...fuels]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((x) =>
          btn(
            "edit:" + x.id,
            icon(
              x.kind === "odo" ? "Gauge" : "Fuel",
              x.kind === "odo" ? "blue" : "gold",
            ) +
              `<span>${amount(x.odo)} km${x.kind === "fuel" ? "<br>" + rs(x.cost) + " · " + amount(x.cost / x.price) + " L" + (x.full ? " • Full" : "") : ""}</span><small>${nice(x.date)}</small>`,
            "wide",
          ),
        )
        .join("");
  if (tab === "breathe") {
    const next = milestones.find(([d]) => d > days);
    const health =
      days >= 365
        ? "Over one to two years, heart attack risk typically drops sharply."
        : days >= 31
          ? "Over the first 1–12 months, coughing and breathlessness often decrease."
          : days >= 4
            ? "After several days, blood carbon monoxide typically drops to a nonsmoker’s level."
            : "Heart rate starts to drop within minutes of the last cigarette.";
    main.innerHTML =
      "<h1>Breathe</h1>" +
      hero +
      (p
        ? `<h2 id="clock"></h2>${check}${btn("craving", "I’m having a craving", "primary")}<section><b class="mint">${next ? "Next · " + next[1] + " at " + next[0] + " days" : "A year and counting"}</b><p>${tips[Math.floor(Date.parse(today) / day) % 7]}</p><p>${health}</p><a href="https://www.cdc.gov/tobacco/about/benefits-of-quitting.html" target="_blank" rel="noopener">CDC · Typical timeline</a><p class="sub">Your experience may vary. Log any cigarettes to keep the timer accurate.</p></section>${reason}<section>${line("Best streak", best + " days")}${line("Smoke-free check-ins", checks.filter((x) => !x.count).length)}${line("Cravings overcome", Object.values(store).filter((x) => x.kind === "win").length)}${milestones.map(([d, l]) => line(l, best >= d ? "✓" : d + " days")).join("")}</section>` +
          checks
            .reverse()
            .map((c) =>
              btn(
                "edit:" + c.id,
                nice(c.date) + " · " + c.count + " smoked",
                "wide",
              ),
            )
            .join("")
        : btn("profile", "Set up my journey", "primary"));
  }
  if (tab === "insights") {
    const intervals = rides
      .slice(1)
      .map((r, i) => ({
        date: r.date,
        from: rides[i].date,
        km: r.odo - rides[i].odo,
      }));
    const sumKm = (xs) => amount(xs.reduce((a, x) => a + x.km, 0)) + " km";
    const monthly = [
      ...new Set([...rides, ...fuels].map((x) => x.date.slice(0, 7))),
    ]
      .sort()
      .reverse()
      .map((m) => {
        const fills = fuels.filter((f) => f.date.startsWith(m));
        return line(
          new Date(m + "-01T12:00").toLocaleDateString("en-IN", {
            month: "short",
            year: "numeric",
          }),
          sumKm(intervals.filter((x) => x.date.startsWith(m))) +
            " · " +
            rs(fills.reduce((a, x) => a + x.cost, 0)) +
            " · " +
            amount(fills.reduce((a, x) => a + x.cost / x.price, 0)) +
            " L",
        );
      })
      .join("");
    let bars = Array.from({ length: 7 }, (_, i) => {
      let d = new Date(Date.parse(today) + (i - 6) * day)
          .toISOString()
          .slice(0, 10),
        j = rides.findIndex((x) => x.date === d);
      return [
        d.slice(-2),
        j > 0 && Date.parse(d) - Date.parse(rides[j - 1].date) === day
          ? rides[j].odo - rides[j - 1].odo
          : null,
      ];
    });
    let peak = Math.max(1, ...bars.map((b) => b[1]));
    main.innerHTML = `<h1>Insights</h1><section><b>Last 7 days · km</b><div class="bars">${bars.map(([d, n]) => `<div>${n === null ? "–" : amount(n)}<i style="height:${(n / peak) * 72 + 2}px"></i>${d}</div>`).join("")}</div><p class="sub">A dash means no consecutive readings.</p>${line("Total logged", amount(rides.length > 1 ? r.odo - rides[0].odo : 0) + " km")}${line("Last 7 days", sumKm(intervals.filter((x) => Date.parse(today) - Date.parse(x.from) <= 7 * day)))}${fuelInfo}</section><section><b>Monthly log</b>${monthly}<small>Distance is counted on the day you enter the ending reading.</small></section><section>${line("Estimated savings", rs(saved))}${line("Ride fund goal", rs(p?.goal || 36500))}${mileage ? line("Equivalent riding distance", amount((saved / fuels.at(-1).price) * mileage) + " km") : ""}<p class="sub">Based on completed days since quitting, your daily baseline and cigarettes logged. Actual savings may vary.</p></section>`;
  }
  tick();
}
function tick() {
  if ($("#clock")) {
    let t = Math.floor((Date.now() - data().last) / 1000);
    $("#clock").textContent =
      t < 0
        ? "Starts soon"
        : Math.floor(t / 86400) +
          "d " +
          new Date(t * 1000).toISOString().slice(11, 19);
  }
}
let minute = Math.floor(Date.now() / 60000);
setInterval(() => {
  if (ready && minute !== Math.floor(Date.now() / 60000)) {
    minute = Math.floor(Date.now() / 60000);
    render();
  } else tick();
}, 1000);

function ensure(condition, message) {
  if (!condition) throw Error(message);
}
function edit(kind, id) {
  const { today, rides, p } = data(),
    x = store[id] || {},
    d = x.date || today;
  const when = input(
    "Date",
    "date",
    d,
    "date",
    'required max="' + today + '" ' + (id ? "readonly" : ""),
  );
  const remove = id ? btn("delete:" + id, "Delete entry", "wide error") : "";
  if (kind === "odo") {
    sheet(
      "Odometer",
      when + input("End of day · km", "odo", x.odo) + remove,
      (v) => {
        const n = +v.odo;
        ensure(
          id || !store["odo-" + v.date],
          "Already recorded. Tap the entry in Ride history to edit.",
        );
        ensure(
          rides.every(
            (r) =>
              r.date === v.date || (r.date < v.date ? r.odo <= n : r.odo >= n),
          ),
          "Check the reading against earlier and later days.",
        );
        write("odo-" + v.date, { kind, date: v.date, odo: n });
      },
    );
  }
  if (kind === "fuel") {
    sheet(
      "Add petrol",
      when +
        input("ODO at pump · km", "odo", x.odo) +
        pair(
          input("Paid · ₹", "cost", x.cost),
          input("₹ per litre", "price", x.price),
        ) +
        `<p id="litres"></p><label><input type="checkbox" name="full" ${x.full ? "checked" : ""}> Filled to full tank</label>` +
        remove,
      (v) => {
        ensure(
          +v.cost > 0 && +v.price > 0,
          "Enter the amount and price per litre.",
        );
        write(id || "fuel-" + crypto.randomUUID(), {
          kind,
          date: v.date,
          odo: +v.odo,
          cost: +v.cost,
          price: +v.price,
          full: !!v.full,
        });
      },
    );
    modal.querySelector("form").oninput = (e) => {
      let a = e.currentTarget.elements;
      $("#litres").textContent = +a.price.value
        ? amount(+a.cost.value / +a.price.value) + " L"
        : "";
    };
  }
  if (kind === "check") {
    if (!p) return profile();
    sheet(
      "Daily check-in",
      when +
        input(
          "Cigarettes smoked",
          "count",
          x.count ?? 0,
          "number",
          "required",
        ) +
        input(
          "Last cigarette time if you smoked",
          "time",
          local(x.time || Date.now()).slice(11),
          "time",
        ) +
        '<p class="sub">If you smoked, your timer restarts from that time. Your previous progress stays in your history.</p>' +
        remove,
      (v) => {
        let time = +new Date(v.date + "T" + v.time);
        ensure(Number.isInteger(+v.count), "Enter a whole number.");
        ensure(
          id || !store["check-" + v.date],
          "Already logged. Edit it in Breathe.",
        );
        ensure(
          time <= Date.now() && time >= p.quit,
          "Choose a time between your quit date and now.",
        );
        write("check-" + v.date, { kind, date: v.date, time, count: +v.count });
        notify(
          +v.count
            ? "One day at a time. You can begin again."
            : "Another promise kept. Take a moment for yourself.",
        );
      },
    );
  }
}
function profile() {
  let p = store.profile || {};
  sheet(
    "My journey",
    input(
      "First name",
      "name",
      p.name || auth.currentUser?.displayName?.split(" ")[0] || "",
      "text",
      'required maxlength="24"',
    ) +
      input(
        "Quit date & time · local",
        "quit",
        local(p.quit ?? +new Date(date(Date.now()) + "T00:00")),
        "datetime-local",
      ) +
      pair(
        input("Usual per day", "rate", p.rate ?? 4),
        input("₹ per cigarette", "price", p.price ?? 25),
      ) +
      input("Ride fund goal · ₹", "goal", p.goal ?? 36500) +
      '<p class="sub">Use your usual daily average for a realistic estimate. Your start time controls the streak.</p>',
    (v) => {
      ensure(
        v.name.trim() && Number.isInteger(+v.rate) && +v.rate > 0,
        "Enter your name and a whole daily count.",
      );
      write("profile", {
        ...p,
        name: v.name.trim(),
        quit: +new Date(v.quit),
        rate: +v.rate,
        price: +v.price,
        goal: +v.goal,
      });
    },
  );
}
function restore(file) {
  if (!file) return;
  file
    .text()
    .then(async (str) => {
      let b = JSON.parse(str);
      ensure(
        b.version === 1 &&
          b.uid === auth.currentUser.uid &&
          Array.isArray(b.entries),
        "Choose a backup from this account.",
      );
      const numeric = (x) => Number.isFinite(x) && x >= 0;
      for (let [k, v] of b.entries) {
        ensure(
          /^(profile|(odo|fuel|check|win)-[a-z0-9-]+)$/.test(k) && v,
          "Invalid backup",
        );
        if (k === "profile")
          ensure(
            typeof v.name === "string" &&
              [v.quit, v.rate, v.price, v.goal].every(numeric) &&
              (!v.memory || /^\d{4}-\d\d-\d\d$/.test(v.memory)),
            "Invalid profile",
          );
        else
          ensure(
            k.startsWith(v.kind + "-") &&
              /^\d{4}-\d\d-\d\d$/.test(v.date) &&
              {
                odo: numeric(v.odo),
                fuel:
                  numeric(v.odo) &&
                  v.price > 0 &&
                  numeric(v.price) &&
                  numeric(v.cost),
                check: numeric(v.count) && numeric(v.time),
                win: true,
              }[v.kind] === true,
            "Invalid entry",
          );
      }
      ensure(online && !pending, "Wait for sync before restoring.");
      if (
        !confirm(
          "Merge this backup? Matching entries will be overwritten. Other records will stay.",
        )
      )
        return;
      const target = ref;
      for (let i = 0; i < b.entries.length; i += 400) {
        let batch = F.writeBatch(db);
        b.entries
          .slice(i, i + 400)
          .forEach(([k, v]) => batch.set(F.doc(target, k), v));
        await batch.commit();
      }
      modal.close();
      notify("Backup merged");
    })
    .catch((e) => alert("Restore stopped. " + e.message));
}
account.onclick = () => act("settings");
document.addEventListener("click", (e) => {
  let b = e.target.closest("[data-do]");
  if (b) act(b.dataset.do);
});
async function act(action) {
  const [a, id] = action.split(":"),
    { p, today, rides } = data();
  if (a === "login") {
    try {
      await F.signInWithPopup(auth, new F.GoogleAuthProvider());
    } catch (e) {
      login("Sign-in failed. " + e.code);
    }
    return;
  }
  if (a === "logout") {
    if (pending) return alert("Wait for pending changes to sync.");
    return F.signOut(auth);
  }
  if (!ready) return;
  if (["home", "ride", "breathe", "insights"].includes(a)) {
    tab = a;
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (a === "close") return modal.close();
  if (a === "profile") return profile();
  if (a === "edit") return edit(store[id].kind, id);
  if (a === "delete" && confirm("Delete this record?")) return write(id, null);
  if (a === "rest") {
    if (!rides.length || rides.at(-1).date === today)
      return notify("Add a first reading or edit today’s existing entry.");
    return write("odo-" + today, {
      date: today,
      kind: "odo",
      odo: rides.at(-1).odo,
    });
  }
  if (["odo", "check", "fuel"].includes(a))
    return edit(
      a,
      a === "fuel"
        ? undefined
        : store[a + "-" + today]
          ? a + "-" + today
          : undefined,
    );
  if (a === "add")
    sheet(
      "Add entry",
      btn("odo", "Log ODO", "wide") +
        btn("fuel", "Add petrol", "wide") +
        btn("check", "Daily check-in", "wide"),
    );
  if (a === "reason") {
    if (!p) return profile();
    sheet(
      "The Reason",
      input("A date to remember", "memory", p.memory || today, "date") +
        `<label>My private note<textarea name="note" maxlength="8000" placeholder="What made this day special?">${esc(p.note)}</textarea></label>`,
      (v) => write("profile", { ...p, ...v }),
    );
  }
  if (a === "settings") {
    sheet(
      "Settings",
      btn("profile", "My journey", "wide") +
        btn("reason", "The Reason", "wide") +
        btn("export", "Download backup", "wide") +
        '<label class="file">Restore backup<input type="file" hidden accept=".json" id="restore"></label><p class="sub">Backups include your private note. Keep them off GitHub. Signing out leaves cached data on this device.</p>' +
        btn("logout", "Sign out", "wide"),
    );
    $("#restore").onchange = (e) => restore(e.target.files[0]);
  }
  if (a === "export") {
    let link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify({
            version: 1,
            uid: auth.currentUser.uid,
            entries: Object.entries(store),
          }),
        ],
        { type: "application/json" },
      ),
    );
    link.download = "private-aaroh-" + today + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  if (a === "craving") {
    sheet(
      "Take five minutes",
      `<h1 class="mint" id="countdown">5:00</h1><p id="prompt">Breathe in gently</p><p style="white-space:pre-wrap">${esc(p?.note || "Take a short walk or sip some water. You can get through this moment.")}</p>` +
        btn("win", "I got through it", "primary"),
    );
    let end = Date.now() + 300000;
    timer = setInterval(() => {
      let s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      $("#countdown").textContent =
        Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
      $("#prompt").textContent =
        s === 0
          ? "How do you feel now?"
          : (300 - s) % 10 < 4
            ? "Breathe in gently"
            : "Breathe out slowly";
    }, 300);
  }
  if (a === "win") {
    write("win-" + crypto.randomUUID(), { kind: "win", date: today });
    notify("One craving overcome. Well done.");
  }
}
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js")
    .catch(() => notify("Offline app unavailable"));
