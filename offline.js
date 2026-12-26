(() => {
  const labels = {
    loading: "正在准备离线内容",
    ready: "已可离线阅读",
    offline: "正在离线阅读",
    unavailable: "离线阅读暂不可用"
  };
  const indicators = document.querySelectorAll("[data-offline-status]");
  const buttons = document.querySelectorAll("[data-install-app]");
  const scope = new URL("./", document.currentScript.src).href;
  const script = new URL("sw.js", scope).href;

  function show(state) {
    document.documentElement.dataset.offline = state;
    indicators.forEach(element => {
      element.textContent = labels[state];
      element.hidden = false;
    });
  }

  if (!window.isSecureContext || !("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) {
    show("unavailable");
    return;
  }

  let installPrompt;
  function setPrompt(event) {
    installPrompt = event;
    buttons.forEach(button => { button.hidden = !event; });
  }
  window.addEventListener("beforeinstallprompt", event => {
    if (!buttons.length || window.matchMedia("(display-mode: standalone)").matches) return;
    event.preventDefault();
    setPrompt(event);
  });
  window.addEventListener("appinstalled", () => setPrompt(null));
  buttons.forEach(button => button.addEventListener("click", async () => {
    const prompt = installPrompt;
    if (!prompt) return;
    setPrompt(null);
    try { await prompt.prompt(); } catch { /* Installation is optional. */ }
  }));

  function check(worker) {
    const channel = new MessageChannel();
    const timer = setTimeout(() => finish(false), 30000);
    function finish(ready) {
      clearTimeout(timer);
      channel.port1.close();
      show(ready ? (navigator.onLine ? "ready" : "offline") : "unavailable");
    }
    channel.port1.onmessage = event => finish(event.data);
    worker.postMessage("check-offline", [channel.port2]);
  }

  async function connect() {
    const workers = navigator.serviceWorker;
    const previous = await workers.getRegistration(scope);
    if (previous?.scope === scope && [previous.active, previous.installing, previous.waiting]
      .some(worker => worker && worker.scriptURL !== script)) {
      show("unavailable");
      return;
    }
    const registration = await workers.register(script, { scope, updateViaCache: "none" });
    const worker = registration.active || registration.installing || registration.waiting;
    if (!worker) return show("unavailable");
    function update() {
      if (worker.state !== "activated" && worker.state !== "redundant") return;
      worker.removeEventListener("statechange", update);
      if (worker.state === "activated") check(worker);
      if (worker.state === "redundant" && !registration.active) show("unavailable");
    }
    worker.addEventListener("statechange", update);
    update();
  }

  function start() {
    show("loading");
    connect().catch(() => show("unavailable"));
  }
  window.addEventListener("offline", () => {
    if (document.documentElement.dataset.offline === "ready") show("offline");
  });
  window.addEventListener("online", start);
  start();
})();
