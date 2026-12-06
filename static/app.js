let serverToday = "";
let products = [];
let chartMonths = [];
let festivals = [];
let messageTimer = 0;

const tabs = ["dashboard", "products", "sell", "stock-in", "reports", "suggestions", "festivals"];
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const kindNames = { daily: "Daily", monthly: "Monthly", yearly: "Yearly" };

async function api(url, data) {
  let options = {};
  if (data) {
    options = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    };
  }
  let res;
  try {
    res = await fetch(url, options);
  } catch (err) {
    throw new Error('Can not reach the server. Is "go run ." still running?');
  }
  if(res.status===401){
    location.href="/login.html";
  }
  if (!res.ok) {
    throw new Error((await res.text()).trim());
  }
  return res.json();
}

function showMessage(text, isError) {
  const box = document.getElementById("message");
  box.textContent = text;
  box.classList.toggle("error", isError === true);
  box.classList.remove("hidden");
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => box.classList.add("hidden"), 4000);
}

function safe(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function money(value) {
  return value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function emptyRow(columns, text) {
  return `<tr><td colspan="${columns}" class="empty">${text}</td></tr>`;
}

function findProduct(id) {
  return products.find((p) => p.id === Number(id));
}
// setMenuOpen opens or closes the hamburger menu in the top right corner.
function setMenuOpen(open) {
  document.querySelector(".menu").classList.toggle("open", open);
  document.getElementById("menu-button").setAttribute("aria-expanded", open);
}

function toggleMenu() {
  setMenuOpen(!document.querySelector(".menu").classList.contains("open"));
}
function showTab(name) {
  tabs.forEach((tab) => {
    document.getElementById(tab).classList.toggle("hidden", tab !== name);
  });
  document.querySelectorAll("nav button").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === name);
  });
  // The photo banner is only shown on the Dashboard.
  document.getElementById("hero").classList.toggle("hidden",name!=="dashboard");
    setMenuOpen(false);
  // Back to the top, because the footer links are at the bottom of the page.
  window.scrollTo(0,0);
  if(name==="dashboard"){
    loadDashboard();
    loadChart();
  }else if(name==="products"){
    loadProducts();
  }else if (name === "sell") {
    loadRecentSales();
  }else if(name==="reports"){
    loadReport();
  } else if (name === "suggestions") {
    loadSuggestions();
  }else if (name === "festivals") {
    loadFestivals();
  }
}

// ---------- Header ----------
async function loadOccasions() {
  try {
    const data = await api("/api/occasions");
    serverToday = data.today;
    // In demo mode (go run . -today=...) the server pretends it is another day, so we say so.
    document.getElementById("today").textContent = data.demo ? data.today + " (demo)" : data.today;

    const now = [];
    data.festivals.forEach((f) => now.push(f.name));
    data.seasons.forEach((s) => now.push(s.name));
    document.getElementById("occasions").textContent = now.length > 0 ? now.join(", ") : "None";

    const coming = data.upcoming.map((f) => `${f.name} (from ${f.start})`);
    document.getElementById("upcoming").textContent = coming.length > 0 ? coming.join(", ") : "None";
  } catch (err) {
    showMessage(err.message, true);
  }
}

async function logout(){
  try{
    await api("/api/logout",{});
    location.href="/login.html";
  }catch(err){
    showMessage(err.message,true);
  }
}

async function loadDashboard(){
  try {
    const report=await api("/api/report?period="+serverToday);
    document.getElementById("today-income").textContent = money(report.total_income);
    document.getElementById("today-profit").textContent=money(report.total_profit);
    document.getElementById("today-items").textContent = report.total_qty;

    const alerts = await api("/api/alerts");

    const lowBody = document.getElementById("low-stock-body");
    if (alerts.low_stock.length === 0) {
      lowBody.innerHTML = emptyRow(3, "No product is low on stock");
    } else {
      lowBody.innerHTML = alerts.low_stock
        .map(
          (p) => `
          <tr>
            <td>${safe(p.name)}</td>
            <td class="num">${p.stock} ${safe(p.unit)}</td>
            <td class="num">${p.min_stock}</td>
          </tr>`
        )
        .join("");
    }

    const expiryBody = document.getElementById("expiry-body");
    if (alerts.expiry.length === 0) {
      expiryBody.innerHTML = emptyRow(4, "Nothing expires in the next 7 days");
    } else {
      expiryBody.innerHTML = alerts.expiry.map((a) => expiryRow(a)).join("");
    }
  }catch(err){
    showMessage(err.message,true);
  }
}

