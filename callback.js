/* Terugkeer van de bank. De code is versleuteld en werkt alleen samen met de toegangscode van de app. */
(async () => {
  const q = new URLSearchParams(location.search), h = document.getElementById("h"), b = document.getElementById("b");
  const say = (t, x) => { h.textContent = t; b.innerHTML = ""; const p = document.createElement("p"); p.className = "soft"; p.textContent = x; b.append(p); };
  let token = null; try { token = sessionStorage.getItem("purse-token"); } catch (e) {}
  if (!token) {
    if (q.get("error")) return say("Not connected", q.get("error") === "access_denied" ? "You cancelled at your bank. Go back to Purse to try again." : "Your bank reported a problem. Go back to Purse and try again.");
    if (!q.get("code")) return say("Nothing to do here", "Open Purse from your home screen.");
    try {
      const r = await fetch("/api/bank", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "finish", code: q.get("code"), state: q.get("state") }) }), d = await r.json();
      if (!r.ok) return say("Not connected", { BAD_STATE: "This link has expired. Start again from Purse.", NO_ACCOUNTS_ADDED: "Your account isn’t linked in Enable Banking yet. Link it there first, then try again.", EXPIRED_AUTHORIZATION_CODE: "That took too long. Start again from Purse." }[d.error] || `Something went wrong while finishing the connection. ${d.message || d.error || "HTTP " + r.status}`);
      token = d.token; try { sessionStorage.setItem("purse-token", token); } catch (e) {}
    } catch (e) { return say("Not connected", "No internet connection. Reload this page to try again."); }
  }
  history.replaceState(null, "", location.pathname);
  try { localStorage.setItem("purse-inbox", JSON.stringify({ token, t: Date.now() })); } catch (e) {}
  say("Connected", "Copy the code, open Purse from your home screen and tap Paste code.");
  const c = document.createElement("button"); c.className = "btn main"; c.textContent = "Copy code"; c.style.margin = "18px 0 10px";
  const area = document.createElement("div"); area.className = "code"; area.textContent = token; area.hidden = true;
  c.onclick = async () => { try { await navigator.clipboard.writeText(token); c.textContent = "Copied"; } catch (e) { area.hidden = false; c.textContent = "Press and hold the code to copy it"; } };
  const o = document.createElement("a"); o.className = "btn"; o.href = "/"; o.textContent = "Continue in this browser"; o.style.cssText = "color:inherit;text-decoration:none;margin-bottom:14px";
  b.append(c, o, area);
})();
