/* CreatorFlow marketing site — interactions (no dependencies) */
(() => {
  "use strict";

  const doc = document.documentElement;
  doc.classList.add("js");

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* ---------------------------------------------------------------------- */
  /*  Reveal on scroll                                                      */
  /* ---------------------------------------------------------------------- */
  function initReveal() {
    const els = $$("[data-reveal]");
    if (!els.length) return;

    if (reduceMotion || !("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("is-in"));
      return;
    }

    const revealVisible = () => {
      const vh = window.innerHeight || doc.clientHeight;
      els.forEach((el) => {
        if (el.classList.contains("is-in")) return;
        const r = el.getBoundingClientRect();
        if (r.top < vh * 0.95 && r.bottom > 0) el.classList.add("is-in");
      });
    };

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.06, rootMargin: "0px 0px -5% 0px" }
    );
    els.forEach((el) => io.observe(el));

    // Safety net: never leave content hidden if the observer misses something.
    revealVisible();
    window.addEventListener("load", revealVisible, { once: true });
    window.addEventListener(
      "scroll",
      () => {
        if (window.scrollY > 0) revealVisible();
      },
      { passive: true, once: true }
    );
  }

  /* ---------------------------------------------------------------------- */
  /*  Header scroll state + mobile menu                                     */
  /* ---------------------------------------------------------------------- */
  function initHeader() {
    const header = $("#siteHeader");
    if (header) {
      const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
    }

    const toggle = $("#menuToggle");
    const menu = $("#mobileMenu");
    if (!toggle || !menu) return;

    const setOpen = (open) => {
      menu.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    };

    toggle.addEventListener("click", () => setOpen(menu.hidden));
    $$("a", menu).forEach((a) => a.addEventListener("click", () => setOpen(false)));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !menu.hidden) {
        setOpen(false);
        toggle.focus();
      }
    });
    document.addEventListener("click", (e) => {
      if (!menu.hidden && !menu.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 980 && !menu.hidden) setOpen(false);
    });
  }

  /* ---------------------------------------------------------------------- */
  /*  Accessible tabs (template picker + deploy terminal)                   */
  /* ---------------------------------------------------------------------- */
  function initTabs(container) {
    const tabs = $$('[role="tab"]', container);
    if (!tabs.length) return;

    const activate = (tab, focus) => {
      tabs.forEach((t) => {
        const selected = t === tab;
        t.classList.toggle("is-active", selected);
        t.setAttribute("aria-selected", String(selected));
        t.tabIndex = selected ? 0 : -1;
        const panel = document.getElementById(t.getAttribute("aria-controls") || "");
        if (panel) {
          panel.hidden = !selected;
          panel.classList.toggle("is-active", selected);
        }
      });
      if (focus) tab.focus();
    };

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => activate(tab, false));
      tab.addEventListener("keydown", (e) => {
        let next = null;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") next = tabs[(index + 1) % tabs.length];
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = tabs[(index - 1 + tabs.length) % tabs.length];
        else if (e.key === "Home") next = tabs[0];
        else if (e.key === "End") next = tabs[tabs.length - 1];
        if (next) {
          e.preventDefault();
          activate(next, true);
        }
      });
    });

    const initial = tabs.find((t) => t.getAttribute("aria-selected") === "true") || tabs[0];
    activate(initial, false);
  }

  /* ---------------------------------------------------------------------- */
  /*  FAQ: keep one answer open at a time                                   */
  /* ---------------------------------------------------------------------- */
  function initFaq() {
    const items = $$(".faq-list details");
    items.forEach((item) => {
      item.addEventListener("toggle", () => {
        if (!item.open) return;
        items.forEach((other) => {
          if (other !== item && other.open) other.open = false;
        });
      });
    });
  }

  /* ---------------------------------------------------------------------- */
  /*  Copy-to-clipboard buttons                                             */
  /* ---------------------------------------------------------------------- */
  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {
        /* fall through to legacy path */
      }
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch (_) {
      return false;
    }
  }

  function initCopyButtons() {
    $$(".copy-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const target = document.querySelector(btn.getAttribute("data-copy") || "");
        if (!target) return;
        const text = target.innerText.replace(/\n$/, "");
        const ok = await copyText(text);
        const original = btn.dataset.label || btn.textContent;
        btn.dataset.label = original;
        btn.textContent = ok ? "Copied ✓" : "Copy failed";
        btn.classList.toggle("is-copied", ok);
        window.clearTimeout(btn._copyTimer);
        btn._copyTimer = window.setTimeout(() => {
          btn.textContent = original;
          btn.classList.remove("is-copied");
        }, 1800);
      });
    });
  }

  /* ---------------------------------------------------------------------- */
  /*  GitHub star count (optional progressive enhancement)                  */
  /* ---------------------------------------------------------------------- */
  async function initGithubStars() {
    const els = $$("[data-github-stars]");
    if (!els.length) return;
    try {
      const res = await fetch("https://api.github.com/repos/artraw-tech/creatorflow", {
        headers: { Accept: "application/vnd.github+json" },
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      const count = Number(data.stargazers_count) || 0;
      if (count <= 0) return;
      const label = count >= 1000 ? (count / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(count);
      els.forEach((el) => {
        el.textContent = label;
        el.hidden = false;
      });
    } catch (_) {
      /* Keep the plain "Star" label if the API is rate-limited or offline. */
    }
  }

  /* ---------------------------------------------------------------------- */
  /*  Hero dry-run simulator — same rules as the seeded comment_to_dm flow  */
  /* ---------------------------------------------------------------------- */
  function initSimulator() {
    const root = $("#sim");
    const form = $("#simForm");
    const input = $("#simInput");
    const commentText = $("#simCommentText");
    const reply = $("#simPublicReply");
    const replyText = $("#simReplyText");
    const dm = $("#simDm");
    const steps = $("#simSteps");
    const verdict = $("#simVerdict");
    if (!root || !form || !input || !commentText || !reply || !replyText || !dm || !steps || !verdict) return;

    const KEYWORDS = ["LINK", "GUIDE", "FREE"];
    const REPLIES = [
      "Just sent it to your DMs! 📩 Check your message requests.",
      "Done! Sent the link to your inbox 📩 (check message requests just in case).",
      "Check your DMs — it's on the way! ✨",
      "Sent you a message with the link! Let me know if you don't see it 🙌",
    ];

    let runId = 0;
    let timers = [];
    let replyIndex = 0;
    let autoTimer = 0;

    const clearRunTimers = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
    };

    const addStep = (kindLabel, text, opts = {}) => {
      const { state = "ok", icon = "✓", code = "" } = opts;
      const li = document.createElement("li");
      li.className = "sim-step " + state;

      const ic = document.createElement("span");
      ic.className = "sim-step-icon";
      ic.setAttribute("aria-hidden", "true");
      ic.textContent = icon;

      const tx = document.createElement("span");
      tx.className = "sim-step-text";
      tx.appendChild(document.createTextNode(text));
      if (code) {
        const c = document.createElement("code");
        c.textContent = code;
        tx.appendChild(document.createTextNode(" "));
        tx.appendChild(c);
      }

      const kd = document.createElement("span");
      kd.className = "sim-step-kind";
      kd.textContent = kindLabel;

      li.append(ic, tx, kd);
      steps.appendChild(li);
    };

    const setVerdict = (state, text) => {
      verdict.className = "sim-verdict " + state;
      verdict.textContent = text;
      verdict.hidden = false;
    };

    const runFlow = (raw, instant = false) => {
      const comment = String(raw == null ? "" : raw).replace(/\s+/g, " ").trim();
      const current = ++runId;
      clearRunTimers();
      window.clearTimeout(autoTimer);

      if (!comment) {
        input.classList.add("is-invalid");
        commentText.textContent = "Your comment";
        reply.hidden = true;
        dm.hidden = true;
        steps.replaceChildren();
        setVerdict("no", "Type a comment first — try “GUIDE please” or tap an example below.");
        input.focus();
        return;
      }

      if (comment.length > 90) {
        input.value = comment.slice(0, 90);
      }

      input.classList.remove("is-invalid");
      commentText.textContent = comment;
      reply.hidden = true;
      dm.hidden = true;
      verdict.hidden = true;
      verdict.textContent = "";
      steps.replaceChildren();

      const lower = comment.toLowerCase();
      const keyword = KEYWORDS.find((k) => lower.includes(k.toLowerCase()));
      const matched = Boolean(keyword);
      const chosenReply = REPLIES[replyIndex++ % REPLIES.length];

      const sequence = [];
      let elapsed = 0;
      const push = (delay, fn) => {
        elapsed += delay;
        sequence.push({ at: elapsed, fn });
      };

      push(0, () => {
        addStep("trigger", "Comment received on reel", { icon: "✓" });
      });

      if (matched) {
        push(260, () => {
          addStep("condition", "Keyword filter matched", { code: keyword, icon: "✓" });
        });
        push(300, () => {
          addStep("public reply", "Public reply posted (variation " + (((replyIndex - 1) % REPLIES.length) + 1) + "/4)", {
            icon: "↩",
          });
          replyText.textContent = chosenReply;
          reply.hidden = false;
        });
        push(320, () => {
          addStep("send dm", "Private DM delivered with 2 buttons", { icon: "✉" });
          dm.hidden = false;
          if (!reduceMotion) {
            dm.style.animation = "none";
            void dm.offsetWidth;
            dm.style.animation = "";
          }
        });
        push(300, () => {
          addStep("end", "Lead tagged & saved to your database", { icon: "■" });
          setVerdict(
            "ok",
            "Matched “" + keyword + "” · public reply + DM sent · lead captured · dry run complete."
          );
        });
      } else {
        push(280, () => {
          addStep("condition", "No keyword matched — following the false branch", {
            state: "no",
            icon: "✗",
          });
        });
        push(340, () => {
          addStep("end", "No match — flow exited quietly. No public reply, no DM.", {
            state: "skip",
            icon: "■",
          });
        });
        push(180, () => {
          setVerdict("no", "No keyword match — nothing was sent. The flow ended quietly.");
        });
      }

      if (instant || reduceMotion) {
        sequence.forEach((step) => step.fn());
        return;
      }

      sequence.forEach((step) => {
        timers.push(
          window.setTimeout(() => {
            if (current === runId) step.fn();
          }, step.at)
        );
      });
    };

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      runFlow(input.value);
    });

    input.addEventListener("input", () => {
      input.classList.remove("is-invalid");
    });

    $$(".sim-chip", root).forEach((chip) => {
      chip.addEventListener("click", () => {
        const comment = chip.getAttribute("data-comment") || "";
        input.value = comment;
        runFlow(comment);
      });
    });

    // Auto-play once so the hero feels alive; users can re-run any time.
    if (reduceMotion) {
      runFlow(input.value || "GUIDE please 🔥", true);
    } else {
      autoTimer = window.setTimeout(() => {
        if (document.hidden) return;
        runFlow(input.value || "GUIDE please 🔥");
      }, 650);
    }
  }

  /* ---------------------------------------------------------------------- */
  /*  Footer year + boot                                                    */
  /* ---------------------------------------------------------------------- */
  function initYear() {
    const year = String(new Date().getFullYear());
    $$("[data-year]").forEach((el) => {
      el.textContent = year;
    });
  }

  const boot = () => {
    initReveal();
    initHeader();
    $$(".templates, .terminal-card").forEach(initTabs);
    initFaq();
    initCopyButtons();
    initYear();
    initSimulator();
    initGithubStars();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