// expiryRow is one row of the expiry table. Only an expired batch gets the "Remove from stock" button.
function expiryRow(a) {
  let status = a.days_left === 1 ? "1 day left" : `${a.days_left} days left`;
  let button = "";
  if (a.expired) {
    status = "expired";
    button = `<button class="small" onclick="removeBatch(${a.batch_id})">Remove from stock</button>`;
  } else if (a.days_left === 0) {
    status = "expires today";
  }
  return `
    <tr class="${a.expired ? "expired" : ""}">
      <td>${safe(a.name)}</td>
      <td class="num">${a.remaining} ${safe(a.unit)}</td>
      <td class="nowrap">${a.expiry_date} <small>(${status})</small></td>
      <td>${button}</td>
    </tr>`;
}

// removeBatch is the "Remove from stock" button of an expired batch.
async function removeBatch(batchID) {
  if (!confirm("Remove this expired batch from stock? This can not be undone.")) {
    return;
  }
  try {
    const data = await api("/api/purchases/remove-expired", { batch_id: batchID });
    showMessage(`${data.message} (${data.removed} removed)`);
    loadDashboard();
    loadProducts();
  } catch (err) {
    showMessage(err.message, true);
  }
}


async function loadChart(){
  let url="/api/chart?year="+document.getElementById("chart-year").value;
  const productID = document.getElementById("chart-product").value;
  if(productID!==""){
    url=url+"&product_id="+productID;
  }
  try {
    chartMonths=await api(url);
    drawChart(chartMonths,document.getElementById("chart-metric").value);
  }catch(err){
    showMessage(err.message,true);
  }
}
function drawChart(months, metric){
  let max=0;
  months.forEach((m)=>{
    max = Math.max(max,m[metric]);
  });
  let bars="";
  let labels = "";
  months.forEach((m) => {
    const value=m[metric];
    let height=0;
    if(max>0 && value>0){
      height=(value/max)*100;
    }
    const name = monthNames[m.month-1];
    const text=metric==="quantity" ? value : money(value);
    bars=bars+`<div class="bar" style="height: ${height}%" title="${name}: ${text}"><span>${shortNumber(value)}</span></div>`;
    labels = labels+`<span>${name}</span>`;
  });
  document.getElementById("chart").innerHTML=`<div class="bars">${bars}</div><div class="months">${labels}</div>`;
}

function shortNumber(value){
  if(Math.abs(value)>=1000){
    return (value/1000).toFixed(1)+"k";
  }
  return String(Math.round(value));
}

async function loadProducts(){
  try {
    products=await api("/api/products");
  }catch(err){
    showMessage(err.message,true);
    return;
  }
  const body = document.getElementById("products-body");
  if(products.length===0){
    body.innerHTML=emptyRow(10,"No products yet. Add one above.");
  }else{
    body.innerHTML = products.map((p)=>productRow(p)).join("");
  }
  fillProductSelect("sell-product", "-- Select product --", true);
  fillProductSelect("stock-product", "-- Select product --", true);
  fillProductSelect("chart-product","All products",false);

  const cats=[];
  products.forEach((p)=>{
    if(!cats.includes(p.category)){
      cats.push(p.category);
    }
  });
  document.getElementById("category-list").innerHTML = cats.map((c)=>`<option value="${safe(c)}">`).join("");
  
  updateTotal();
}

