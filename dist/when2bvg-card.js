// when2bvg-card
// ─────────────────────────────────────────────────────────────────────────────
// A Home Assistant Lovelace card in the when2bvg style.
//
// "Don't wanna miss your train?" — this card shows when you have to LEAVE so you
// catch your departure on time. The signature feature is the walk-time traffic
// light: green = plenty of time, yellow = leave now, red = too late.
//
// Data source: the `berlin_transport` integration
//   (https://github.com/vas3k/home-assistant-berlin-transport)
// Each configured entity is a stop; its `departures` attribute carries
//   { line_name, line_type, time, timestamp, direction, color, cancelled,
//     delay (seconds), walking_time }
//
// Styling is ported from the original when2bvg web dashboard.
// ─────────────────────────────────────────────────────────────────────────────

const PRODUCT_LABEL = {
    subway: "U-Bahn", suburban: "S-Bahn", tram: "Tram",
    bus: "Bus", ferry: "Fähre", express: "RBX", regional: "RB",
};

// Per-line brand colours (Berlin U-Bahn & S-Bahn). These take priority so the
// dashboard always shows the authentic BVG line colours, like the original.
const LINE_COLOR = {
    // U-Bahn
    U1: "#7DAD4C", U2: "#DA421E", U3: "#16683D", U4: "#F0D722",
    U5: "#7E5330", U6: "#8C6DAB", U7: "#009BD5", U8: "#224F86", U9: "#F3791D",
    // S-Bahn
    S1: "#DA6BA2", S2: "#007734", S25: "#007734", S26: "#007734",
    S3: "#0066AD", S41: "#AD5937", S42: "#CB6418",
    S45: "#CD9C53", S46: "#CD9C53", S47: "#CD9C53",
    S5: "#EB7405", S7: "#816DA6", S75: "#816DA6",
    S8: "#66AA22", S85: "#66AA22", S9: "#992746",
};

// Product fallback colours (matches the original badge classes).
const PRODUCT_COLOR = {
    subway: "#00549F", suburban: "#008351", tram: "#CC0000",
    bus: "#993399", ferry: "#0099CC", express: "#CC0000",
    regional: "#CC0000", unknown: "#555555",
};

// Colour-blind palettes for the urgency colours (ok / urgent), ported 1:1.
const CB_MODES = {
    0: { green: "#50ff78", yellow: "#ffdc50", red: "#ff5050" },             // normal
    D: { green: "#4db8ff", yellow: "#ffdc50", red: "#ff8c00" },             // deuteranopia
    P: { green: "#00ccff", yellow: "#ffdc50", red: "#ff6600" },             // protanopia
    T: { green: "#50ff78", yellow: "#ff9933", red: "#ff5050" },             // tritanopia
};

