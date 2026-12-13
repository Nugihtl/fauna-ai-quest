(function () {
  "use strict";

  var TOTAL_STEPS = 9;
  var stage = document.getElementById("stage");
  var stepper = document.getElementById("stepper");
  var toast = document.getElementById("toast");
  var openingScreenIds = { welcome: "screen-welcome", mode: "screen-mode" };
  var current = "intro";
  var toastTimer = null;
  var exitModal = document.getElementById("modal");
  var modalCancel = document.getElementById("modal-cancel");
  var modalOk = document.getElementById("modal-ok");
  var progress = window.FaunaProgress;

  /* ---------- Stepper 1..9 ---------- */
  function renderStepper(active) {
    if (!stepper) return;
    stepper.innerHTML = "";
    for (var i = 1; i <= TOTAL_STEPS; i++) {
      var el = document.createElement("span");
      el.className = "step" + (i === active ? " is-active" : i < active ? " is-done" : "");
      el.textContent = i < active ? "✓" : i;
      if (i === active) el.setAttribute("aria-current", "step");
      stepper.appendChild(el);
    }
  }
  // Expose stepper renderer for binary.js and future modes
  window.renderFaunaStepper = renderStepper;

  /* ---------- Navigasi antar layar ---------- */
  function show(name) {
    current = name;
    stage.dataset.screen = name;
    var active = document.getElementById(openingScreenIds[name] || name);
    stage.querySelectorAll(".screen").forEach(function (screen) {
      screen.classList.toggle("is-visible", screen === active);
      screen.classList.toggle("active", screen === active);
    });
    var stepMap = { intro: 1, welcome: 2, mode: 3 };
    var step = stepMap[name] || (active && Number(active.dataset.step));
    if (step) renderStepper(step);
    window.scrollTo(0, 0);
    if (name === "welcome" || name === "mode") progress.save({ screen: name });
  }
  window.showFaunaScreen = show;

  function notify(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove("is-on"); }, 2600);
  }

  /* ---------- Event Listeners ---------- */
  var btnStart = document.getElementById("btnStart");
  if (btnStart) {
    btnStart.addEventListener("click", function () {
      show("mode");
    });
  }

  var btnModeBack = document.getElementById("btnModeBack");
  if (btnModeBack) {
    btnModeBack.addEventListener("click", function () {
      show("welcome");
    });
  }

  /* ---------- Keluar Misi (Pop-up Konfirmasi) ---------- */
  function exitMission() {
    document.dispatchEvent(new CustomEvent("fauna:exit"));
    show("intro");
    setTimeout(function () { show("welcome"); }, 900);
  }

  function handleExit() {
    if (!document.dispatchEvent(new CustomEvent("fauna:beforeExit", { cancelable: true }))) return;
    if (window.FaunaDialog) {
      window.FaunaDialog.confirmExit(exitMission);
    } else if (exitModal) {
      exitModal.removeAttribute("hidden");
    }
  }

  var btnExit = document.getElementById("btnExit");
  if (btnExit) {
    btnExit.addEventListener("click", handleExit);
  }

  if (modalCancel) {
    modalCancel.addEventListener("click", function () {
      if (exitModal) exitModal.setAttribute("hidden", "");
    });
  }

  if (modalOk) {
    modalOk.addEventListener("click", function () {
      if (exitModal) exitModal.setAttribute("hidden", "");
      exitMission();
    });
  }

  document.querySelectorAll("[data-mode]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var mode = btn.dataset.mode;
      document.dispatchEvent(new CustomEvent("fauna:mode", { detail: { mode: mode } }));
    });
  });

  /* ---------- Mulai ---------- */
  document.addEventListener("fauna:exit", progress.clear);

  document.addEventListener("DOMContentLoaded", function () {
    var saved = progress.load();
    if (saved) {
      if (saved.screen === "welcome" || saved.screen === "mode") {
        show(saved.screen);
        return;
      }
      if (!document.dispatchEvent(new CustomEvent("fauna:resume", { detail: saved, cancelable: true }))) return;
      progress.clear();
    }

    renderStepper(1);
    show("intro");
    setTimeout(function () {
      if (current === "intro") show("welcome");
    }, 1200);
  });
})();