function productRow(p){
  return `
    <tr class="${p.stock<=p.min_stock ? "low" : ""}">
      <td>${safe(p.name)}</td>
      <td>${safe(p.category)}</td>
      <td>${safe(p.unit)}</td>
      <td class="num">${money(p.buy_price)}</td>
      <td class="num">${money(p.sell_price)}</td>
      <td class="num">${p.stock}</td>
      <td class="num">${p.min_stock}</td>
      <td class="nowrap">
        <input type="number" class="discount-input" id="discount-${p.id}" value="${p.discount}" min="0" max="90" step="1">
        <button class="small" onclick="setDiscount(${p.id})">Set</button>
      </td>
      <td class="num">${money(p.final_price)}</td>
      <td><button class="small" onclick="editProduct(${p.id})">Edit</button></td>
    </tr>`;
}
function fillProductSelect(id, firstText, withStock){
  const sel=document.getElementById(id);
  const old = sel.value;
  let list=`<option value="">${firstText}</option>`;
  products.forEach((p)=>{
    let text = safe(p.name);
    if(withStock){
      text=text+` (${p.stock} ${safe(p.unit)} left)`;
    }
    list = list+`<option value="${p.id}">${text}</option>`;
  });
  sel.innerHTML=list;
  sel.value = old;
}

async function saveProduct(){
  const id=document.getElementById("product-id").value;
  const product = {
    name: document.getElementById("product-name").value,
    category: document.getElementById("product-category").value,
    unit: document.getElementById("product-unit").value,
    buy_price: Number(document.getElementById("product-buy").value),
    sell_price: Number(document.getElementById("product-sell").value),
    min_stock: Number(document.getElementById("product-min").value),
  };
  if(!Number.isInteger(product.min_stock)){
    showMessage("Min stock must be a whole number",true);
    return;
  }
  try {
    if(id===""){
      await api("/api/products",product);
      showMessage("Product added");
    }else{
      product.id=Number(id);
      await api("/api/products/update", product);
      showMessage("Product updated");
    }
    clearProductForm();
    loadProducts();
  }catch(err){
    showMessage(err.message,true);
  }
}

function editProduct(id){
  const p=findProduct(id);
  document.getElementById("product-id").value = p.id;
  document.getElementById("product-name").value=p.name;
  document.getElementById("product-category").value = p.category;
  document.getElementById("product-unit").value=p.unit;
  document.getElementById("product-buy").value=p.buy_price;
  document.getElementById("product-sell").value = p.sell_price;
  document.getElementById("product-min").value=p.min_stock;
  document.getElementById("product-form-title").textContent="Edit: "+p.name;
  document.getElementById("product-name").focus();
}
function clearProductForm(){
  const ids = ["product-id","product-name","product-category","product-unit","product-buy","product-sell","product-min"];
  ids.forEach((id)=>{
    document.getElementById(id).value="";
  });
  document.getElementById("product-form-title").textContent = "Add product";
}

async function setDiscount(id){
  const discount=Number(document.getElementById("discount-"+id).value);
  if(!Number.isInteger(discount)){
    showMessage("Discount must be a whole number",true);
    return;
  }
  try {
    const data = await api("/api/products/discount",{id:id, discount:discount});
    showMessage(data.message);
    loadProducts();
  }catch(err){
    showMessage(err.message,true);
  }
}
// ---------- Sell ----------

// updateTotal shows the price after discount and quantity x price.
// It runs on every change of the product or the quantity.
function updateTotal() {
  const p = findProduct(document.getElementById("sell-product").value);
  const quantity = Number(document.getElementById("sell-qty").value);
  let price = 0;
  if (p) {
    price = p.final_price;
  }
  document.getElementById("sell-price").textContent = money(price);
  document.getElementById("sell-total").textContent = money(quantity * price);
}

// sell saves a sale. The server checks the stock and takes from the batches first-expire-first-out.
async function sell() {
  const productID = Number(document.getElementById("sell-product").value);
  const quantity = Number(document.getElementById("sell-qty").value);
  if (productID === 0) {
    showMessage("Select a product first", true);
    return;
  }
  if (!Number.isInteger(quantity)) {
    showMessage("Quantity must be a whole number", true);
    return;
  }
  try {
    const data = await api("/api/sales", { product_id: productID, quantity: quantity });
    showMessage(`${data.message}. Total: ${money(data.total)}`);
    document.getElementById("sell-qty").value = 1;
    loadRecentSales();
    loadProducts(); // the stock changed
  } catch (err) {
    showMessage(err.message, true);
  }
}