// ── small helpers ────────────────────────────────────────────────────────────
function esc(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// Pick legible text colour (dark on light badges, white on dark badges).
function textColorFor(hex) {
    if (!hex || hex[0] !== "#" || (hex.length !== 7 && hex.length !== 4)) return "#ffffff";
    let r, g, b;
    if (hex.length === 4) {
        r = parseInt(hex[1] + hex[1], 16); g = parseInt(hex[2] + hex[2], 16); b = parseInt(hex[3] + hex[3], 16);
    } else {
        r = parseInt(hex.slice(1, 3), 16); g = parseInt(hex.slice(3, 5), 16); b = parseInt(hex.slice(5, 7), 16);
    }
    // relative luminance (sRGB approximation)
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.62 ? "#222222" : "#ffffff";
}

function lineColor(dep) {
    const name = dep.line_name || "";
    return (
        LINE_COLOR[name] ||
        LINE_COLOR[name.replace(/^[US]/, "")] ||
        dep.color ||                                   // colour from the integration
        PRODUCT_COLOR[dep.line_type] ||
        PRODUCT_COLOR.unknown
    );
}

class When2BvgCard extends HTMLElement {
    constructor() {
        super();
        this.attachShadow({ mode: "open" });
        this._hass = null;
        this._tick = null;
    }

    setConfig(config) {
        if (!config.entity && !(config.entities && config.entities.length)) {
            throw new Error("Bitte mindestens eine Haltestelle (entities) angeben.");
        }
        this.config = config;
        this._buildShell();
    }

    set hass(hass) {
        this._hass = hass;
        this._render();
    }

    connectedCallback() {
        // Keep the relative countdown fresh even between integration updates.
        if (!this._tick) this._tick = setInterval(() => this._render(), 30000);
    }

    disconnectedCallback() {
        if (this._tick) { clearInterval(this._tick); this._tick = null; }
    }

    // ── one-time shadow DOM scaffold ───────────────────────────────────────────
    _buildShell() {
        const root = this.shadowRoot;
        while (root.firstChild) root.removeChild(root.firstChild);

        const card = document.createElement("ha-card");
        const style = document.createElement("style");
        style.textContent = this._css();

        const container = document.createElement("div");
        container.id = "w2b-container";
        container.className = "w2b-container";

        if (this.config.title) card.header = this.config.title;
        card.appendChild(style);
        card.appendChild(container);
        root.appendChild(card);

        this._container = container;
    }

    _css() {
        return `
        :host {
            --w2b-bg:        #000000;
            --w2b-surface:   #111111;
            --w2b-border:    #3c3c3c;
            --w2b-text:      #c8c8c8;
            --w2b-text-dim:  #808080;
            --w2b-text-hi:   #ffffff;
            --w2b-row:       #1a1a1a;
        }
        .theme-light {
            --w2b-bg:        #f0f0f0;
            --w2b-surface:   #ffffff;
            --w2b-border:    #cccccc;
            --w2b-text:      #333333;
            --w2b-text-dim:  #777777;
            --w2b-text-hi:   #000000;
            --w2b-row:       #e0e0e0;
        }
        .theme-auto {
            --w2b-bg:        var(--ha-card-background, var(--card-background-color, #000));
            --w2b-surface:   var(--secondary-background-color, #111);
            --w2b-border:    var(--divider-color, #3c3c3c);
            --w2b-text:      var(--primary-text-color, #c8c8c8);
            --w2b-text-dim:  var(--secondary-text-color, #808080);
            --w2b-text-hi:   var(--primary-text-color, #fff);
            --w2b-row:       var(--divider-color, #1a1a1a);
        }

        ha-card {
            overflow: hidden;
            background: var(--w2b-bg);
            color: var(--w2b-text);
            font-family: 'Liberation Sans', 'Helvetica Neue', Arial, sans-serif;
        }
        .w2b-container { padding: 6px 10px 10px; }

        .station-col + .station-col { border-top: 2px solid var(--w2b-border); margin-top: 8px; padding-top: 8px; }

        .station-name {
            font-size: 18px; font-weight: bold; color: var(--w2b-text-hi);
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
            margin-bottom: 2px;
        }
        .walk-time { font-size: 12px; color: var(--w2b-text-dim); margin-bottom: 4px; }
        .abfahrt-label { font-size: 11px; color: var(--w2b-text-dim); text-align: right; margin-bottom: 2px; }

        .departure-wrap { border-bottom: 1px solid var(--w2b-row); }
        .departure-wrap:last-child { border-bottom: none; }
        .departure-row {
            display: flex; align-items: center; gap: 8px; min-height: 54px;
        }
        .departure-cancelled { text-decoration: line-through; filter: grayscale(60%); opacity: .7; }

        .badge {
            width: 45px; min-width: 45px; height: 45px; border-radius: 6px;
            display: flex; flex-direction: column; align-items: center;
            justify-content: space-between; padding: 4px 2px; flex-shrink: 0;
        }
        .badge.compact { justify-content: center; padding: 0 2px; }
        .badge-product { font-size: 10px; line-height: 1; }
        .badge-line    { font-size: 18px; font-weight: bold; line-height: 1; }
        .badge.compact .badge-line { font-size: 22px; }

        .direction {
            flex: 1; min-width: 0; overflow: hidden; white-space: nowrap;
            font-size: 14px; color: var(--w2b-text);
        }
        .dir-text { display: inline-block; }
        .direction.scrolling .dir-text {
            animation: dir-scroll var(--scroll-dur, 8s) linear infinite;
        }
        @keyframes dir-scroll {
            0%, 20%    { transform: translateX(0); }
            80%, 99.9% { transform: translateX(var(--scroll-dist, 0px)); }
            100%       { transform: translateX(0); }
        }

        .time-block { flex-shrink: 0; text-align: right; min-width: 70px; }
        .time-value { font-size: 34px; font-weight: bold; line-height: 1; }
        .delay-value { font-size: 12px; }
        .delay-pos { color: var(--cb-red, #ff5050); }
        .delay-neg { color: var(--cb-green, #50ff78); }

        .time-green  { color: var(--cb-green,  #50ff78); }
        .time-yellow { color: var(--cb-yellow, #ffdc50); }
        .time-red    { color: var(--cb-red,    #ff5050); }

        @keyframes blink { 0%,100% { opacity:1; } 50% { opacity:0; } }
        .jetzt { animation: blink 1s step-start infinite; }

        .legend {
            display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
            margin-top: 8px; padding-top: 6px; border-top: 1px solid var(--w2b-border);
            font-size: 11px; color: var(--w2b-text-dim);
        }
        .legend-item { display: flex; align-items: center; gap: 5px; }
        .legend-dot { width: 8px; height: 8px; border-radius: 50%; }

        .not-found { padding: 10px 4px; color: var(--cb-red, #ff5050); font-size: 13px; }
        .empty     { padding: 10px 4px; color: var(--w2b-text-dim); font-size: 13px; }
        `;
    }

    // ── render ─────────────────────────────────────────────────────────────────
    _render() {
        if (!this._hass || !this.config || !this._container) return;
        const c = this.config;

        const entityIds = c.entity ? [c.entity] : (c.entities || []);
        const maxEntries        = c.max_entries ?? 8;
        const showStopName      = c.show_stop_name ?? true;
        const showDelay         = c.show_delay ?? true;
        const showCancelled     = c.show_cancelled ?? true;
        const showRelativeTime  = c.show_relative_time ?? true;
        const showAbsoluteTime  = c.show_absolute_time ?? false;
        const includeWalkingTime = c.include_walking_time ?? true;
        const badgeStyle        = c.badge_style || "full";        // 'full' | 'compact'
        const cbId              = (c.colorblind ?? "0").toString().toUpperCase();
        const showLegend        = c.show_legend ?? true;

        // theme class on the ha-card
        const card = this.shadowRoot.querySelector("ha-card");
        const theme = c.theme || "dark";
        card.className = theme === "light" ? "theme-light" : theme === "auto" ? "theme-auto" : "theme-dark";

        // apply colour-blind palette as CSS vars on the host
        const pal = CB_MODES[cbId] || CB_MODES[0];
        this.style.setProperty("--cb-green", pal.green);
        this.style.setProperty("--cb-yellow", pal.yellow);
        this.style.setProperty("--cb-red", pal.red);

        let html = "";
        for (const entityId of entityIds) {
            const entity = this._hass.states[entityId];
            if (!entity) {
                html += `<div class="not-found">Entität ${esc(entityId)} nicht gefunden.</div>`;
                continue;
            }
            if (entity.state === "unavailable") {
                if (showStopName) html += `<div class="station-name">${esc(entity.attributes.friendly_name)}</div>`;
                html += `<div class="not-found">Keine Daten (API-Fehler).</div>`;
                continue;
            }

            const deps = (entity.attributes.departures || []).slice(0, maxEntries);
            const walkingTime = includeWalkingTime ? (deps[0]?.walking_time ?? 0) : 0;

            let col = `<div class="station-col">`;
            if (showStopName) col += `<div class="station-name">${esc(entity.attributes.friendly_name)}</div>`;
            if (includeWalkingTime) col += `<div class="walk-time">🚶 ${walkingTime} min</div>`;
            col += `<div class="abfahrt-label">Abfahrt in:</div>`;
            col += `<div class="departures">`;

            const rows = deps
                .filter(d => showCancelled || !d.cancelled)
                .map(d => this._row(d, walkingTime, { showDelay, showRelativeTime, showAbsoluteTime, badgeStyle }))
                .join("");
            col += rows || `<div class="empty">Keine Abfahrten</div>`;
            col += `</div></div>`;
            html += col;
        }

        if (showLegend) {
            html += `
            <div class="legend">
                <div class="legend-item"><div class="legend-dot" style="background:${pal.green}"></div>&gt; Fußweg</div>
                <div class="legend-item"><div class="legend-dot" style="background:${pal.yellow}"></div>= Fußweg</div>
                <div class="legend-item"><div class="legend-dot" style="background:${pal.red}"></div>&lt; Fußweg</div>
                <div class="legend-item" style="margin-left:auto">Zeiten inkl. Delay (+/−)</div>
            </div>`;
        }

        this._container.innerHTML = html;
        this._activateScrolling();
    }

    _row(dep, walkingTime, opts) {
        const now = Date.now();
        const ts = new Date(dep.timestamp).getTime();
        const minutes = Math.round((ts - now) / 60000);

        // walk-time traffic light — the signature when2bvg feature
        let timeClass, timeLabel;
        if (minutes <= 0) {
            timeClass = "time-red jetzt"; timeLabel = "jetzt";
        } else if (minutes < walkingTime) {
            timeClass = "time-red"; timeLabel = `${minutes}'`;
        } else if (minutes === walkingTime) {
            timeClass = "time-yellow"; timeLabel = `${minutes}'`;
        } else {
            timeClass = "time-green"; timeLabel = `${minutes}'`;
        }

        // delay is provided in seconds by the integration
        const delayMin = dep.delay == null ? 0 : Math.round(dep.delay / 60);
        const delayHtml = (opts.showDelay && delayMin !== 0)
            ? `<div class="delay-value ${delayMin > 0 ? "delay-pos" : "delay-neg"}">(${delayMin > 0 ? "+" : ""}${delayMin})</div>`
            : "";

        const bg = lineColor(dep);
        const fg = textColorFor(bg);
        const productLabel = PRODUCT_LABEL[dep.line_type] || "?";
        const productHtml = opts.badgeStyle === "compact"
            ? ""
            : `<span class="badge-product" style="color:${fg}">${esc(productLabel)}</span>`;

        let timeInner = "";
        if (opts.showRelativeTime) timeInner += `<div class="time-value ${timeClass}">${esc(timeLabel)}</div>`;
        if (opts.showAbsoluteTime) timeInner += `<div class="delay-value" style="color:var(--w2b-text-dim)">${esc(dep.time)}</div>`;
        timeInner += delayHtml;

        return `
        <div class="departure-wrap">
            <div class="departure-row ${dep.cancelled ? "departure-cancelled" : ""}">
                <div class="badge ${opts.badgeStyle === "compact" ? "compact" : ""}" style="background:${bg}">
                    ${productHtml}
                    <span class="badge-line" style="color:${fg}">${esc(dep.line_name)}</span>
                </div>
                <div class="direction" title="${esc(dep.direction)}"><span class="dir-text">${esc(dep.direction)}</span></div>
                <div class="time-block">${timeInner}</div>
            </div>
        </div>`;
    }

    // Marquee any direction text that overflows its column (ported from when2bvg).
    _activateScrolling() {
        this.shadowRoot.querySelectorAll(".direction").forEach((el) => {
            const span = el.querySelector(".dir-text");
            if (!span) return;
            el.classList.remove("scrolling");
            span.style.removeProperty("--scroll-dist");
            span.style.removeProperty("--scroll-dur");
            requestAnimationFrame(() => {
                const overflow = span.scrollWidth - el.clientWidth;
                if (overflow > 4) {
                    const px = overflow + 20;
                    const dur = Math.max(4, px / 40);
                    span.style.setProperty("--scroll-dist", `-${px}px`);
                    span.style.setProperty("--scroll-dur", `${dur}s`);
                    el.classList.add("scrolling");
                }
            });
        });
    }

    getCardSize() { return 5; }
    getGridOptions() { return { rows: 5, columns: 12, min_columns: 6 }; }

    static getConfigElement() { return document.createElement("when2bvg-card-editor"); }

    static getStubConfig() {
        return {
            title: "when2bvg",
            entities: [],
            max_entries: 8,
            show_stop_name: true,
            include_walking_time: true,
            show_delay: true,
            show_cancelled: true,
            show_relative_time: true,
            show_absolute_time: false,
            badge_style: "full",
            theme: "dark",
            colorblind: "0",
            show_legend: true,
        };
    }
}

// ── visual editor (ha-form) ────────────────────────────────────────────────────
class When2BvgCardEditor extends HTMLElement {
    constructor() {
        super();
        this.attachShadow({ mode: "open" });
    }

    _labels(field) {
        const labels = {
            title: "Titel",
            entities: "Haltestellen",
            max_entries: "Max. Abfahrten",
            show_stop_name: "Haltestellennamen anzeigen",
            include_walking_time: "Fußweg-Ampel (grün/gelb/rot)",
            show_delay: "Verspätung anzeigen",
            show_cancelled: "Ausfälle anzeigen",
            show_relative_time: "Relative Zeit (Minuten) anzeigen",
            show_absolute_time: "Absolute Uhrzeit anzeigen",
            badge_style: "Badge-Stil",
            theme: "Theme",
            colorblind: "Farbsehschwäche-Modus",
            show_legend: "Legende anzeigen",
        };
        return labels[field.name] || field.name;
    }

    setConfig(config) {
        this.config = config;
        if (this.shadowRoot.lastChild) this.shadowRoot.removeChild(this.shadowRoot.lastChild);

        const form = document.createElement("ha-form");
        form.data = this.config;
        form.hass = this.hass;
        form.schema = [
            { name: "title", selector: { text: {} } },
            { name: "entities", selector: { entity: { filter: { integration: "berlin_transport" }, multiple: true } } },
            { name: "max_entries", selector: { number: { min: 1, max: 30, mode: "box" } } },
            { name: "include_walking_time", selector: { boolean: {} } },
            { name: "show_stop_name", selector: { boolean: {} } },
            { name: "show_delay", selector: { boolean: {} } },
            { name: "show_cancelled", selector: { boolean: {} } },
            { name: "show_relative_time", selector: { boolean: {} } },
            { name: "show_absolute_time", selector: { boolean: {} } },
            { name: "show_legend", selector: { boolean: {} } },
            { name: "badge_style", selector: { select: { mode: "dropdown", options: [
                { value: "full", label: "Voll (Produkt + Linie)" },
                { value: "compact", label: "Kompakt (nur Linie)" },
            ] } } },
            { name: "theme", selector: { select: { mode: "dropdown", options: [
                { value: "dark", label: "when2bvg Dunkel" },
                { value: "light", label: "when2bvg Hell" },
                { value: "auto", label: "HA-Theme übernehmen" },
            ] } } },
            { name: "colorblind", selector: { select: { mode: "dropdown", options: [
                { value: "0", label: "Aus" },
                { value: "D", label: "Deuteranopie" },
                { value: "P", label: "Protanopie" },
                { value: "T", label: "Tritanopie" },
            ] } } },
        ];
        form.computeLabel = this._labels;
        form.addEventListener("value-changed", (e) => this._valueChanged(e));
        this.shadowRoot.appendChild(form);
    }

    set hass(hass) {
        this._hass = hass;
        const form = this.shadowRoot.querySelector("ha-form");
        if (form) form.hass = hass;
    }
    get hass() { return this._hass; }

    _valueChanged(evt) {
        const event = new Event("config-changed", { bubbles: true, composed: true });
        event.detail = { config: evt.detail.value };
        this.dispatchEvent(event);
    }
}

customElements.define("when2bvg-card", When2BvgCard);
customElements.define("when2bvg-card-editor", When2BvgCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
    type: "when2bvg-card",
    name: "when2bvg Card",
    preview: false,
    description: "Abfahrtsmonitor im when2bvg-Stil — zeigt mit Fußweg-Ampel, wann du losgehen musst. Nutzt die berlin_transport Integration.",
    documentationURL: "https://github.com/laffiie/when2bvg-card",
});
