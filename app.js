const DEFAULT_GROUPS = [
  "Face & Hair",
  "Outfits",
  "Accessories",
  "Emotes",
  "Motions",
  "Camos",
  "Misc",
];

const SEARCH_ICON = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.25" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10.2 10.2 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;

const state = {
  items: [],
  groups: DEFAULT_GROUPS,
  query: "",
  group: "All",
  ship1Label: "Ship 1 lowest",
  expanded: new Set(),
};

async function loadCatalog() {
  const response = await fetch("catalog.json");
  const catalog = await response.json();
  state.items = catalog.items || [];
  state.groups = catalog.groups && catalog.groups.length ? catalog.groups : DEFAULT_GROUPS;
  document.getElementById("contact").textContent = catalog.contact || "";
  renderCredentials(catalog);
  document.getElementById("generated").textContent = catalog.generated_at
    ? `Catalog generated ${formatTimestamp(catalog.generated_at)}`
    : "";
  const ship1 = ship1Header(catalog.prices_as_of);
  document.getElementById("ship1-header").textContent = ship1;
  state.ship1Label = ship1;
  renderFilters();
  renderRows();
}

function ship1Header(pricesAsOf) {
  if (!pricesAsOf) {
    return "Ship 1 lowest";
  }
  return `Ship 1 lowest (as of ${formatAge(pricesAsOf)})`;
}