// loadRecentSales fills the table of the last 15 sales.
async function loadRecentSales() {
  try {
    const sales = await api("/api/sales/recent");
    const body = document.getElementById("recent-body");
    if (sales.length === 0) {
      body.innerHTML = emptyRow(6, "No sales yet");
      return;
    }
    body.innerHTML = sales
      .map(
        (s) => `
        <tr>
          <td class="nowrap">${s.sale_date}</td>
          <td>${safe(s.product_name)}</td>
          <td class="num">${s.quantity}</td>
          <td class="num">${money(s.sell_price)}</td>
          <td class="num">${s.discount}</td>
          <td class="num">${money(s.total)}</td>
        </tr>`
      )
      .join("");
  } catch (err) {
    showMessage(err.message, true);
  }
}
// ---------- Stock in ----------

// fillBuyPrice puts the last buy price of the picked product into the form. It can still be changed.
function fillBuyPrice() {
  const p = findProduct(document.getElementById("stock-product").value);
  document.getElementById("stock-buy").value = p ? p.buy_price : "";
}

// stockIn saves a purchase: the server makes a new batch and adds the quantity to the stock.
async function stockIn() {
  const data = {
    product_id: Number(document.getElementById("stock-product").value),
    quantity: Number(document.getElementById("stock-qty").value),
    buy_price: Number(document.getElementById("stock-buy").value),
    expiry_date: document.getElementById("stock-expiry").value, // "" (never expires) or "YYYY-MM-DD"
  };
  if (data.product_id === 0) {
    showMessage("Select a product first", true);
    return;
  }
  if (!Number.isInteger(data.quantity)) {
    showMessage("Quantity must be a whole number", true);
    return;
  }
  try {
    const answer = await api("/api/purchases", data);
    showMessage(answer.message);
    document.getElementById("stock-qty").value = "";
    document.getElementById("stock-expiry").value = "";
    loadProducts(); // the stock changed
  } catch (err) {
    showMessage(err.message, true);
  }
}

function fillReportPeriod(){
  const kind=document.getElementById("report-kind").value;
  let length = 10;
  if(kind==="monthly"){
    length=7;
  }else if(kind==="yearly"){
    length = 4;
  }
  document.getElementById("report-period").value=serverToday.slice(0,length);
}

async function loadReport(){
  const period = document.getElementById("report-period").value.trim();
  try {
    const report=await api("/api/report?period="+encodeURIComponent(period));
    document.getElementById("report-title").textContent=`${kindNames[report.kind]} report: ${report.period}`;
    document.getElementById("report-qty").textContent = report.total_qty;
    document.getElementById("report-income").textContent=money(report.total_income);
    document.getElementById("report-cost").textContent = money(report.total_cost);
    document.getElementById("report-profit").textContent=money(report.total_profit);
    document.getElementById("report-best").textContent = report.best_product || "-";

    const body=document.getElementById("report-body");
    if(report.rows.length===0){
      body.innerHTML=emptyRow(6,"No products yet");
      return;
    }
    body.innerHTML = report.rows.map((row, i)=>`
      <tr>
        <td>${i+1}</td>
        <td>${safe(row.name)}</td>
        <td class="num">${row.sold_qty} ${safe(row.unit)}</td>
        <td class="num">${money(row.income)}</td>
        <td class="num">${money(row.cost)}</td>
        <td class="num ${row.profit<0 ? "loss" : ""}">${money(row.profit)}</td>
      </tr>`).join("");
  }catch(err){
    showMessage(err.message,true);
  }
}
// ---------- Suggestions ----------

// loadSuggestions fills both tables: how much to buy (with the reasons) and the discount suggestions.
async function loadSuggestions() {
  try {
    const buy = await api("/api/suggestions/buy");
    const buyBody = document.getElementById("buy-body");
    if (buy.length === 0) {
      buyBody.innerHTML = emptyRow(6, "No products yet");
    } else {
      buyBody.innerHTML = buy.map((s) => buyRow(s)).join("");
    }

    const discounts = await api("/api/suggestions/discount");
    const discountBody = document.getElementById("discount-body");
    if (discounts.length === 0) {
      discountBody.innerHTML = emptyRow(5, "No discount needed right now");
    } else {
      discountBody.innerHTML = discounts.map((s) => discountRow(s)).join("");
    }
  } catch (err) {
    showMessage(err.message, true);
  }
}

// buyRow is one row of "What to buy". Each reason (like "Durga Puja 2026 x2") is a small tag.
// Rows with nothing to buy are grey, so the eye goes to the ones that matter.
function buyRow(s) {
  let reasons = "-";
  if (s.reasons.length > 0) {
    reasons = s.reasons.map((r) => `<span class="tag">${safe(r)}</span>`).join(" ");
  }
  return `
    <tr class="${s.buy > 0 ? "" : "muted"}">
      <td>${safe(s.name)}</td>
      <td class="num">${s.stock} ${safe(s.unit)}</td>
      <td class="num">${s.avg_daily}</td>
      <td class="num">${s.expected} <small>(${s.cover_days} days)</small></td>
      <td class="num"><b>${s.buy}</b> ${safe(s.unit)}</td>
      <td>${reasons}</td>
    </tr>`;
}

// discountRow is one row of the discount suggestions, with an "Apply" button.
function discountRow(s) {
  return `
    <tr>
      <td>${safe(s.name)}</td>
      <td class="num">${s.current}</td>
      <td class="num"><b>${s.suggested}</b></td>
      <td>${safe(s.reason)}</td>
      <td><button class="small primary" onclick="applyDiscount(${s.product_id}, ${s.suggested})">Apply</button></td>
    </tr>`;
}

// applyDiscount is the "Apply" button: it saves the suggested discount for that product.
async function applyDiscount(id, percent) {
  try {
    await api("/api/products/discount", { id: id, discount: percent });
    showMessage(`${percent}% discount applied`);
    loadSuggestions();
    loadProducts();
  } catch (err) {
    showMessage(err.message, true);
  }
}

// ---------- Festivals ----------

// loadFestivals fills the festival table.
async function loadFestivals() {
  try {
    festivals = await api("/api/festivals");
  } catch (err) {
    showMessage(err.message, true);
    return;
  }

  const body = document.getElementById("festivals-body");
  if (festivals.length === 0) {
    body.innerHTML = emptyRow(5, "No festivals yet. Add one above.");
  } else {
    body.innerHTML = festivals.map((f) => festivalRow(f)).join("");
  }
}

// festivalRow is one row of the festival table. Each effect (like "Spice x3") is a small tag.
// A festival that is over is grey, so the ones that still matter stand out.
function festivalRow(f) {
  const effects = Object.keys(f.effects)
    .map((category) => `<span class="tag">${safe(category)} x${f.effects[category]}</span>`)
    .join(" ");
  let status = "";
  if (f.end < serverToday) {
    status = " <small>(over)</small>";
  } else if (f.start <= serverToday) {
    status = " <small>(now)</small>";
  }
  return `
    <tr class="${f.end < serverToday ? "muted" : ""}">
      <td>${safe(f.name)}${status}</td>
      <td class="nowrap">${f.start}</td>
      <td class="nowrap">${f.end}</td>
      <td>${effects}</td>
      <td class="nowrap">
        <button class="small" onclick="editFestival(${f.id})">Edit</button>
        <button class="small" onclick="deleteFestival(${f.id})">Delete</button>
      </td>
    </tr>`;
}

// addEffectRow adds one "category x multiplier" row to the festival form.
// insertAdjacentHTML adds it at the end and leaves the rows above alone, so what was typed there stays
// (innerHTML += would build every row again from the HTML text and lose it).
function addEffectRow(category, multiplier) {
  document.getElementById("effect-rows").insertAdjacentHTML("beforeend", `
    <div class="effect-row">
      <label>Category <input type="text" class="effect-category" list="category-list" value="${safe(category)}"></label>
      <label>Multiplier <input type="number" class="effect-multiplier" min="0.1" max="10" step="0.1" value="${multiplier}"></label>
      <button class="small" onclick="this.parentElement.remove()">Remove</button>
    </div>`);
}