function formatAge(value) {
  const then = Date.parse(value);
  if (Number.isNaN(then)) {
    return value;
  }
  const minutes = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (minutes < 1) {
    return "just now";
  }
  if (minutes < 60) {
    return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 48) {
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

function formatTimestamp(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function renderFilters() {
  const root = document.getElementById("filters");
  root.innerHTML = "";
  ["All", ...state.groups].forEach((group) => {
    const button = document.createElement("button");
    button.textContent = group;
    button.className = state.group === group ? "active" : "";
    button.addEventListener("click", () => {
      state.group = group;
      renderFilters();
      renderRows();
    });
    root.appendChild(button);
  });
}

function renderRows() {
  const query = state.query.trim().toLowerCase();
  const rows = state.items.filter((item) => {
    const groupOk = state.group === "All" || item.group === state.group;
    const soldOut = item.status === "unobtainable" ? "sold out" : "";
    const text = `${item.name} ${item.group} ${item.status} ${item.ship1_label} ${soldOut}`.toLowerCase();
    return groupOk && (!query || text.includes(query));
  });
  const body = document.getElementById("rows");
  body.innerHTML = "";
  rows.forEach((item) => {
    const tr = document.createElement("tr");
    tr.dataset.itemKey = item.item_key;
    const unobtainable = item.status === "unobtainable";
    const expanded = state.expanded.has(item.item_key);
    tr.innerHTML = `
      <td data-label="Item"><span class="item-cell">${itemCell(item)}</span></td>
      <td data-label="Category">${escapeHtml(item.group)}</td>
      <td data-label="Qty">${item.quantity}</td>
      <td data-label="${escapeHtml(state.ship1Label)}" class="${unobtainable ? "unobtainable" : ""}">${ship1Cell(item, unobtainable, expanded)}</td>
      <td data-label="My price">${priceCell(item)}</td>
    `;
    body.appendChild(tr);
    if (expanded && !unobtainable) {
      body.appendChild(listingsRow(item));
    }
  });
  document.getElementById("empty").hidden = rows.length > 0;
}

function itemCell(item) {
  const icon = item.icon
    ? `<button type="button" class="item-icon-button" data-icon="${escapeHtml(item.icon)}" data-name="${escapeHtml(item.name)}" aria-label="Zoom icon for ${escapeHtml(item.name)}"><img class="item-icon" src="${escapeHtml(item.icon)}" alt="" width="32" height="32"></button>`
    : "";
  return `${icon}<span class="item-name">${escapeHtml(item.name)}</span>${searchLink(item)}`;
}

function openIconZoom(src, name) {
  const overlay = document.getElementById("icon-zoom");
  const image = overlay.querySelector("img");
  image.onload = () => sizeZoomIcon(image);
  image.src = src;
  image.alt = name;
  document.getElementById("icon-zoom-name").textContent = name;
  overlay.hidden = false;
  if (image.complete) {
    sizeZoomIcon(image);
  }
}

function sizeZoomIcon(image) {
  const native = Math.max(image.naturalWidth || 64, image.naturalHeight || 64);
  const size = Math.min(128, Math.max(96, native * (native <= 64 ? 2 : 1)));
  image.style.width = `${size}px`;
  image.style.height = `${size}px`;
}

function closeIconZoom() {
  const overlay = document.getElementById("icon-zoom");
  overlay.hidden = true;
  overlay.querySelector("img").removeAttribute("src");
}

function searchLink(item) {
  const query = encodeURIComponent(`pso2 "${item.name}"`);
  const href = `https://www.startpage.com/sp/search?query=${query}`;
  return `<a class="image-search" href="${href}" target="_blank" rel="noopener noreferrer" title="Search Startpage for ${escapeHtml(item.name)}" aria-label="Search Startpage for ${escapeHtml(item.name)}">${SEARCH_ICON}</a>`;
}

function ship1Cell(item, unobtainable, expanded) {
  if (unobtainable) {
    return "SOLD OUT";
  }
  const count = item.listing_count_label || String(item.listing_count ?? 0);
  const label = `${formatPrice(item.lowest)} (${count})`;
  if (!item.listings || item.listings.length === 0) {
    return label;
  }
  return `<button type="button" class="offers-toggle" data-item-key="${escapeHtml(item.item_key)}" aria-expanded="${expanded}">${escapeHtml(label)}</button>`;
}

function priceCell(item) {
  const price = formatPrice(item.asking);
  if (item.discount_percent == null) {
    return `<span class="price">${price}</span>`;
  }
  return `<span class="price">${price} <span class="discount">(-${item.discount_percent}%)</span></span>`;
}

function listingsRow(item) {
  const tr = document.createElement("tr");
  tr.className = "listings-row";
  const rows = (item.listings || [])
    .map(
      (listing) =>
        `<li><span>Seller ${escapeHtml(listing.seller_id)}</span><span>${formatPrice(listing.price)}</span><span>x${escapeHtml(listing.amount)}</span></li>`
    )
    .join("");
  const cap = item.listings_capped
    ? `<p class="meta">Showing the ${item.listings.length} captured offers. The game search caps at 50.</p>`
    : "";
  tr.innerHTML = `<td colspan="5"><ul class="listings">${rows}</ul>${cap}</td>`;
  return tr;
}

function renderCredentials(catalog) {
  const root = document.getElementById("credentials");
  const parts = [];
  if (catalog.player_name || catalog.player_id) {
    const player = [catalog.player_name, catalog.player_id ? `(${catalog.player_id})` : ""]
      .filter(Boolean)
      .join(" ");
    parts.push(`PlayerID: ${escapeHtml(player)}`);
  }
  if (catalog.discord_name) {
    const name = escapeHtml(catalog.discord_name);
    const url = catalog.discord_url || "";
    const discord = url
      ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${name}</a>`
      : name;
    parts.push(`Discord: ${discord}`);
  }
  root.innerHTML = parts.join("<br>");
  root.hidden = parts.length === 0;
}

function formatPrice(value) {
  return value == null ? "—" : Number(value).toLocaleString();
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

document.getElementById("search").addEventListener("input", (event) => {
  state.query = event.target.value;
  renderRows();
});

document.getElementById("rows").addEventListener("click", (event) => {
  const iconButton = event.target.closest(".item-icon-button");
  if (iconButton) {
    openIconZoom(iconButton.dataset.icon, iconButton.dataset.name);
    return;
  }
  const button = event.target.closest(".offers-toggle");
  if (!button) {
    return;
  }
  const key = button.dataset.itemKey;
  if (state.expanded.has(key)) {
    state.expanded.delete(key);
  } else {
    state.expanded.add(key);
  }
  renderRows();
});

document.getElementById("icon-zoom").addEventListener("click", (event) => {
  if (event.target.id === "icon-zoom") {
    closeIconZoom();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !document.getElementById("icon-zoom").hidden) {
    closeIconZoom();
  }
});

const copyrightYears = document.getElementById("sega-copyright-years");
if (copyrightYears) {
  copyrightYears.textContent = `2012–${new Date().getFullYear()}`;
}

loadCatalog().catch((error) => {
  document.getElementById("contact").textContent = `Could not load catalog.json: ${error}`;
});