// saveFestival adds a new festival when the hidden id is empty, or saves the edit when it is filled.
// The server checks the name, the dates and every multiplier, and sends back what is wrong.
async function saveFestival() {
  const id = document.getElementById("festival-id").value;
  const festival = {
    name: document.getElementById("festival-name").value,
    start: document.getElementById("festival-start").value,
    end: document.getElementById("festival-end").value,
    effects: {},
  };
  // Each row becomes one category: multiplier pair. A row left fully empty is skipped.
  // for...of and not forEach, so the "added twice" check can stop the whole function.
  for (const row of document.querySelectorAll("#effect-rows .effect-row")) {
    const category = row.querySelector(".effect-category").value.trim();
    const multiplier = row.querySelector(".effect-multiplier").value;
    if (category === "" && multiplier === "") {
      continue;
    }
    // Two rows with the same category would quietly keep only the last one.
    if (Object.hasOwn(festival.effects, category)) {
      showMessage(category + " is added twice", true);
      return;
    }
    festival.effects[category] = Number(multiplier);
  }
  try {
    if (id === "") {
      await api("/api/festivals", festival);
      showMessage("Festival added");
    } else {
      festival.id = Number(id);
      const data = await api("/api/festivals/update", festival);
      showMessage(data.message);
    }
    clearFestivalForm();
    loadFestivals();
    loadOccasions(); // the header shows the festivals that are on now or coming soon
  } catch (err) {
    showMessage(err.message, true);
  }
}

// editFestival puts one festival into the form, one effect row per category.
// Save then sends it to /api/festivals/update.
function editFestival(id) {
  const f = festivals.find((x) => x.id === id);
  document.getElementById("festival-id").value = f.id;
  document.getElementById("festival-name").value = f.name;
  document.getElementById("festival-start").value = f.start;
  document.getElementById("festival-end").value = f.end;
  document.getElementById("effect-rows").innerHTML = "";
  Object.keys(f.effects).forEach((category) => addEffectRow(category, f.effects[category]));
  document.getElementById("festival-form-title").textContent = "Edit: " + f.name;
  document.getElementById("festival-name").focus(); // also scrolls up to the form
}

// clearFestivalForm empties the form and leaves one empty effect row, so Save adds a new festival again.
function clearFestivalForm() {
  const ids = ["festival-id", "festival-name", "festival-start", "festival-end"];
  ids.forEach((id) => {
    document.getElementById(id).value = "";
  });
  document.getElementById("effect-rows").innerHTML = "";
  addEffectRow("", "");
  document.getElementById("festival-form-title").textContent = "Add festival";
}

// deleteFestival is the "Delete" button of one festival.
async function deleteFestival(id) {
  const f = festivals.find((x) => x.id === id);
  if (!confirm(`Delete ${f.name}? This can not be undone.`)) {
    return;
  }
  try {
    const data = await api("/api/festivals/delete", { id: id });
    showMessage(data.message);
    // If this festival was open in the form, Save would now try to update a festival that is gone.
    if (document.getElementById("festival-id").value === String(id)) {
      clearFestivalForm();
    }
    loadFestivals();
    loadOccasions();
  } catch (err) {
    showMessage(err.message, true);
  }
}

// ---------- Start ----------
// Inputs and dropdowns use addEventListener; buttons use onclick="..." in index.html.
document.getElementById("sell-product").addEventListener("change", updateTotal);
document.getElementById("sell-qty").addEventListener("input", updateTotal);
document.getElementById("stock-product").addEventListener("change", fillBuyPrice);
document.getElementById("chart-year").addEventListener("change", loadChart);
document.getElementById("chart-product").addEventListener("change",loadChart);
document.getElementById("chart-metric").addEventListener("change", ()=>{
  drawChart(chartMonths,document.getElementById("chart-metric").value);
});
document.getElementById("report-kind").addEventListener("change", ()=>{
  fillReportPeriod();
  loadReport();
});

// A click outside the menu, or the Escape key, closes it.
document.addEventListener("click", (event) => {
  if (!event.target.closest(".menu")) {
    setMenuOpen(false);
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    setMenuOpen(false);
  }
});
function loadStockInProducts() {
  const sel = document.getElementById("si-product");
  sel.innerHTML = products.map(p =>
    `<option value="${p.id}">${safe(p.name)}</option>`
  ).join("");
  loadReport();
}


// A click outside the menu, or the Escape key, closes it.
document.addEventListener("click", (event) => {
  if (!event.target.closest(".menu")) {
    setMenuOpen(false);
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    setMenuOpen(false);
  }
});

async function start() {
  await loadOccasions(); // first, because everything below needs serverToday
  document.getElementById("chart-year").value=serverToday.slice(0,4);
  document.getElementById("stock-expiry").min = serverToday; // the date picker can not pick a past day
  fillReportPeriod();
  clearFestivalForm(); 
  await loadProducts();
  showTab("dashboard");
}
start();
